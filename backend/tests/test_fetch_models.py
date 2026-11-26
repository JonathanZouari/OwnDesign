"""Model download: pinned hashes are checked, bad files never reach models/. No network."""

import hashlib
from pathlib import Path

import pytest

from scripts.fetch_models import Model, ModelHashError, fetch, sha256_of


def _model(name: str, content: bytes) -> Model:
    return Model(name=name, url=f"https://example.invalid/{name}", sha256=hashlib.sha256(content).hexdigest())


def _writer(content: bytes):
    calls = []

    def download(url: str, dest: Path) -> None:
        calls.append(url)
        dest.write_bytes(content)

    return download, calls


def test_existing_file_with_right_hash_is_not_downloaded(tmp_path: Path):
    model = _model("a.onnx", b"weights")
    (tmp_path / "a.onnx").write_bytes(b"weights")
    download, calls = _writer(b"weights")

    fetch(model, tmp_path, download=download)

    assert calls == []


def test_missing_file_is_downloaded_and_verified(tmp_path: Path):
    model = _model("a.onnx", b"weights")
    download, calls = _writer(b"weights")

    target = fetch(model, tmp_path, download=download)

    assert target == tmp_path / "a.onnx"
    assert sha256_of(target) == model.sha256
    assert len(calls) == 1
    assert not (tmp_path / "a.onnx.part").exists()


def test_corrupt_existing_file_is_replaced(tmp_path: Path):
    model = _model("a.onnx", b"weights")
    (tmp_path / "a.onnx").write_bytes(b"tampered")
    download, calls = _writer(b"weights")

    fetch(model, tmp_path, download=download)

    assert len(calls) == 1
    assert (tmp_path / "a.onnx").read_bytes() == b"weights"


def test_hash_mismatch_is_refused_and_leaves_nothing(tmp_path: Path):
    model = _model("a.onnx", b"expected")
    download, _ = _writer(b"something else")

    with pytest.raises(ModelHashError):
        fetch(model, tmp_path, download=download)

    assert not (tmp_path / "a.onnx").exists()
    assert not (tmp_path / "a.onnx.part").exists()


def test_empty_download_is_refused(tmp_path: Path):
    model = _model("a.onnx", b"expected")
    download, _ = _writer(b"")

    with pytest.raises(ModelHashError):
        fetch(model, tmp_path, download=download)

    assert not (tmp_path / "a.onnx").exists()


def test_failed_download_leaves_no_partial_file(tmp_path: Path):
    model = _model("a.onnx", b"expected")

    def broken(url: str, dest: Path) -> None:
        dest.write_bytes(b"half")
        raise OSError("connection reset")

    with pytest.raises(OSError):
        fetch(model, tmp_path, download=broken)

    assert not (tmp_path / "a.onnx").exists()
    assert not (tmp_path / "a.onnx.part").exists()


def test_pinned_models_have_valid_hashes_and_https_urls():
    from scripts.fetch_models import MODELS

    assert {m.name for m in MODELS} == {
        "yolov8n.onnx",
        "mobile_sam_image_encoder.onnx",
        "sam_mask_decoder_single.onnx",
        "sam_mask_decoder_multi.onnx",
    }
    for model in MODELS:
        assert len(model.sha256) == 64 and all(c in "0123456789abcdef" for c in model.sha256)
        assert model.url.startswith("https://")
