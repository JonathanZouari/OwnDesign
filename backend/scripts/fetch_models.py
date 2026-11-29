"""Downloads the vision models into backend/models/ and checks each file against its pinned SHA-256.

Run once per machine (and in CI) before the backend's vision endpoints can work:

    cd backend && python -m scripts.fetch_models

Standard library only. A file is written under a temporary name and moved into place only after its
hash matches, so a bad or partial download never reaches models/. Sources and licences: models/README.md.
"""

import hashlib
import sys
import urllib.request
from dataclasses import dataclass
from pathlib import Path

MAX_BYTES = 64 * 1024 * 1024  # largest pinned file is about 28 MB
CHUNK = 1024 * 1024
HF_REVISION = "465be8e75889fea5afd37924f678ad6559ed5439"  # Heliosoph/sam-onnx, pinned commit
RELEASE = "https://github.com/sharonahovav/OwnDesign/releases/download/models-v1"


class ModelHashError(RuntimeError):
    pass


@dataclass(frozen=True)
class Model:
    name: str
    url: str
    sha256: str


MODELS = (
    Model("yolov8n.onnx", f"{RELEASE}/yolov8n.onnx", "497c184932f4641c5fd1897011142a420e23bdeb0821228c6446e90e39f4b906"),
    Model(
        "mobile_sam_image_encoder.onnx",
        f"https://huggingface.co/Heliosoph/sam-onnx/resolve/{HF_REVISION}/mobile_sam_image_encoder.onnx",
        "580f5fb648ea1062c0aabc26217aed56921985f03f0cbbd852bba81d760cc749",
    ),
    Model(
        "sam_mask_decoder_single.onnx",
        f"https://huggingface.co/Heliosoph/sam-onnx/resolve/{HF_REVISION}/sam_mask_decoder_single.onnx",
        "93915fc7c993ab9d59ab8c9ccd3bce37f7509c81ab4150a74abd4d2abbd8570d",
    ),
    Model(
        "sam_mask_decoder_multi.onnx",
        f"https://huggingface.co/Heliosoph/sam-onnx/resolve/{HF_REVISION}/sam_mask_decoder_multi.onnx",
        "8976b90a87ba50a6a72217a5ff994f7d25ce16f2229fcc1ed259e1294c622ffe",
    ),
)


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(CHUNK), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _download(url: str, dest: Path) -> None:
    with urllib.request.urlopen(url, timeout=60) as response, dest.open("wb") as out:
        total = 0
        for chunk in iter(lambda: response.read(CHUNK), b""):
            total += len(chunk)
            if total > MAX_BYTES:
                raise ModelHashError(f"{url} is larger than {MAX_BYTES} bytes")
            out.write(chunk)


def fetch(model: Model, dest_dir: Path, download=_download) -> Path:
    """Returns the verified path. Skips the download when the file already has the pinned hash."""
    dest_dir.mkdir(parents=True, exist_ok=True)
    target = dest_dir / model.name
    if target.exists() and sha256_of(target) == model.sha256:
        return target
    partial = dest_dir / f"{model.name}.part"
    try:
        download(model.url, partial)
        if sha256_of(partial) != model.sha256:
            raise ModelHashError(f"{model.name}: SHA-256 does not match the pinned value")
        partial.replace(target)
    finally:
        partial.unlink(missing_ok=True)
    return target


def main() -> int:
    models_dir = Path(__file__).resolve().parents[1] / "models"
    for model in MODELS:
        path = fetch(model, models_dir)
        print(f"ok  {path.name}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
