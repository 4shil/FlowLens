"""Atomic per-website, per-model artifact persistence, history tracking, and concurrency locking."""

from __future__ import annotations

from contextlib import contextmanager
import json
import os
from pathlib import Path
import time
from typing import Any, Iterator

import joblib

from ml.registry import ALL_MODEL_TYPES, ANOMALY_DETECTION, MODEL_REGISTRY

DEFAULT_ARTIFACTS_ROOT = Path(__file__).resolve().parent / "artifacts"
MAX_HISTORY_ENTRIES = 25


def _sanitize_website_id(website_id: str) -> str:
    """Restricts website_id to safe path characters to prevent path traversal."""
    cleaned = "".join(ch for ch in str(website_id) if ch.isalnum() or ch in ("-", "_"))
    if not cleaned:
        raise ValueError("Invalid website_id for model storage")
    return cleaned


def _sanitize_model_type(model_type: str) -> str:
    """Validates model_type against canonical registry or safe identifier."""
    cleaned = "".join(ch for ch in str(model_type) if ch.isalnum() or ch in ("-", "_"))
    if not cleaned or cleaned not in MODEL_REGISTRY:
        raise ValueError(f"Invalid model_type for model storage: {model_type}")
    return cleaned


def get_website_artifact_dir(
    website_id: str,
    artifacts_root: Path | str | None = None,
    model_type: str | None = None,
) -> Path:
    root = Path(artifacts_root) if artifacts_root else DEFAULT_ARTIFACTS_ROOT
    site_dir = root / _sanitize_website_id(website_id)
    if model_type:
        return site_dir / _sanitize_model_type(model_type)
    return site_dir


