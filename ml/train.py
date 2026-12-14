"""CPU-only Isolation Forest training pipeline for FlowLens."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
import time
from typing import Any

import numpy as np
from sklearn.ensemble import IsolationForest

from ml.features import FEATURE_NAMES, FEATURE_SCHEMA_VERSION
from ml.insights import compute_baseline_stats
from ml.model_store import (
    acquire_training_lock,
    load_model_metadata,
    save_model_artifact_atomic,
)
from ml.preprocessing import extract_feature_matrix, fit_scaler
from ml.registry import ANOMALY_DETECTION, MODEL_REGISTRY, assess_sufficiency

DEFAULT_SEED = 42
DEFAULT_CONTAMINATION = 0.08
MIN_TRAINING_SAMPLES = MODEL_REGISTRY[ANOMALY_DETECTION].min_required_samples
RECOMMENDED_MIN_TRAINING_SAMPLES = MODEL_REGISTRY[ANOMALY_DETECTION].recommended_min_samples


def train_website_model(
    website_id: str,
    sessions: list[dict[str, Any]],
    *,
    contamination: float = DEFAULT_CONTAMINATION,
    random_state: int = DEFAULT_SEED,
    min_samples: int = MIN_TRAINING_SAMPLES,
    artifacts_root: Path | str | None = None,
    bump_version: bool = True,
) -> dict[str, Any]:
    """Trains a website-specific CPU-only Isolation Forest model and persists it atomically."""
    valid_sessions = [s for s in (sessions or []) if s.get("events")]
    sample_count = len(valid_sessions)

    assessment = assess_sufficiency(ANOMALY_DETECTION, sample_count)
    if not assessment["sufficient"] or sample_count < min_samples:
        return {
            "status": "insufficient_data",
            "model_type": ANOMALY_DETECTION,
            "website_id": website_id,
            "sample_count": sample_count,
            "min_required_samples": min_samples,
            "recommended_min_samples": RECOMMENDED_MIN_TRAINING_SAMPLES,
            "message": assessment["message"]
            or (
                f"At least {min_samples} recorded non-empty sessions are required to train "
                f"an Isolation Forest model (currently {sample_count})."
            ),
        }

    contamination_clamped = max(0.01, min(0.45, float(contamination)))

    with acquire_training_lock(
        website_id,
        artifacts_root=artifacts_root,
        model_type=ANOMALY_DETECTION,
    ):
        t0 = time.perf_counter()

        X, feature_dicts, transition_baseline, sequence_baseline = extract_feature_matrix(
            valid_sessions
        )
        scaler, X_scaled = fit_scaler(X)

        model = IsolationForest(
            n_estimators=100,
            contamination=contamination_clamped,
            random_state=int(random_state),
            n_jobs=1,  # Strict single-thread CPU-only predictability
        )
        model.fit(X_scaled)

        # Calibrate decision_function range on training data for stable 0..1 scoring
        raw_scores = model.decision_function(X_scaled)
        raw_preds = model.predict(X_scaled)
        score_min = float(np.min(raw_scores))
        score_max = float(np.max(raw_scores))
        unusual_train = int(np.sum(raw_preds == -1))

        baseline_stats = compute_baseline_stats(feature_dicts)
        duration_ms = round((time.perf_counter() - t0) * 1000.0, 2)

        prev_meta = load_model_metadata(
            website_id,
            artifacts_root=artifacts_root,
            model_type=ANOMALY_DETECTION,
        )
        prev_ver_num = 0
        if prev_meta and isinstance(prev_meta.get("version_number"), int):
            prev_ver_num = prev_meta["version_number"]
        version_number = (prev_ver_num + 1) if bump_version else max(1, prev_ver_num)
        model_version = f"iforest-v{version_number}"

        trained_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
        is_preliminary = sample_count < RECOMMENDED_MIN_TRAINING_SAMPLES
        preliminary_warning = (
            f"Preliminary model trained on {sample_count} sessions. Collect at least "
            f"{RECOMMENDED_MIN_TRAINING_SAMPLES} sessions and retrain for more stable anomaly boundaries."
            if is_preliminary
            else None
        )

        training_summary = {
            "unusual_count": unusual_train,
            "unusual_rate": round(unusual_train / sample_count, 4),
            "decision_min": round(score_min, 4),
            "decision_max": round(score_max, 4),
        }

        artifact = {
            "model": model,
            "scaler": scaler,
            "model_type": ANOMALY_DETECTION,
            "feature_schema_version": FEATURE_SCHEMA_VERSION,
            "feature_names": list(FEATURE_NAMES),
            "model_version": model_version,
            "version_number": version_number,
            "contamination": contamination_clamped,
            "random_state": int(random_state),
            "transition_baseline": transition_baseline,
            "sequence_baseline": sequence_baseline,
            "baseline_stats": baseline_stats,
            "score_calibration": {"min": score_min, "max": score_max},
            "training_summary": training_summary,
            "trained_at": trained_at,
            "sample_count": sample_count,
            "recommended_min_samples": RECOMMENDED_MIN_TRAINING_SAMPLES,
            "is_preliminary": is_preliminary,
            "preliminary_warning": preliminary_warning,
            "training_duration_ms": duration_ms,
        }

        metadata = {
            "status": "trained",
            "model_type": ANOMALY_DETECTION,
            "website_id": website_id,
            "model_version": model_version,
            "version_number": version_number,
            "feature_schema_version": FEATURE_SCHEMA_VERSION,
            "feature_names": list(FEATURE_NAMES),
            "contamination": contamination_clamped,
            "random_state": int(random_state),
            "sample_count": sample_count,
            "min_required_samples": min_samples,
            "recommended_min_samples": RECOMMENDED_MIN_TRAINING_SAMPLES,
            "is_preliminary": is_preliminary,
            "preliminary_warning": preliminary_warning,
            "training_duration_ms": duration_ms,
            "trained_at": trained_at,
            "baseline_stats": baseline_stats,
            "training_summary": training_summary,
        }

        saved_meta = save_model_artifact_atomic(
            website_id,
            artifact=artifact,
            metadata=metadata,
            artifacts_root=artifacts_root,
            model_type=ANOMALY_DETECTION,
            record_history=True,
        )
        return saved_meta
