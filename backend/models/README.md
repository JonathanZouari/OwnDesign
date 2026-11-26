# Vision models

The model files are downloaded here by `python -m scripts.fetch_models` (run from `backend/`). They are
git-ignored; only this README is tracked. Each file is checked against the SHA-256 pinned in
`backend/scripts/fetch_models.py` before it is used.

| File | Role | Source | Licence | SHA-256 |
|---|---|---|---|---|
| `yolov8n.onnx` | Detects furniture (COCO classes), 640 px input | Ultralytics `yolov8n.pt`, exported to ONNX (Ultralytics 8.4.219, opset 12), attached to the `models-v1` release of this repository | AGPL-3.0 (Ultralytics). Accepted for this public repository | `497c1849…f4b906` |
| `mobile_sam_image_encoder.onnx` | MobileSAM ViT-T image encoder, 1024 px input | [Heliosoph/sam-onnx](https://huggingface.co/Heliosoph/sam-onnx) at a pinned commit | Apache-2.0 ([upstream LICENSE](https://github.com/ChaoningZhang/MobileSAM/blob/master/LICENSE)) | `580f5fb6…c749` |
| `sam_mask_decoder_single.onnx` | SAM mask decoder, one mask per prompt | same bundle | Apache-2.0 ([Meta SAM LICENSE](https://github.com/facebookresearch/segment-anything/blob/main/LICENSE)) | `93915fc7…8570d` |
| `sam_mask_decoder_multi.onnx` | SAM mask decoder, three masks per prompt | same bundle | Apache-2.0 | `8976b90a…2ffe` |

Input conventions, verified on a sample photo (`bus.jpg`, Ultralytics assets):

- MobileSAM encoder: `input_image` is HWC, **float32, raw 0–255 values (no ImageNet normalisation)**,
  padded to 1024×1024 with the image at the top-left. Output `image_embeddings` is `1×256×64×64`.
- Decoder point and box coordinates are in the 1024 px frame (long side scaled to 1024).
- YOLOv8n encoder input is `1×3×640×640`, output `1×84×8400`.
