"""Object storage wrapper.

The rest of the app only calls put / get / delete / url. Which backend runs is decided by settings:
an S3 compatible bucket when S3_BUCKET is set, otherwise a folder on local disk (dev default).
"""
from functools import lru_cache
from pathlib import Path
from typing import Protocol

from .config import PROJECT_ROOT, get_settings


class Storage(Protocol):
    def put(self, key: str, data: bytes, content_type: str) -> None: ...
    def get(self, key: str) -> bytes: ...
    def delete(self, key: str) -> None: ...
    def url(self, key: str) -> str: ...


class LocalStorage:
    """Stores files under LOCAL_MEDIA_DIR and serves them at /media/<key>."""

    def __init__(self, root: str):
        self.root = Path(root)
        if not self.root.is_absolute():
            self.root = PROJECT_ROOT / self.root  # relative paths mean relative to the project folder
        self.root.mkdir(parents=True, exist_ok=True)

    def put(self, key: str, data: bytes, content_type: str) -> None:
        path = self.root / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)

    def get(self, key: str) -> bytes:
        return (self.root / key).read_bytes()

    def delete(self, key: str) -> None:
        (self.root / key).unlink(missing_ok=True)

    def url(self, key: str) -> str:
        return f"/media/{key}"


class S3Storage:
    def __init__(self, settings):
        import boto3  # imported here so local dev works without S3 settings

        self.bucket = settings.s3_bucket
        self.public_base_url = settings.s3_public_base_url
        self.expires = settings.s3_presign_expires
        self.client = boto3.client(
            "s3",
            endpoint_url=settings.s3_endpoint_url,
            region_name=settings.s3_region,
            aws_access_key_id=settings.s3_access_key_id,
            aws_secret_access_key=settings.s3_secret_access_key,
        )

    def put(self, key: str, data: bytes, content_type: str) -> None:
        self.client.put_object(Bucket=self.bucket, Key=key, Body=data, ContentType=content_type)

    def get(self, key: str) -> bytes:
        return self.client.get_object(Bucket=self.bucket, Key=key)["Body"].read()

    def delete(self, key: str) -> None:
        self.client.delete_object(Bucket=self.bucket, Key=key)

    def url(self, key: str) -> str:
        if self.public_base_url:
            return f"{self.public_base_url.rstrip('/')}/{key}"
        return self.client.generate_presigned_url(
            "get_object", Params={"Bucket": self.bucket, "Key": key}, ExpiresIn=self.expires
        )


@lru_cache
def get_storage() -> Storage:
    s = get_settings()
    backend = s.storage_backend.lower()
    if backend == "auto":
        backend = "s3" if s.s3_bucket else "local"
    if backend == "s3":
        if not s.s3_bucket:
            raise RuntimeError("STORAGE_BACKEND=s3 needs S3_BUCKET to be set.")
        return S3Storage(s)
    return LocalStorage(s.local_media_dir)


def uses_local_storage() -> bool:
    return isinstance(get_storage(), LocalStorage)
