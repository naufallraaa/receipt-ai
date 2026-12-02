import io
from PIL import Image
import pytest
from app.services.image_preprocess import (
    InvalidImageError,
    preprocess_receipt_image,
)


def test_downscales_large_image_without_upscaling_small() -> None:
    large = Image.new("RGB", (3000, 2000), color=(255, 255, 255))
    buf = io.BytesIO()
    large.save(buf, format="JPEG")

    processed = preprocess_receipt_image(buf.getvalue(), max_edge=1500)
    assert processed.width == 1500
    assert processed.height == 1000
    assert processed.mime_type == "image/jpeg"
    assert len(processed.sha256) == 64

    small = Image.new("RGB", (600, 800), color=(255, 255, 255))
    small_buf = io.BytesIO()
    small.save(small_buf, format="PNG")
    small_processed = preprocess_receipt_image(small_buf.getvalue(), max_edge=1500)
    assert small_processed.width == 600
    assert small_processed.height == 800


def test_applies_exif_orientation_transpose() -> None:
    img = Image.new("RGB", (800, 400), color=(250, 249, 246))
    exif = Image.Exif()
    exif[0x0112] = 6  # Rotate 90 CW / 270 CCW metadata tag

    buf = io.BytesIO()
    img.save(buf, format="JPEG", exif=exif.tobytes())

    processed = preprocess_receipt_image(buf.getvalue())
    assert processed.width == 400
    assert processed.height == 800


def test_rejects_invalid_bytes() -> None:
    with pytest.raises(InvalidImageError):
        preprocess_receipt_image(b"not an image")
