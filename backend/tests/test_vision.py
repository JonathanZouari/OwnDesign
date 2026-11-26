"""Vision module: pure logic (no model needed) plus real-model checks that skip when models/ is empty."""

import io
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

from app import vision
from app.vision import (
    InvalidImage,
    NothingToCut,
    Vision,
    VisionUnavailable,
    decode_yolo,
    letterbox,
    load_image,
    nms,
)

MODELS_DIR = Path(__file__).resolve().parents[1] / "models"
HAVE_MODELS = all((MODELS_DIR / name).exists() for name in ("yolov8n.onnx", "mobile_sam_image_encoder.onnx", "sam_mask_decoder_single.onnx"))
needs_models = pytest.mark.skipif(not HAVE_MODELS, reason="vision models not downloaded (run scripts.fetch_models)")


def _png(width: int, height: int, colour=(200, 40, 40)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), colour).save(buf, format="PNG")
    return buf.getvalue()


# ---- image loading -------------------------------------------------------------------------------------------


def test_load_image_accepts_png_and_returns_rgb():
    image = load_image(_png(40, 30))
    assert image.mode == "RGB" and image.size == (40, 30)


def test_load_image_rejects_empty_bytes():
    with pytest.raises(InvalidImage):
        load_image(b"")


def test_load_image_rejects_garbage_bytes():
    with pytest.raises(InvalidImage):
        load_image(b"not an image at all")


def test_load_image_rejects_truncated_jpeg():
    buf = io.BytesIO()
    Image.new("RGB", (300, 300), (1, 2, 3)).save(buf, format="JPEG")
    with pytest.raises(InvalidImage):
        load_image(buf.getvalue()[:200])


def test_load_image_rejects_decompression_bomb_header_without_decoding(monkeypatch):
    # A header declaring a huge canvas must be refused before any pixel is decoded.
    monkeypatch.setattr(vision, "MAX_INPUT_PIXELS", 1000)
    with pytest.raises(InvalidImage):
        load_image(_png(100, 100))


def test_load_image_refuses_formats_other_than_png_jpeg_webp():
    buf = io.BytesIO()
    Image.new("RGB", (8, 8), (1, 2, 3)).save(buf, format="GIF")
    with pytest.raises(InvalidImage):
        load_image(buf.getvalue())
    buf = io.BytesIO()
    Image.new("RGB", (8, 8), (1, 2, 3)).save(buf, format="BMP")
    with pytest.raises(InvalidImage):
        load_image(buf.getvalue())


def test_load_image_accepts_webp():
    buf = io.BytesIO()
    Image.new("RGB", (8, 8), (1, 2, 3)).save(buf, format="WEBP")
    assert load_image(buf.getvalue()).size == (8, 8)


def test_load_image_accepts_one_pixel_image():
    assert load_image(_png(1, 1)).size == (1, 1)


def test_load_image_applies_exif_orientation():
    image = Image.new("RGB", (40, 20), (0, 0, 0))
    exif = Image.Exif()
    exif[0x0112] = 6  # rotate 90 degrees clockwise
    buf = io.BytesIO()
    image.save(buf, format="JPEG", exif=exif)
    assert load_image(buf.getvalue()).size == (20, 40)


def test_load_image_limits_long_side_to_1024():
    assert max(load_image(_png(3000, 1500)).size) == 1024


# ---- letterbox ------------------------------------------------------------------------------------------------


def test_letterbox_pads_to_square_and_reports_scale():
    image = Image.new("RGB", (640, 320))
    canvas, scale, pad_x, pad_y = letterbox(image, 640)
    assert canvas.shape == (640, 640, 3)
    assert scale == 1.0 and pad_x == 0 and pad_y == 160


def test_letterbox_handles_tall_image():
    canvas, scale, pad_x, pad_y = letterbox(Image.new("RGB", (100, 400)), 640)
    assert canvas.shape == (640, 640, 3)
    assert scale == pytest.approx(1.6) and pad_y == 0 and pad_x == 240


def test_letterbox_one_pixel_image_does_not_divide_by_zero():
    canvas, scale, _, _ = letterbox(Image.new("RGB", (1, 1)), 640)
    assert canvas.shape == (640, 640, 3) and scale == 640.0


# ---- NMS ------------------------------------------------------------------------------------------------------


def test_nms_keeps_the_best_of_two_overlapping_boxes():
    boxes = np.array([[0, 0, 100, 100], [5, 5, 105, 105], [300, 300, 350, 350]], float)
    scores = np.array([0.9, 0.8, 0.7])
    assert sorted(nms(boxes, scores, 0.45)) == [0, 2]


def test_nms_empty_input_returns_nothing():
    assert nms(np.zeros((0, 4)), np.zeros((0,)), 0.45) == []


# ---- YOLO decoding ---------------------------------------------------------------------------------------------


def _yolo_output(detections):
    """detections: (cx, cy, w, h, class_index, score) in the 640 letterboxed frame."""
    out = np.zeros((1, 84, 8400), np.float32)
    for i, (cx, cy, w, h, cls, score) in enumerate(detections):
        out[0, :4, i] = (cx, cy, w, h)
        out[0, 4 + cls, i] = score
    return out


