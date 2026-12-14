"""Unified CLI JSON bridge between Next.js backend and CPU-only Python ML engines."""

from __future__ import annotations

import json
import sys
from typing import Any

from ml.clustering import (
    evaluate_clustering_benchmark,
    predict_clusters,
    train_clustering_model,
)
from ml.conversion import (
    evaluate_conversion_benchmark,
    predict_conversions,
    train_conversion_model,
)
from ml.evaluate import (
    evaluate_all_models,
    evaluate_independent_scenarios,
    evaluate_sample_size_sweep,
    evaluate_synthetic_benchmark,
)
from ml.features import FEATURE_NAMES, FEATURE_SCHEMA_VERSION
from ml.forecasting import (
    evaluate_forecast_benchmark,
    load_saved_forecast,
    train_and_forecast_traffic,
)
from ml.friction import (
    evaluate_friction_benchmark,
    score_friction_sessions,
    train_and_analyze_friction,
)
from ml.health import build_model_health
from ml.markov import (
    evaluate_navigation_benchmark,
    predict_navigation,
    train_navigation_model,
)
from ml.model_store import (
    get_all_models_status,
    load_model_history,
    load_model_metadata,
)
from ml.predict import predict_sessions
from ml.registry import (
    ANOMALY_DETECTION,
    CLUSTERING,
    CONVERSION_PREDICTION,
    NAVIGATION_PREDICTION,
    TRAFFIC_FORECASTING,
    UX_FRICTION,
    get_model_spec,
    list_model_specs,
)
from ml.train import (
    DEFAULT_CONTAMINATION,
    MIN_TRAINING_SAMPLES,
    RECOMMENDED_MIN_TRAINING_SAMPLES,
    train_website_model,
)


