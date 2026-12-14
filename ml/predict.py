"""CPU-only Isolation Forest anomaly scoring and inference for FlowLens."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
import time
from typing import Any

import numpy as np

from ml.features import extract_session_diagnostics, validate_feature_schema
from ml.insights import (
    compute_historical_comparison,
    generate_supporting_observations,
    summarize_anomalous_patterns,
)
from ml.model_store import load_model_artifact
from ml.preprocessing import extract_feature_matrix, transform_with_scaler
from ml.registry import ANOMALY_DETECTION


def _normalize_anomaly_score(decision_val: float) -> float:
    """Maps Isolation Forest decision_function (negative=outlier, positive=inlier) to [0, 1].

    Higher score => more unusual (decision_val < 0 => score > 0.5).
    """
    score = 1.0 / (1.0 + float(np.exp(6.0 * decision_val)))
    return round(max(0.0, min(1.0, score)), 4)


def predict_sessions(
    website_id: str,
    sessions: list[dict[str, Any]],
    *,
    artifacts_root: Path | str | None = None,
) -> dict[str, Any]:
    """Scores recorded sessions against the saved website-specific Isolation Forest model."""
    artifact = load_model_artifact(
        website_id,
        artifacts_root=artifacts_root,
        model_type=ANOMALY_DETECTION,
    )
    if artifact is None:
        return {
            "status": "insufficient_data",
            "model_type": ANOMALY_DETECTION,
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
            "model_type": ANOMALY_DETECTION,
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
    sequence_baseline = artifact.get("sequence_baseline") or {}
    baseline_stats = artifact.get("baseline_stats") or {}

    X, feature_dicts, _, _ = extract_feature_matrix(
        sessions,
        transition_baseline=transition_baseline,
        sequence_baseline=sequence_baseline,
    )
    X_scaled = transform_with_scaler(scaler, X)

    raw_preds = model.predict(X_scaled)  # -1 = anomaly, 1 = normal
    raw_decisions = model.decision_function(X_scaled)
    analyzed_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")

    predictions: list[dict[str, Any]] = []
    for idx, session in enumerate(sessions):
        classification = "unusual" if int(raw_preds[idx]) == -1 else "normal"
        score = _normalize_anomaly_score(float(raw_decisions[idx]))
        feats = feature_dicts[idx]
        diagnostics = extract_session_diagnostics(
            session,
            transition_baseline=transition_baseline,
            sequence_baseline=sequence_baseline,
        )
        observations = generate_supporting_observations(
            feats,
            baseline_stats=baseline_stats,
            classification=classification,
            diagnostics=diagnostics,
        )
        historical_comparison = compute_historical_comparison(feats, baseline_stats)
        anomalous_patterns = summarize_anomalous_patterns(
            feats,
            diagnostics=diagnostics,
            baseline_stats=baseline_stats,
        )

        predictions.append(
            {
                "session_id": session.get("sessionId") or session.get("session_id"),
                "website_id": website_id,
                "model_type": ANOMALY_DETECTION,
                "model_version": artifact["model_version"],
                "anomaly_score": score,
                "classification": classification,
                "observations": observations,
                "features": feats,
                "historical_comparison": historical_comparison,
                "anomalous_patterns": anomalous_patterns,
                "diagnostics": diagnostics,
                "analyzed_at": analyzed_at,
            }
        )

    latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    return {
        "status": "ok",
        "model_type": ANOMALY_DETECTION,
        "website_id": website_id,
        "model_version": artifact["model_version"],
        "feature_schema_version": artifact["feature_schema_version"],
        "analyzed_at": analyzed_at,
        "inference_latency_ms": latency_ms,
        "predictions": predictions,
    }