@contextmanager
def acquire_training_lock(
    website_id: str,
    artifacts_root: Path | str | None = None,
    stale_seconds: float = 300.0,
    model_type: str = ANOMALY_DETECTION,
) -> Iterator[Path]:
    """Prevents concurrent conflicting training jobs for the same website and model type."""
    target_dir = get_website_artifact_dir(website_id, artifacts_root, model_type=model_type)
    target_dir.mkdir(parents=True, exist_ok=True)
    lock_path = target_dir / "train.lock"

    if lock_path.exists():
        try:
            age = time.time() - lock_path.stat().st_mtime
            if age >= stale_seconds:
                lock_path.unlink(missing_ok=True)
            else:
                raise RuntimeError(
                    f"Concurrent training already in progress for website {website_id} ({model_type})"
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
            f"Concurrent training already in progress for website {website_id} ({model_type})"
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


def _write_json_atomic(path: Path, data: Any) -> None:
    tmp_path = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    try:
        tmp_path.write_text(json.dumps(data, indent=2), encoding="utf-8")
        os.replace(tmp_path, path)
    except Exception:
        tmp_path.unlink(missing_ok=True)
        raise


def load_model_history(
    website_id: str,
    model_type: str = ANOMALY_DETECTION,
    artifacts_root: Path | str | None = None,
) -> list[dict[str, Any]]:
    """Loads historical training/evaluation snapshots for a website model."""
    target_dir = get_website_artifact_dir(website_id, artifacts_root, model_type=model_type)
    hist_path = target_dir / "history.json"
    if not hist_path.exists():
        return []
    try:
        parsed = json.loads(hist_path.read_text(encoding="utf-8"))
        return parsed if isinstance(parsed, list) else []
    except (OSError, json.JSONDecodeError):
        return []


def append_model_history(
    website_id: str,
    entry: dict[str, Any],
    *,
    model_type: str = ANOMALY_DETECTION,
    artifacts_root: Path | str | None = None,
) -> list[dict[str, Any]]:
    """Appends a run entry to history.json atomically, retaining the newest runs."""
    target_dir = get_website_artifact_dir(website_id, artifacts_root, model_type=model_type)
    target_dir.mkdir(parents=True, exist_ok=True)
    history = load_model_history(website_id, model_type=model_type, artifacts_root=artifacts_root)
    updated = [entry, *history][:MAX_HISTORY_ENTRIES]
    _write_json_atomic(target_dir / "history.json", updated)
    return updated


def save_model_artifact_atomic(
    website_id: str,
    artifact: dict[str, Any],
    metadata: dict[str, Any],
    artifacts_root: Path | str | None = None,
    *,
    model_type: str = ANOMALY_DETECTION,
    record_history: bool = False,
) -> dict[str, Any]:
    """Saves model.joblib and metadata.json atomically via temp files + os.replace."""
    target_dir = get_website_artifact_dir(website_id, artifacts_root, model_type=model_type)
    target_dir.mkdir(parents=True, exist_ok=True)

    model_path = target_dir / "model.joblib"
    meta_path = target_dir / "metadata.json"
    tmp_model_path = target_dir / f"model.joblib.{os.getpid()}.tmp"
    tmp_meta_path = target_dir / f"metadata.json.{os.getpid()}.tmp"

    try:
        joblib.dump(artifact, tmp_model_path, compress=3)
        artifact_size_bytes = tmp_model_path.stat().st_size

        enriched_meta = {
            **metadata,
            "model_type": model_type,
            "artifact_size_bytes": artifact_size_bytes,
        }
        tmp_meta_path.write_text(json.dumps(enriched_meta, indent=2), encoding="utf-8")

        os.replace(tmp_model_path, model_path)
        os.replace(tmp_meta_path, meta_path)

        # Keep legacy root metadata/model paths mirrored for backward compatibility with anomaly_detection
        if model_type == ANOMALY_DETECTION:
            legacy_dir = get_website_artifact_dir(website_id, artifacts_root)
            legacy_meta = legacy_dir / "metadata.json"
            legacy_model = legacy_dir / "model.joblib"
            tmp_legacy_model = legacy_dir / f"model.joblib.{os.getpid()}.legacy.tmp"
            try:
                joblib.dump(artifact, tmp_legacy_model, compress=3)
                os.replace(tmp_legacy_model, legacy_model)
                _write_json_atomic(legacy_meta, enriched_meta)
            except Exception:
                tmp_legacy_model.unlink(missing_ok=True)

        if record_history:
            history_entry = {
                "model_type": model_type,
                "model_version": enriched_meta.get("model_version"),
                "version_number": enriched_meta.get("version_number"),
                "sample_count": enriched_meta.get("sample_count"),
                "training_duration_ms": enriched_meta.get("training_duration_ms"),
                "artifact_size_bytes": artifact_size_bytes,
                "trained_at": enriched_meta.get("trained_at"),
                "is_preliminary": enriched_meta.get("is_preliminary", False),
                "metrics": enriched_meta.get("evaluation_metrics") or enriched_meta.get("training_summary"),
            }
            append_model_history(
                website_id,
                history_entry,
                model_type=model_type,
                artifacts_root=artifacts_root,
            )

        return enriched_meta
    except Exception:
        tmp_model_path.unlink(missing_ok=True)
        tmp_meta_path.unlink(missing_ok=True)
        raise


def load_model_artifact(
    website_id: str,
    artifacts_root: Path | str | None = None,
    *,
    model_type: str = ANOMALY_DETECTION,
) -> dict[str, Any] | None:
    """Loads a saved website model artifact if present, with legacy path fallback for anomaly_detection."""
    model_path = (
        get_website_artifact_dir(website_id, artifacts_root, model_type=model_type)
        / "model.joblib"
    )
    if model_path.exists():
        return joblib.load(model_path)

    if model_type == ANOMALY_DETECTION:
        legacy_path = get_website_artifact_dir(website_id, artifacts_root) / "model.joblib"
        if legacy_path.exists():
            return joblib.load(legacy_path)
    return None


def load_model_metadata(
    website_id: str,
    artifacts_root: Path | str | None = None,
    *,
    model_type: str = ANOMALY_DETECTION,
) -> dict[str, Any] | None:
    """Loads lightweight JSON metadata without deserializing the full model."""
    meta_path = (
        get_website_artifact_dir(website_id, artifacts_root, model_type=model_type)
        / "metadata.json"
    )
    if meta_path.exists():
        try:
            return json.loads(meta_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return None

    if model_type == ANOMALY_DETECTION:
        legacy_meta = get_website_artifact_dir(website_id, artifacts_root) / "metadata.json"
        if legacy_meta.exists():
            try:
                return json.loads(legacy_meta.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                return None
    return None


def get_all_models_status(
    website_id: str,
    artifacts_root: Path | str | None = None,
) -> list[dict[str, Any]]:
    """Returns metadata + registry specification + recent history for all 6 intelligence models."""
    statuses: list[dict[str, Any]] = []
    for model_type in ALL_MODEL_TYPES:
        spec = MODEL_REGISTRY[model_type]
        meta = load_model_metadata(website_id, artifacts_root=artifacts_root, model_type=model_type)
        history = load_model_history(website_id, model_type=model_type, artifacts_root=artifacts_root)
        if meta:
            statuses.append(
                {
                    **meta,
                    "model_type": model_type,
                    "display_name": spec.display_name,
                    "algorithm": spec.algorithm,
                    "description": spec.description,
                    "limitations": spec.limitations,
                    "default_config": spec.default_config,
                    "history": history[:10],
                }
            )
        else:
            statuses.append(
                {
                    "status": "untrained",
                    "website_id": website_id,
                    "model_type": model_type,
                    "display_name": spec.display_name,
                    "algorithm": spec.algorithm,
                    "description": spec.description,
                    "limitations": spec.limitations,
                    "default_config": spec.default_config,
                    "min_required_samples": spec.min_required_samples,
                    "recommended_min_samples": spec.recommended_min_samples,
                    "history": history[:10],
                }
            )
    return statuses
