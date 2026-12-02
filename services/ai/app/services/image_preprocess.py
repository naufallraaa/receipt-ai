from dataclasses import dataclass
import hashlib
import io
from PIL import Image, ImageOps, UnidentifiedImageError
from pillow_heif import register_heif_opener

register_heif_opener()


class InvalidImageError(ValueError):
    """Raised when uploaded image bytes are empty, oversized, or unreadable."""


@dataclass(frozen=True)
class PreprocessedImage:
    bytes_data: bytes
    mime_type: str
    width: int
    height: int
    sha256: str


def preprocess_receipt_image(
    raw_bytes: bytes,
    *,
    max_edge: int = 1500,
    jpeg_quality: int = 85,
    max_bytes: int = 8 * 1024 * 1024,
) -> PreprocessedImage:
    """
    Normalizes EXIF orientation, converts HEIC/PNG/WEBP to RGB JPEG,
    downscales longest edge to max_edge, and returns SHA-256 digest.
    """
    if not raw_bytes:
        raise InvalidImageError("Empty image payload.")
    if len(raw_bytes) > max_bytes:
        raise InvalidImageError("Image exceeds maximum allowed byte size.")

    try:
        with Image.open(io.BytesIO(raw_bytes)) as opened:
            transposed = ImageOps.exif_transpose(opened)

            # Flatten transparency onto white background before JPEG encoding
            if transposed.mode in ("RGBA", "LA") or (
                transposed.mode == "P" and "transparency" in transposed.info
            ):
                rgba = transposed.convert("RGBA")
                background = Image.new("RGB", rgba.size, (255, 255, 255))
                background.paste(rgba, mask=rgba.split()[3])
                rgb_image = background
            elif transposed.mode != "RGB":
                rgb_image = transposed.convert("RGB")
            else:
                rgb_image = transposed.copy()
    except (UnidentifiedImageError, OSError) as exc:
        raise InvalidImageError("Unsupported or corrupted image file.") from exc

    width, height = rgb_image.size
    longest = max(width, height)
    if longest > max_edge:
        scale = max_edge / longest
        target_size = (
            max(1, round(width * scale)),
            max(1, round(height * scale)),
        )
        rgb_image = rgb_image.resize(target_size, Image.Resampling.LANCZOS)
        width, height = rgb_image.size

    output = io.BytesIO()
    rgb_image.save(output, format="JPEG", quality=jpeg_quality, optimize=True)
    processed_bytes = output.getvalue()

    return PreprocessedImage(
        bytes_data=processed_bytes,
        mime_type="image/jpeg",
        width=width,
        height=height,
        sha256=hashlib.sha256(processed_bytes).hexdigest(),
    )
