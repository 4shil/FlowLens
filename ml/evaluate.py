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

from ml.dataset import (
    DEFAULT_SEED,
    NORMAL_SCENARIOS,
    UNUSUAL_SCENARIOS,
    generate_synthetic_dataset,
    split_train_test_sessions,
)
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


def evaluate_sample_size_sweep(
    sample_sizes: tuple[int, ...] = (15, 30, 50, 100, 200),
    contamination: float = DEFAULT_CONTAMINATION,
    seed: int = DEFAULT_SEED,
) -> dict[str, Any]:
    """Evaluates Isolation Forest and statistical baseline across varying training sample sizes."""
    test_sessions = generate_synthetic_dataset(n_normal=100, n_unusual=30, seed=seed + 1000)
    y_true = [int(s["label"]) for s in test_sessions]

    results: list[dict[str, Any]] = []
    for n in sample_sizes:
        n_unusual = max(1, round(n * contamination))
        n_normal = max(1, n - n_unusual)
        train_sessions = generate_synthetic_dataset(
            n_normal=n_normal,
            n_unusual=n_unusual,
            seed=seed + n,
        )

        with tempfile.TemporaryDirectory() as tmp_dir:
            train_meta = train_website_model(
                f"sweep-{n}",
                train_sessions,
                contamination=contamination,
                random_state=seed,
                artifacts_root=Path(tmp_dir),
            )
            pred_result = predict_sessions(
                f"sweep-{n}",
                test_sessions,
                artifacts_root=Path(tmp_dir),
            )

        predictions = pred_result["predictions"]
        y_pred = [1 if p["classification"] == "unusual" else 0 for p in predictions]
        y_score = [float(p["anomaly_score"]) for p in predictions]

        if_metrics = _compute_metrics(y_true, y_pred, y_score)
        if_metrics["training_duration_ms"] = train_meta["training_duration_ms"]
        if_metrics["inference_latency_ms"] = pred_result["inference_latency_ms"]
        if_metrics["artifact_size_bytes"] = train_meta["artifact_size_bytes"]

        baseline_metrics = _statistical_threshold_baseline(train_sessions, test_sessions)
        results.append(
            {
                "train_samples": len(train_sessions),
                "is_preliminary": bool(train_meta.get("is_preliminary", False)),
                "isolation_forest": if_metrics,
                "statistical_baseline": baseline_metrics,
            }
        )

    return {
        "benchmark_type": "sample_size_sweep",
        "is_synthetic": True,
        "seed": seed,
        "test_samples": len(test_sessions),
        "sweep": results,
    }


def evaluate_independent_scenarios(
    contamination: float = DEFAULT_CONTAMINATION,
    seed: int = DEFAULT_SEED,
) -> dict[str, Any]:
    """Breaks down detection accuracy by independent normal and unusual navigation scenarios."""
    train_sessions, test_sessions = split_train_test_sessions(
        seed=seed,
        train_normal=120,
        train_unusual=12,
        test_normal=120,
        test_unusual=60,
    )

    with tempfile.TemporaryDirectory() as tmp_dir:
        train_website_model(
            "scenario-eval",
            train_sessions,
            contamination=contamination,
            random_state=seed,
            artifacts_root=Path(tmp_dir),
        )
        pred_result = predict_sessions(
            "scenario-eval",
            test_sessions,
            artifacts_root=Path(tmp_dir),
        )

    pred_by_id = {p["session_id"]: p for p in pred_result["predictions"]}
    scenario_breakdown: dict[str, dict[str, Any]] = {}

    for scenario in (*NORMAL_SCENARIOS, *UNUSUAL_SCENARIOS):
        matching = [s for s in test_sessions if s.get("scenario") == scenario]
        expected_label = 1 if scenario in UNUSUAL_SCENARIOS else 0
        correct = sum(
            1
            for s in matching
            if (1 if pred_by_id[s["sessionId"]]["classification"] == "unusual" else 0)
            == expected_label
        )
        scores = [float(pred_by_id[s["sessionId"]]["anomaly_score"]) for s in matching]
        scenario_breakdown[scenario] = {
            "expected_classification": "unusual" if expected_label == 1 else "normal",
            "total": len(matching),
            "correct": correct,
            "accuracy": round(correct / len(matching), 4) if matching else 0.0,
            "mean_anomaly_score": round(float(np.mean(scores)), 4) if scores else 0.0,
        }

    return {
        "benchmark_type": "independent_scenarios",
        "is_synthetic": True,
        "seed": seed,
        "scenarios": scenario_breakdown,
    }


def evaluate_all_models(seed: int = DEFAULT_SEED) -> dict[str, Any]:
    """Runs independent synthetic benchmarks for all 6 FlowLens 2.0 intelligence engines.

    Explicitly separates synthetic scenario benchmarks from automated test-browser runs
    and real human website traffic.
    """
    from ml.clustering import evaluate_clustering_benchmark
    from ml.conversion import evaluate_conversion_benchmark
    from ml.forecasting import evaluate_forecast_benchmark
    from ml.friction import evaluate_friction_benchmark
    from ml.markov import evaluate_navigation_benchmark

    anomaly_eval = evaluate_synthetic_benchmark(seed=seed)
    clustering_eval = evaluate_clustering_benchmark(seed=seed)
    navigation_eval = evaluate_navigation_benchmark(seed=seed)
    friction_eval = evaluate_friction_benchmark(seed=seed)
    conversion_eval = evaluate_conversion_benchmark(seed=seed)
    forecast_eval = evaluate_forecast_benchmark(seed=seed)

    return {
        "status": "ok",
        "benchmark_type": "unified_ml_suite",
        "is_synthetic": True,
        "seed": seed,
        "traffic_source_distinction": {
            "synthetic_scenarios": (
                "Controlled algorithmic session and series generators evaluated below; "
                "reproducible and isolated per model."
            ),
            "automated_test_browser": (
                "Playwright headless Chromium executions against /demo-store flowing through "
                "/script.js and /api/send; realistic DOM timings but scripted flows."
            ),
            "real_human_traffic": (
                "Live production visitor telemetry; differs in noise, device variety, and seasonality "
                "and requires per-website validation rather than assuming synthetic metrics transfer."
            ),
        },
        "models": {
            "anomaly_detection": anomaly_eval,
            "clustering": clustering_eval,
            "navigation_prediction": navigation_eval,
            "ux_friction": friction_eval,
            "conversion_prediction": conversion_eval,
            "traffic_forecasting": forecast_eval,
        },
    }