def handle_command(payload: dict[str, Any]) -> dict[str, Any]:
    action = payload.get("action")
    website_id = str(payload.get("websiteId") or "")
    model_type = str(payload.get("modelType") or ANOMALY_DETECTION)

    if action == "registry":
        return {
            "status": "ok",
            "models": list_model_specs(),
            "feature_schema_version": FEATURE_SCHEMA_VERSION,
            "feature_names": list(FEATURE_NAMES),
        }

    if action == "models_status":
        return {
            "status": "ok",
            "website_id": website_id,
            "feature_schema_version": FEATURE_SCHEMA_VERSION,
            "feature_names": list(FEATURE_NAMES),
            "models": get_all_models_status(website_id),
        }

    if action == "health":
        return {"status": "ok", **build_model_health(website_id)}

    if action == "model_history":
        return {
            "status": "ok",
            "website_id": website_id,
            "model_type": model_type,
            "history": load_model_history(website_id, model_type=model_type),
        }

    if action == "evaluate_all":
        return evaluate_all_models(seed=int(payload.get("seed", 42)))

    if model_type == ANOMALY_DETECTION:
        if action in ("train", "retrain"):
            sessions = payload.get("sessions") or []
            contamination = float(payload.get("contamination", DEFAULT_CONTAMINATION))
            min_samples = int(payload.get("minSamples", MIN_TRAINING_SAMPLES))
            return train_website_model(
                website_id,
                sessions,
                contamination=contamination,
                min_samples=min_samples,
                bump_version=True,
            )

        if action == "predict":
            sessions = payload.get("sessions") or []
            return predict_sessions(website_id, sessions)

        if action == "status":
            meta = load_model_metadata(website_id, model_type=ANOMALY_DETECTION)
            if not meta:
                return {
                    "status": "untrained",
                    "model_type": ANOMALY_DETECTION,
                    "website_id": website_id,
                    "feature_schema_version": FEATURE_SCHEMA_VERSION,
                    "feature_names": list(FEATURE_NAMES),
                    "min_required_samples": MIN_TRAINING_SAMPLES,
                    "recommended_min_samples": RECOMMENDED_MIN_TRAINING_SAMPLES,
                }
            return meta

        if action == "evaluate":
            contamination = float(payload.get("contamination", DEFAULT_CONTAMINATION))
            return evaluate_synthetic_benchmark(contamination=contamination)

        if action == "evaluate_sweep":
            contamination = float(payload.get("contamination", DEFAULT_CONTAMINATION))
            return evaluate_sample_size_sweep(contamination=contamination)

        if action == "evaluate_scenarios":
            contamination = float(payload.get("contamination", DEFAULT_CONTAMINATION))
            return evaluate_independent_scenarios(contamination=contamination)

    if model_type == CLUSTERING:
        if action in ("train", "retrain"):
            sessions = payload.get("sessions") or []
            min_k = int(payload.get("minK", payload.get("min_k", 2)))
            max_k = int(payload.get("maxK", payload.get("max_k", 6)))
            return train_clustering_model(
                website_id,
                sessions,
                min_k=min_k,
                max_k=max_k,
                bump_version=True,
            )
        if action == "predict":
            sessions = payload.get("sessions") or []
            return predict_clusters(website_id, sessions)
        if action == "evaluate":
            return evaluate_clustering_benchmark()

    if model_type == NAVIGATION_PREDICTION:
        if action in ("train", "retrain"):
            sessions = payload.get("sessions") or []
            alpha = float(payload.get("smoothingAlpha", payload.get("smoothing_alpha", 0.5)))
            top_k = int(payload.get("topK", payload.get("top_k", 3)))
            return train_navigation_model(
                website_id,
                sessions,
                smoothing_alpha=alpha,
                top_k=top_k,
                bump_version=True,
            )
        if action == "predict":
            return predict_navigation(
                website_id,
                current_node=payload.get("currentNode") or payload.get("current_node"),
                prev_node=payload.get("prevNode") or payload.get("prev_node"),
                sessions=payload.get("sessions"),
                top_k=int(payload.get("topK", payload.get("top_k", 3))),
            )
        if action == "evaluate":
            return evaluate_navigation_benchmark()

    if model_type == UX_FRICTION:
        if action in ("train", "retrain"):
            return train_and_analyze_friction(
                website_id,
                payload.get("sessions") or [],
                error_counts_by_page=payload.get("errorCountsByPage"),
                bump_version=True,
            )
        if action == "predict":
            return score_friction_sessions(
                website_id,
                payload.get("sessions") or [],
                error_counts_by_page=payload.get("errorCountsByPage"),
            )
        if action == "evaluate":
            return evaluate_friction_benchmark()

    if model_type == CONVERSION_PREDICTION:
        if action in ("train", "retrain"):
            return train_conversion_model(
                website_id,
                payload.get("sessions") or [],
                payload.get("goals") or [],
                n_estimators=int(payload.get("nEstimators", 100)),
                max_depth=int(payload.get("maxDepth", 8)),
                bump_version=True,
            )
        if action == "predict":
            return predict_conversions(website_id, payload.get("sessions") or [])
        if action == "evaluate":
            return evaluate_conversion_benchmark()

    if model_type == TRAFFIC_FORECASTING:
        if action in ("train", "retrain"):
            return train_and_forecast_traffic(
                website_id,
                payload.get("series") or [],
                granularity=str(payload.get("granularity") or "auto"),
                horizon=int(payload["horizon"]) if payload.get("horizon") is not None else None,
                bump_version=True,
            )
        if action == "predict":
            return load_saved_forecast(website_id)
        if action == "evaluate":
            return evaluate_forecast_benchmark()

    # Validate registered model types that will be activated in Phases 2-5
    try:
        spec = get_model_spec(model_type)
    except ValueError as exc:
        return {"status": "error", "message": str(exc)}

    if action == "status":
        meta = load_model_metadata(website_id, model_type=model_type)
        if not meta:
            return {
                "status": "untrained",
                "model_type": model_type,
                "display_name": spec.display_name,
                "algorithm": spec.algorithm,
                "website_id": website_id,
                "feature_schema_version": FEATURE_SCHEMA_VERSION,
                "feature_names": list(FEATURE_NAMES),
                "min_required_samples": spec.min_required_samples,
                "recommended_min_samples": spec.recommended_min_samples,
            }
        return meta

    return {
        "status": "error",
        "message": f"Action '{action}' is not yet implemented for modelType '{model_type}'.",
    }


def main() -> int:
    try:
        raw = sys.stdin.read()
        payload = json.loads(raw) if raw.strip() else {}
        result = handle_command(payload)
        sys.stdout.write(json.dumps(result))
        return 0
    except Exception as exc:
        sys.stdout.write(json.dumps({"status": "error", "message": str(exc)}))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