def test_decode_maps_boxes_back_to_normalised_original_coordinates():
    # A 200x100 original letterboxed with scale 3.2 and 0 horizontal pad: a 'chair' (56) at the centre.
    out = _yolo_output([(320, 320, 160, 80, 56, 0.9)])
    found = decode_yolo(out, scale=3.2, pad_x=0, pad_y=0, width=200, height=100)
    assert len(found) == 1
    item = found[0]
    assert item["label"] == "chair"
    assert item["score"] == pytest.approx(0.9)
    x1, y1, x2, y2 = item["box"]
    assert 0 <= x1 < x2 <= 1 and 0 <= y1 < y2 <= 1


def test_decode_drops_non_furniture_classes():
    out = _yolo_output([(320, 320, 100, 100, 5, 0.99)])  # 'bus' is not furniture
    assert decode_yolo(out, scale=1, pad_x=0, pad_y=0, width=640, height=640) == []


def test_decode_drops_low_scores():
    out = _yolo_output([(320, 320, 100, 100, 56, 0.39)])
    assert decode_yolo(out, scale=1, pad_x=0, pad_y=0, width=640, height=640) == []


def test_decode_with_no_detections_returns_empty_list():
    out = np.zeros((1, 84, 8400), np.float32)
    assert decode_yolo(out, scale=1, pad_x=0, pad_y=0, width=640, height=640) == []


def test_decode_caps_the_number_of_objects():
    out = _yolo_output([(10 + i * 2, 10, 4, 4, 56, 0.9) for i in range(40)])
    assert len(decode_yolo(out, scale=1, pad_x=0, pad_y=0, width=640, height=640)) == vision.MAX_DETECTIONS


def test_decode_clips_boxes_to_the_image():
    out = _yolo_output([(630, 630, 200, 200, 56, 0.9)])
    (x1, y1, x2, y2) = decode_yolo(out, scale=1, pad_x=0, pad_y=0, width=640, height=640)[0]["box"]
    assert x2 <= 1 and y2 <= 1


# ---- missing models ------------------------------------------------------------------------------------------


def test_missing_models_raise_unavailable(tmp_path):
    vis = Vision(tmp_path)
    with pytest.raises(VisionUnavailable):
        vis.detect(_png(64, 64))


def test_cutout_with_missing_models_raises_unavailable(tmp_path):
    with pytest.raises(VisionUnavailable):
        Vision(tmp_path).cutout(_png(64, 64), box=(0.1, 0.1, 0.9, 0.9))


# ---- real models ------------------------------------------------------------------------------------------------


@needs_models
def test_real_yolo_labels_match_the_coco_names_in_the_model():
    names = vision.load_class_names(MODELS_DIR / "yolov8n.onnx")
    assert names[56] == "chair" and names[57] == "couch" and names[60] == "dining table"


@needs_models
def test_real_detect_returns_normalised_boxes():
    found = Vision(MODELS_DIR).detect(_png(640, 480, colour=(120, 120, 120)))
    assert isinstance(found, list)
    for item in found:
        x1, y1, x2, y2 = item["box"]
        assert 0 <= x1 < x2 <= 1 and 0 <= y1 < y2 <= 1


@needs_models
def test_real_cutout_by_point_is_transparent_outside_the_object():
    # A white canvas with a dark square: a point inside the square must cut out the square.
    canvas = Image.new("RGB", (400, 400), (255, 255, 255))
    canvas.paste((30, 30, 30), (120, 120, 280, 280))
    buf = io.BytesIO()
    canvas.save(buf, format="PNG")
    png = Vision(MODELS_DIR).cutout(buf.getvalue(), point=(0.5, 0.5))
    rgba = np.array(Image.open(io.BytesIO(png)).convert("RGBA"))
    alpha = rgba[..., 3] > 0
    assert alpha.any() and alpha.mean() > 0.05
    assert rgba.shape[2] == 4 and max(rgba.shape[:2]) <= 1024


def test_empty_or_tiny_mask_is_refused():
    image = Image.new("RGB", (100, 100), (0, 0, 0))
    empty = np.zeros((100, 100), bool)
    tiny = np.zeros((100, 100), bool)
    tiny[50, 50] = True
    with pytest.raises(NothingToCut):
        vision.mask_to_png(image, empty)
    with pytest.raises(NothingToCut):
        vision.mask_to_png(image, tiny)


def test_mask_to_png_crops_to_the_mask_with_alpha():
    image = Image.new("RGB", (100, 100), (10, 20, 30))
    mask = np.zeros((100, 100), bool)
    mask[40:60, 30:70] = True
    png = vision.mask_to_png(image, mask)
    rgba = np.array(Image.open(io.BytesIO(png)).convert("RGBA"))
    assert rgba.shape[2] == 4
    assert rgba[..., 3].max() == 255 and rgba[..., 3].min() == 0
    assert rgba.shape[0] <= 20 + 2 * vision.CROP_MARGIN and rgba.shape[1] <= 40 + 2 * vision.CROP_MARGIN
