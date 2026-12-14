"""Derived model-health reporting shared by every FlowLens intelligence model.

Health is computed deterministically from stored metadata/history only —
no fabricated metrics. A model is ``healthy`` when trained on at least the
recommended sample count within the freshness window, ``preliminary`` when
trained below the recommended count, ``stale`` when its last training is
older than the freshness window, and ``untrained`` when no artifact exists.
"""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from ml.model_store import load_model_history, load_model_metadata
from ml.registry import ALL_MODEL_TYPES, MODEL_REGISTRY

HEALTH_STALE_DAYS = 30


def _parse_timestamp(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        return value
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def build_model_health(
    website_id: str,
    artifacts_root: Path | str | None = None,
    *,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Returns per-model health entries for one website across all registered models."""
    current = now or datetime.now(timezone.utc)
    models: list[dict[str, Any]] = []

    for model_type in ALL_MODEL_TYPES:
        spec = MODEL_REGISTRY[model_type]
        meta = load_model_metadata(website_id, artifacts_root=artifacts_root, model_type=model_type)
        history = load_model_history(website_id, model_type=model_type, artifacts_root=artifacts_root)

        if not meta:
            models.append(
                {
                    "model_type": model_type,
                    "display_name": spec.display_name,
                    "algorithm": spec.algorithm,
                    "health": "untrained",
                    "status": "untrained",
                    "model_version": None,
                    "version_number": None,
                    "sample_count": 0,
                    "min_required_samples": spec.min_required_samples,
                    "recommended_min_samples": spec.recommended_min_samples,
                    "is_preliminary": False,
                    "trained_at": None,
                    "age_days": None,
                    "training_duration_ms": None,
                    "inference_latency_ms": None,
                    "artifact_size_bytes": None,
                    "history_count": len(history),
                    "warnings": [
                        f"No trained {spec.display_name} model for this website yet "
                        f"(minimum {spec.min_required_samples} sessions required)."
                    ],
                }
            )
            continue

        trained_at_dt = _parse_timestamp(meta.get("trained_at"))
        age_days = None
        if trained_at_dt is not None:
            age_days = round(max(0.0, (current - trained_at_dt).total_seconds() / 86400.0), 2)

        is_preliminary = bool(meta.get("is_preliminary", False))
        if is_preliminary:
            health = "preliminary"
        elif age_days is not None and age_days > HEALTH_STALE_DAYS:
            health = "stale"
        else:
            health = "healthy"

        warnings: list[str] = []
        if meta.get("preliminary_warning"):
            warnings.append(str(meta["preliminary_warning"]))
        if health == "stale":
            warnings.append(
                f"Model was last trained {age_days} days ago; retrain to reflect recent traffic."
            )
        sample_count = meta.get("sample_count")
        if isinstance(sample_count, int) and sample_count < spec.recommended_min_samples and not is_preliminary:
            warnings.append(
                f"Trained on {sample_count} sessions, below the recommended "
                f"{spec.recommended_min_samples} for {spec.display_name}."
            )

        models.append(
            {
                "model_type": model_type,
                "display_name": spec.display_name,
                "algorithm": spec.algorithm,
                "health": health,
                "status": meta.get("status", "trained"),
                "model_version": meta.get("model_version"),
                "version_number": meta.get("version_number"),
                "sample_count": sample_count,
                "min_required_samples": spec.min_required_samples,
                "recommended_min_samples": spec.recommended_min_samples,
                "is_preliminary": is_preliminary,
                "trained_at": meta.get("trained_at"),
                "age_days": age_days,
                "training_duration_ms": meta.get("training_duration_ms"),
                "inference_latency_ms": meta.get("inference_latency_ms"),
                "artifact_size_bytes": meta.get("artifact_size_bytes"),
                "history_count": len(history),
                "warnings": warnings,
            }
        )

    return {
        "website_id": website_id,
        "generated_at": current.isoformat().replace("+00:00", "Z"),
        "stale_after_days": HEALTH_STALE_DAYS,
        "models": models,
    }
