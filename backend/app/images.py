"""Validation of uploaded soil photos."""
from dataclasses import dataclass
from io import BytesIO

from fastapi import UploadFile
from PIL import Image, UnidentifiedImageError

from .errors import ApiError

FORMATS = {
    "JPEG": ("jpg", "image/jpeg"),
    "PNG": ("png", "image/png"),
    "WEBP": ("webp", "image/webp"),
}


@dataclass
class ValidImage:
    data: bytes
    extension: str
    content_type: str


async def read_valid_image(upload: UploadFile, max_bytes: int, allowed_types: set[str]) -> ValidImage:
    """Read an upload and check its size, declared type and real content.

    Raises ApiError 413 (too large), 415 (wrong type) or 422 (empty or not a real image).
    """

    def fail(status: int, message: str, code: str) -> ApiError:
        return ApiError(status, message, [{"field": "photo", "message": message, "code": code}], code)

    allowed_names = ", ".join(sorted(t.split("/")[-1].upper() for t in allowed_types))
    if upload.content_type not in allowed_types:
        raise fail(415, f"The photo must be one of these types: {allowed_names}.", "photo_type")

    data = await upload.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise fail(413, f"The photo is too large. The limit is {max_bytes // (1024 * 1024)} MB.", "photo_too_large")
    if not data:
        raise fail(422, "The photo file is empty.", "photo_empty")

    try:
        with Image.open(BytesIO(data)) as img:
            fmt = img.format
            img.verify()  # detects truncated or corrupt files
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, SyntaxError):
        raise fail(422, "The file is not a valid image.", "photo_invalid")

    if fmt not in FORMATS or FORMATS[fmt][1] not in allowed_types:
        raise fail(415, f"The photo must be one of these types: {allowed_names}.", "photo_type")

    extension, content_type = FORMATS[fmt]
    return ValidImage(data=data, extension=extension, content_type=content_type)
