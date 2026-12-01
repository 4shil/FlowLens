"""Evaluation harness comparing Isolation Forest vs statistical baseline on held-out synthetic splits."""

from __future__ import annotations

from pathlib import Path
import tempfile
import time
from typing import Any

import numpy as np
from sklearn.metrics import (
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)

from ml.dataset import DEFAULT_SEED, split_train_test_sessions
from ml.features import compute_transition_baseline, extract_session_features
from ml.insights import compute_baseline_stats
from ml.predict import predict_sessions
from ml.train import DEFAULT_CONTAMINATION, train_website_model


def _compute_metrics(y_true: list[int], y_pred: list[int], y_score: list[float]) -> dict[str, Any]:
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
    fpr = float(fp) / float(fp + tn) if (fp + tn) > 0 else 0.0
    try:
        auc = float(roc_auc_score(y_true, y_score))
    except ValueError:
        auc = 0.0

    return {
        "precision": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, y_pred, zero_division=0)), 4),
        "f1_score": round(float(f1_score(y_true, y_pred, zero_division=0)), 4),
        "roc_auc": round(auc, 4),
        "false_positive_rate": round(fpr, 4),
        "confusion_matrix": {
            "tn": int(tn),
            "fp": int(fp),
            "fn": int(fn),
            "tp": int(tp),
        },
    }


def _statistical_threshold_baseline(
    train_sessions: list[dict[str, Any]],
    test_sessions: list[dict[str, Any]],
) -> dict[str, Any]:
    """Simple statistical baseline flagging sessions exceeding p95 on >= 2 key features."""
    t0 = time.perf_counter()
    baseline = compute_transition_baseline(train_sessions)
    train_feats = [extract_session_features(s, transition_baseline=baseline) for s in train_sessions]
    stats = compute_baseline_stats(train_feats)

    checked_keys = (
        "events_per_minute",
        "page_revisit_ratio",
        "navigation_loop_count",
        "observed_duration_sec",
        "recorded_error_frequency",
        "navigation_path_rarity",
    )

    y_pred: list[int] = []
    y_score: list[float] = []

    for s in test_sessions:
        feats = extract_session_features(s, transition_baseline=baseline)
        exceed_count = 0
        for k in checked_keys:
            threshold = stats.get(k, {}).get("p95", 0.0)
            if feats.get(k, 0.0) > max(threshold, 1e-6):
                exceed_count += 1
        y_pred.append(1 if exceed_count >= 2 else 0)
        y_score.append(round(exceed_count / len(checked_keys), 4))

    latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    y_true = [int(s["label"]) for s in test_sessions]
    metrics = _compute_metrics(y_true, y_pred, y_score)
    metrics["inference_latency_ms"] = latency_ms
    return metrics


def evaluate_synthetic_benchmark(
    contamination: float = DEFAULT_CONTAMINATION,
    seed: int = DEFAULT_SEED,
) -> dict[str, Any]:
    """Runs held-out synthetic benchmark for Isolation Forest and statistical baseline."""
    train_sessions, test_sessions = split_train_test_sessions(seed=seed)

    with tempfile.TemporaryDirectory() as tmp_dir:
        train_meta = train_website_model(
            "synthetic-eval",
            train_sessions,
            contamination=contamination,
            random_state=seed,
            artifacts_root=Path(tmp_dir),
        )
        pred_result = predict_sessions(
            "synthetic-eval",
            test_sessions,
            artifacts_root=Path(tmp_dir),
        )

    predictions = pred_result["predictions"]
    y_true = [int(s["label"]) for s in test_sessions]
    y_pred = [1 if p["classification"] == "unusual" else 0 for p in predictions]
    y_score = [float(p["anomaly_score"]) for p in predictions]

    iforest_metrics = _compute_metrics(y_true, y_pred, y_score)
    iforest_metrics["training_duration_ms"] = train_meta["training_duration_ms"]
    iforest_metrics["inference_latency_ms"] = pred_result["inference_latency_ms"]
    iforest_metrics["artifact_size_bytes"] = train_meta["artifact_size_bytes"]

    baseline_metrics = _statistical_threshold_baseline(train_sessions, test_sessions)

    return {
        "benchmark_type": "synthetic_held_out",
        "is_synthetic": True,
        "seed": seed,
        "train_samples": len(train_sessions),
        "test_samples": len(test_sessions),
        "test_normal_count": sum(1 for y in y_true if y == 0),
        "test_unusual_count": sum(1 for y in y_true if y == 1),
        "isolation_forest": iforest_metrics,
        "statistical_baseline": baseline_metrics,
    }
