"""Atomic per-website model artifact persistence and concurrency locking."""

from __future__ import annotations

from contextlib import contextmanager
import json
import os
from pathlib import Path
import time
from typing import Any, Iterator

import joblib

DEFAULT_ARTIFACTS_ROOT = Path(__file__).resolve().parent / "artifacts"


def _sanitize_website_id(website_id: str) -> str:
    """Restricts website_id to safe path characters to prevent path traversal."""
    cleaned = "".join(ch for ch in str(website_id) if ch.isalnum() or ch in ("-", "_"))
    if not cleaned:
        raise ValueError("Invalid website_id for model storage")
    return cleaned


def get_website_artifact_dir(
    website_id: str,
    artifacts_root: Path | str | None = None,
) -> Path:
    root = Path(artifacts_root) if artifacts_root else DEFAULT_ARTIFACTS_ROOT
    return root / _sanitize_website_id(website_id)


@contextmanager
def acquire_training_lock(
    website_id: str,
    artifacts_root: Path | str | None = None,
    stale_seconds: float = 300.0,
) -> Iterator[Path]:
    """Prevents concurrent conflicting training jobs for the same website."""
    target_dir = get_website_artifact_dir(website_id, artifacts_root)
    target_dir.mkdir(parents=True, exist_ok=True)
    lock_path = target_dir / "train.lock"

    if lock_path.exists():
        try:
            age = time.time() - lock_path.stat().st_mtime
            if age < stale_seconds:
                raise RuntimeError(
                    f"Concurrent training already in progress for website {website_id}"
                )
        except OSError:
            pass

    fd = None
    try:
        fd = os.open(str(lock_path), os.O_CREAT | os.O_EXCL | os.O_WRONLY)
        os.write(fd, f"{os.getpid()}:{time.time()}".encode("utf-8"))
        os.close(fd)
        fd = None
    except FileExistsError as exc:
        raise RuntimeError(
            f"Concurrent training already in progress for website {website_id}"
        ) from exc

    try:
        yield lock_path
    finally:
        if fd is not None:
            os.close(fd)
        try:
            lock_path.unlink(missing_ok=True)
        except OSError:
            pass


def save_model_artifact_atomic(
    website_id: str,
    artifact: dict[str, Any],
    metadata: dict[str, Any],
    artifacts_root: Path | str | None = None,
) -> dict[str, Any]:
    """Saves model.joblib and metadata.json atomically via temp files + os.replace."""
    target_dir = get_website_artifact_dir(website_id, artifacts_root)
    target_dir.mkdir(parents=True, exist_ok=True)

    model_path = target_dir / "model.joblib"
    meta_path = target_dir / "metadata.json"
    tmp_model_path = target_dir / f"model.joblib.{os.getpid()}.tmp"
    tmp_meta_path = target_dir / f"metadata.json.{os.getpid()}.tmp"

    try:
        joblib.dump(artifact, tmp_model_path, compress=3)
        artifact_size_bytes = tmp_model_path.stat().st_size

        enriched_meta = {**metadata, "artifact_size_bytes": artifact_size_bytes}
        tmp_meta_path.write_text(json.dumps(enriched_meta, indent=2), encoding="utf-8")

        os.replace(tmp_model_path, model_path)
        os.replace(tmp_meta_path, meta_path)
        return enriched_meta
    except Exception:
        tmp_model_path.unlink(missing_ok=True)
        tmp_meta_path.unlink(missing_ok=True)
        raise


def load_model_artifact(
    website_id: str,
    artifacts_root: Path | str | None = None,
) -> dict[str, Any] | None:
    """Loads a saved website model artifact if present."""
    model_path = get_website_artifact_dir(website_id, artifacts_root) / "model.joblib"
    if not model_path.exists():
        return None
    return joblib.load(model_path)


def load_model_metadata(
    website_id: str,
    artifacts_root: Path | str | None = None,
) -> dict[str, Any] | None:
    """Loads lightweight JSON metadata without deserializing the full model."""
    meta_path = get_website_artifact_dir(website_id, artifacts_root) / "metadata.json"
    if not meta_path.exists():
        return None
    try:
        return json.loads(meta_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
