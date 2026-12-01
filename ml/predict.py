"""CPU-only Isolation Forest anomaly scoring and inference for FlowLens."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
import time
from typing import Any

import numpy as np

from ml.features import (
    extract_session_features,
    features_to_vector,
    validate_feature_schema,
)
from ml.insights import generate_supporting_observations
from ml.model_store import load_model_artifact


def _normalize_anomaly_score(decision_val: float) -> float:
    """Maps Isolation Forest decision_function (negative=outlier, positive=inlier) to [0, 1].

    Higher score => more unusual (decision_val < 0 => score > 0.5).
    """
    # Smooth logistic transform centered at 0 (IsolationForest decision threshold)
    score = 1.0 / (1.0 + float(np.exp(6.0 * decision_val)))
    return round(max(0.0, min(1.0, score)), 4)


def predict_sessions(
    website_id: str,
    sessions: list[dict[str, Any]],
    *,
    artifacts_root: Path | str | None = None,
) -> dict[str, Any]:
    """Scores recorded sessions against the saved website-specific Isolation Forest model."""
    artifact = load_model_artifact(website_id, artifacts_root=artifacts_root)
    if artifact is None:
        return {
            "status": "insufficient_data",
            "website_id": website_id,
            "message": "No trained Isolation Forest model found for this website.",
            "predictions": [],
        }

    validate_feature_schema(
        artifact.get("feature_schema_version", ""),
        artifact.get("feature_names", []),
    )

    if not sessions:
        return {
            "status": "ok",
            "website_id": website_id,
            "model_version": artifact["model_version"],
            "analyzed_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            "inference_latency_ms": 0.0,
            "predictions": [],
        }

    t0 = time.perf_counter()

    model = artifact["model"]
    scaler = artifact["scaler"]
    transition_baseline = artifact.get("transition_baseline") or {}
    baseline_stats = artifact.get("baseline_stats") or {}

    feature_dicts = [
        extract_session_features(s, transition_baseline=transition_baseline)
        for s in sessions
    ]
    X = np.array([features_to_vector(fd) for fd in feature_dicts], dtype=float)
    X_scaled = scaler.transform(X)

    raw_preds = model.predict(X_scaled)  # -1 = anomaly, 1 = normal
    raw_decisions = model.decision_function(X_scaled)
    analyzed_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")

    predictions: list[dict[str, Any]] = []
    for idx, session in enumerate(sessions):
        classification = "unusual" if int(raw_preds[idx]) == -1 else "normal"
        score = _normalize_anomaly_score(float(raw_decisions[idx]))
        feats = feature_dicts[idx]
        observations = generate_supporting_observations(
            feats,
            baseline_stats=baseline_stats,
            classification=classification,
        )

        predictions.append(
            {
                "session_id": session.get("sessionId") or session.get("session_id"),
                "website_id": website_id,
                "model_version": artifact["model_version"],
                "anomaly_score": score,
                "classification": classification,
                "observations": observations,
                "features": feats,
                "analyzed_at": analyzed_at,
            }
        )

    latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    return {
        "status": "ok",
        "website_id": website_id,
        "model_version": artifact["model_version"],
        "feature_schema_version": artifact["feature_schema_version"],
        "analyzed_at": analyzed_at,
        "inference_latency_ms": latency_ms,
        "predictions": predictions,
    }
