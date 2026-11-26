"""Furniture detection (YOLOv8) and cutouts (MobileSAM), on CPU with ONNX Runtime.

Pure helpers come first; `Vision` loads the models lazily and limits concurrent inference. Model files come
from `backend/models/`, fetched and hash-checked by `scripts.fetch_models`. Nothing here touches the database.
"""

import ast
import io
import threading
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageFilter, ImageOps

MODELS_DIR = Path(__file__).resolve().parents[1] / "models"
MAX_INPUT_PIXELS = 40_000_000  # refused from the header, before any pixel is decoded
ACCEPTED_FORMATS = {"JPEG", "PNG", "WEBP"}  # the same three types the upload route accepts
MAX_SIDE = 1024
YOLO_SIZE = 640
YOLO_CONF = 0.4
YOLO_IOU = 0.45
MAX_DETECTIONS = 20
MIN_MASK_PIXELS = 16
CROP_MARGIN = 8
INFERENCE_SLOTS = 2
SLOT_WAIT_SECONDS = 10

# COCO class indices of the furniture the moodboard cares about (names are checked against the model file).
FURNITURE = {56: "chair", 57: "couch", 58: "potted plant", 59: "bed", 60: "dining table", 62: "tv", 74: "clock", 75: "vase"}


class VisionError(Exception):
    pass


class InvalidImage(VisionError):
    pass


class InvalidPrompt(VisionError):
    pass


class NothingToCut(VisionError):
    pass


class VisionUnavailable(VisionError):
    pass


class VisionBusy(VisionError):
    pass


def load_image(data: bytes) -> Image.Image:
    """Decodes an uploaded image: size checked from the header, EXIF rotation applied, RGB, long side at most 1024."""
    if not data:
        raise InvalidImage("empty file")
    try:
        image = Image.open(io.BytesIO(data))
        if image.format not in ACCEPTED_FORMATS:
            raise InvalidImage("only JPEG, PNG and WebP images are accepted")
        if image.width * image.height > MAX_INPUT_PIXELS:
            raise InvalidImage("image is too large")
        image.load()
    except InvalidImage:
        raise
    except Exception as error:  # Pillow raises several OSError/ValueError subclasses for bad input
        raise InvalidImage("not a readable image") from error
    image = ImageOps.exif_transpose(image).convert("RGB")
    if max(image.size) > MAX_SIDE:
        image.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
    return image


def letterbox(image: Image.Image, size: int) -> tuple[np.ndarray, float, int, int]:
    """Fits the image in a size x size canvas, keeping its aspect ratio, padded with grey (114) as YOLO expects."""
    width, height = image.size
    scale = min(size / width, size / height)
    new_w, new_h = max(1, round(width * scale)), max(1, round(height * scale))
    pad_x, pad_y = (size - new_w) // 2, (size - new_h) // 2
    canvas = np.full((size, size, 3), 114, np.uint8)
    canvas[pad_y : pad_y + new_h, pad_x : pad_x + new_w] = np.asarray(image.resize((new_w, new_h), Image.BILINEAR))
    return canvas, scale, pad_x, pad_y


def nms(boxes: np.ndarray, scores: np.ndarray, iou_threshold: float) -> list[int]:
    """Greedy non-maximum suppression. Returns the indices kept, best score first."""
    if len(boxes) == 0:
        return []
    x1, y1, x2, y2 = boxes[:, 0], boxes[:, 1], boxes[:, 2], boxes[:, 3]
    areas = np.maximum(0.0, x2 - x1) * np.maximum(0.0, y2 - y1)
    order = scores.argsort()[::-1]
    kept = []
    while order.size:
        best = order[0]
        kept.append(int(best))
        rest = order[1:]
        inter_w = np.maximum(0.0, np.minimum(x2[best], x2[rest]) - np.maximum(x1[best], x1[rest]))
        inter_h = np.maximum(0.0, np.minimum(y2[best], y2[rest]) - np.maximum(y1[best], y1[rest]))
        inter = inter_w * inter_h
        iou = inter / np.maximum(areas[best] + areas[rest] - inter, 1e-9)
        order = rest[iou <= iou_threshold]
    return kept


