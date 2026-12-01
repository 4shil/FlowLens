"""CLI JSON bridge between Next.js backend and CPU-only Python ML module."""

from __future__ import annotations

import json
import sys
from typing import Any

from ml.evaluate import (
    evaluate_independent_scenarios,
    evaluate_sample_size_sweep,
    evaluate_synthetic_benchmark,
)
from ml.features import FEATURE_NAMES, FEATURE_SCHEMA_VERSION
from ml.model_store import load_model_metadata
from ml.predict import predict_sessions
from ml.train import (
    DEFAULT_CONTAMINATION,
    MIN_TRAINING_SAMPLES,
    RECOMMENDED_MIN_TRAINING_SAMPLES,
    train_website_model,
)


def handle_command(payload: dict[str, Any]) -> dict[str, Any]:
    action = payload.get("action")
    website_id = str(payload.get("websiteId") or "")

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
        meta = load_model_metadata(website_id)
        if not meta:
            return {
                "status": "untrained",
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

    return {"status": "error", "message": f"Unknown ML CLI action: {action}"}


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
