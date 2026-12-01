"""CPU-only Isolation Forest training pipeline for FlowLens."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
import time
from typing import Any

import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

from ml.features import (
    FEATURE_NAMES,
    FEATURE_SCHEMA_VERSION,
    compute_transition_baseline,
    extract_session_features,
    features_to_vector,
)
from ml.insights import compute_baseline_stats
from ml.model_store import (
    acquire_training_lock,
    load_model_metadata,
    save_model_artifact_atomic,
)

DEFAULT_SEED = 42
DEFAULT_CONTAMINATION = 0.08
MIN_TRAINING_SAMPLES = 15
RECOMMENDED_MIN_TRAINING_SAMPLES = 50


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

    if sample_count < min_samples:
        return {
            "status": "insufficient_data",
            "website_id": website_id,
            "sample_count": sample_count,
            "min_required_samples": min_samples,
            "message": (
                f"At least {min_samples} recorded non-empty sessions are required to train "
                f"an Isolation Forest model (currently {sample_count})."
            ),
        }

    contamination_clamped = max(0.01, min(0.45, float(contamination)))

    with acquire_training_lock(website_id, artifacts_root=artifacts_root):
        t0 = time.perf_counter()

        transition_baseline = compute_transition_baseline(valid_sessions)
        feature_dicts = [
            extract_session_features(s, transition_baseline=transition_baseline)
            for s in valid_sessions
        ]
        X = np.array([features_to_vector(fd) for fd in feature_dicts], dtype=float)

        scaler = StandardScaler()
        X_scaled = scaler.fit_transform(X)

        model = IsolationForest(
            n_estimators=100,
            contamination=contamination_clamped,
            random_state=int(random_state),
            n_jobs=1,  # Strict single-thread CPU-only predictability
        )
        model.fit(X_scaled)

        # Calibrate decision_function range on training data for stable 0..1 scoring
        raw_scores = model.decision_function(X_scaled)
        score_min = float(np.min(raw_scores))
        score_max = float(np.max(raw_scores))

        baseline_stats = compute_baseline_stats(feature_dicts)
        duration_ms = round((time.perf_counter() - t0) * 1000.0, 2)

        prev_meta = load_model_metadata(website_id, artifacts_root=artifacts_root)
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

        artifact = {
            "model": model,
            "scaler": scaler,
            "feature_schema_version": FEATURE_SCHEMA_VERSION,
            "feature_names": list(FEATURE_NAMES),
            "model_version": model_version,
            "version_number": version_number,
            "contamination": contamination_clamped,
            "random_state": int(random_state),
            "transition_baseline": transition_baseline,
            "baseline_stats": baseline_stats,
            "score_calibration": {"min": score_min, "max": score_max},
            "trained_at": trained_at,
            "sample_count": sample_count,
            "recommended_min_samples": RECOMMENDED_MIN_TRAINING_SAMPLES,
            "is_preliminary": is_preliminary,
            "preliminary_warning": preliminary_warning,
            "training_duration_ms": duration_ms,
        }

        metadata = {
            "status": "trained",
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
        }

        saved_meta = save_model_artifact_atomic(
            website_id,
            artifact=artifact,
            metadata=metadata,
            artifacts_root=artifacts_root,
        )
        return saved_meta