def decode_yolo(output: np.ndarray, scale: float, pad_x: int, pad_y: int, width: int, height: int) -> list[dict]:
    """Turns a YOLOv8 output (1 x 84 x 8400) into furniture detections with boxes normalised to 0..1."""
    preds = output[0]  # 84 x 8400: cx, cy, w, h, then one score per COCO class
    furniture_ids = list(FURNITURE)
    class_scores = preds[4:][furniture_ids]  # k x 8400
    best_idx = class_scores.argmax(axis=0)
    best_score = class_scores.max(axis=0)
    keep = best_score >= YOLO_CONF
    if not keep.any():
        return []
    cx, cy, w, h = preds[0][keep], preds[1][keep], preds[2][keep], preds[3][keep]
    scores, classes = best_score[keep], best_idx[keep]
    x1 = (cx - w / 2 - pad_x) / scale
    y1 = (cy - h / 2 - pad_y) / scale
    x2 = (cx + w / 2 - pad_x) / scale
    y2 = (cy + h / 2 - pad_y) / scale
    boxes = np.stack([x1, y1, x2, y2], axis=1)
    kept = nms(boxes, scores, YOLO_IOU)[:MAX_DETECTIONS]
    found = []
    for index in kept:
        bx1 = float(np.clip(boxes[index, 0] / width, 0, 1))
        by1 = float(np.clip(boxes[index, 1] / height, 0, 1))
        bx2 = float(np.clip(boxes[index, 2] / width, 0, 1))
        by2 = float(np.clip(boxes[index, 3] / height, 0, 1))
        if bx2 <= bx1 or by2 <= by1:
            continue
        found.append(
            {
                "label": FURNITURE[furniture_ids[int(classes[index])]],
                "score": round(float(scores[index]), 4),
                "box": [round(bx1, 4), round(by1, 4), round(bx2, 4), round(by2, 4)],
            }
        )
    return found


def load_class_names(model_path: Path) -> dict[int, str]:
    """COCO class names stored in the ONNX file, used to check the FURNITURE indices."""
    session = ort.InferenceSession(str(model_path), providers=["CPUExecutionProvider"])
    return ast.literal_eval(session.get_modelmeta().custom_metadata_map["names"])


def validate_prompt(box: tuple | None, point: tuple | None) -> None:
    if (box is None) == (point is None):
        raise InvalidPrompt("give exactly one of box or point")
    values = list(box) if box is not None else list(point)
    if any(not np.isfinite(v) or v < 0 or v > 1 for v in values):
        raise InvalidPrompt("coordinates must be between 0 and 1")
    if box is not None and (box[2] <= box[0] or box[3] <= box[1]):
        raise InvalidPrompt("the box must have a positive area")


def mask_to_png(image: Image.Image, mask: np.ndarray) -> bytes:
    """Cuts the masked area out of the image as an RGBA PNG, cropped to the object and at most 1024 px."""
    if int(mask.sum()) < MIN_MASK_PIXELS:
        raise NothingToCut("nothing to cut out here")
    rows = np.where(mask.any(axis=1))[0]
    cols = np.where(mask.any(axis=0))[0]
    top = max(0, rows[0] - CROP_MARGIN)
    bottom = min(mask.shape[0], rows[-1] + 1 + CROP_MARGIN)
    left = max(0, cols[0] - CROP_MARGIN)
    right = min(mask.shape[1], cols[-1] + 1 + CROP_MARGIN)
    alpha = Image.fromarray((mask * 255).astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(1))
    rgba = image.crop((left, top, right, bottom)).convert("RGBA")
    rgba.putalpha(alpha.crop((left, top, right, bottom)))
    if max(rgba.size) > MAX_SIDE:
        rgba.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
    out = io.BytesIO()
    rgba.save(out, format="PNG")
    return out.getvalue()


class Vision:
    """Loads the three ONNX sessions on first use and runs at most INFERENCE_SLOTS inferences at a time."""

    def __init__(self, models_dir: Path = MODELS_DIR):
        self._dir = models_dir
        self._load_lock = threading.Lock()
        self._sessions: dict | None = None
        self._slots = threading.BoundedSemaphore(INFERENCE_SLOTS)

    def _session(self) -> dict:
        with self._load_lock:
            if self._sessions is None:
                files = {
                    "yolo": "yolov8n.onnx",
                    "encoder": "mobile_sam_image_encoder.onnx",
                    "decoder": "sam_mask_decoder_single.onnx",
                }
                if not all((self._dir / name).exists() for name in files.values()):
                    raise VisionUnavailable("vision models are not installed")
                options = ort.SessionOptions()
                options.intra_op_num_threads = 2
                self._sessions = {
                    key: ort.InferenceSession(str(self._dir / name), sess_options=options, providers=["CPUExecutionProvider"])
                    for key, name in files.items()
                }
            return self._sessions

    def _slot(self):
        if not self._slots.acquire(timeout=SLOT_WAIT_SECONDS):
            raise VisionBusy("the vision service is busy, try again")
        return self._slots

    def detect(self, data: bytes) -> list[dict]:
        image = load_image(data)
        sessions = self._session()
        canvas, scale, pad_x, pad_y = letterbox(image, YOLO_SIZE)
        tensor = (canvas.transpose(2, 0, 1)[None].astype(np.float32)) / 255.0
        slots = self._slot()
        try:
            output = sessions["yolo"].run(None, {sessions["yolo"].get_inputs()[0].name: tensor})[0]
        finally:
            slots.release()
        return decode_yolo(output, scale, pad_x, pad_y, image.width, image.height)

    def cutout(self, data: bytes, box: tuple | None = None, point: tuple | None = None) -> bytes:
        validate_prompt(box, point)
        image = load_image(data)
        sessions = self._session()
        width, height = image.size
        frame = MAX_SIDE / max(width, height)
        new_w, new_h = round(width * frame), round(height * frame)
        resized = np.asarray(image.resize((new_w, new_h), Image.BILINEAR), np.float32)
        padded = np.zeros((MAX_SIDE, MAX_SIDE, 3), np.float32)
        padded[:new_h, :new_w] = resized  # raw 0-255 values, top-left, as the encoder expects
        if box is not None:
            coords = np.array([[[box[0] * new_w, box[1] * new_h], [box[2] * new_w, box[3] * new_h]]], np.float32)
            labels = np.array([[2, 3]], np.float32)
        else:
            coords = np.array([[[point[0] * new_w, point[1] * new_h]]], np.float32)
            labels = np.array([[1]], np.float32)
        slots = self._slot()
        try:
            embedding = sessions["encoder"].run(None, {sessions["encoder"].get_inputs()[0].name: padded})[0]
            masks, scores, _ = sessions["decoder"].run(
                None,
                {
                    "image_embeddings": embedding,
                    "point_coords": coords,
                    "point_labels": labels,
                    "mask_input": np.zeros((1, 1, 256, 256), np.float32),
                    "has_mask_input": np.array([0], np.float32),
                    "orig_im_size": np.array([height, width], np.float32),
                },
            )
        finally:
            slots.release()
        best = int(np.argmax(scores[0]))
        mask = masks[0][best] > 0
        return mask_to_png(image, mask)


_vision: Vision | None = None


def get_vision() -> Vision:
    """FastAPI dependency. Tests replace it with a fake, as the consultant tests do with OpenAI."""
    global _vision
    if _vision is None:
        _vision = Vision()
    return _vision
