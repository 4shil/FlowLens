from pathlib import Path
import pytest

from ml.cli import handle_command
from ml.dataset import generate_synthetic_dataset, split_train_test_sessions
from ml.evaluate import evaluate_synthetic_benchmark
from ml.model_store import (
    acquire_training_lock,
    load_model_artifact,
    save_model_artifact_atomic,
)
from ml.predict import predict_sessions
from ml.train import train_website_model


def test_synthetic_dataset_and_leakage_prevention():
    train, test = split_train_test_sessions(seed=42)
    assert len(train) == 110
    assert len(test) == 80
    assert all(s["is_synthetic"] is True for s in train)
    assert all(s["is_synthetic"] is True for s in test)
    # Different seeds => disjoint timestamps/events
    assert train[0]["events"] != test[0]["events"]


def test_insufficient_training_data(tmp_path: Path):
    small = generate_synthetic_dataset(n_normal=5, n_unusual=0)
    res = train_website_model("site-small", small, min_samples=15, artifacts_root=tmp_path)
    assert res["status"] == "insufficient_data"
    assert res["sample_count"] == 5

    pred = predict_sessions("site-small", small, artifacts_root=tmp_path)
    assert pred["status"] == "insufficient_data"
    assert pred["predictions"] == []


def test_reproducible_training_serialization_and_prediction(tmp_path: Path):
    data = generate_synthetic_dataset(n_normal=40, n_unusual=5, seed=42)
    meta_a = train_website_model("site-a", data, artifacts_root=tmp_path)
    meta_b = train_website_model("site-b", data, artifacts_root=tmp_path)

    assert meta_a["status"] == "trained"
    assert meta_a["model_version"] == "iforest-v1"
    assert meta_a["artifact_size_bytes"] > 0

    pred_a = predict_sessions("site-a", data[:10], artifacts_root=tmp_path)
    pred_b = predict_sessions("site-b", data[:10], artifacts_root=tmp_path)

    assert pred_a["status"] == "ok"
    assert len(pred_a["predictions"]) == 10
    scores_a = [p["anomaly_score"] for p in pred_a["predictions"]]
    scores_b = [p["anomaly_score"] for p in pred_b["predictions"]]
    assert scores_a == scores_b

    for pred in pred_a["predictions"]:
        assert 0.0 <= pred["anomaly_score"] <= 1.0
        assert pred["classification"] in ("normal", "unusual")
        assert len(pred["observations"]) >= 1


def test_atomic_replacement_and_training_lock(tmp_path: Path):
    data = generate_synthetic_dataset(n_normal=25, n_unusual=3, seed=42)
    train_website_model("site-lock", data, artifacts_root=tmp_path)
    original = load_model_artifact("site-lock", artifacts_root=tmp_path)
    assert original is not None

    # Simulate failed atomic write (unpicklable object) -> existing model stays intact
    with pytest.raises(Exception):
        save_model_artifact_atomic(
            "site-lock",
            artifact={"bad": lambda x: x},
            metadata={"status": "broken"},
            artifacts_root=tmp_path,
        )
    after_fail = load_model_artifact("site-lock", artifacts_root=tmp_path)
    assert after_fail["model_version"] == original["model_version"]

    # Concurrent training lock raises RuntimeError
    with acquire_training_lock("site-lock", artifacts_root=tmp_path):
        with pytest.raises(RuntimeError, match="Concurrent training"):
            train_website_model("site-lock", data, artifacts_root=tmp_path)


def test_schema_compatibility_check(tmp_path: Path):
    data = generate_synthetic_dataset(n_normal=25, n_unusual=2, seed=42)
    train_website_model("site-schema", data, artifacts_root=tmp_path)
    artifact = load_model_artifact("site-schema", artifacts_root=tmp_path)
    artifact["feature_schema_version"] = "0.0.1-stale"
    save_model_artifact_atomic(
        "site-schema",
        artifact=artifact,
        metadata={"status": "trained"},
        artifacts_root=tmp_path,
    )

    with pytest.raises(ValueError, match="Feature schema version mismatch"):
        predict_sessions("site-schema", data[:2], artifacts_root=tmp_path)


def test_evaluation_and_cli_benchmark():
    report = evaluate_synthetic_benchmark()
    assert report["is_synthetic"] is True
    assert report["isolation_forest"]["f1_score"] > 0.5
    assert report["isolation_forest"]["roc_auc"] > 0.7
    assert "statistical_baseline" in report

    cli_eval = handle_command({"action": "evaluate"})
    assert cli_eval["benchmark_type"] == "synthetic_held_out"

    sweep = handle_command({"action": "evaluate_sweep"})
    assert sweep["benchmark_type"] == "sample_size_sweep"
    assert [row["train_samples"] for row in sweep["sweep"]] == [15, 30, 50, 100, 200]
    assert sweep["sweep"][0]["is_preliminary"] is True
    assert sweep["sweep"][2]["is_preliminary"] is False

    scenarios = handle_command({"action": "evaluate_scenarios"})
    assert scenarios["benchmark_type"] == "independent_scenarios"
    assert "rapid_navigation" in scenarios["scenarios"]
    assert "homepage_browsing" in scenarios["scenarios"]


def test_preliminary_model_warning_threshold(tmp_path: Path):
    small_data = generate_synthetic_dataset(n_normal=18, n_unusual=2, seed=42)
    small_meta = train_website_model("site-small", small_data, artifacts_root=tmp_path)
    assert small_meta["status"] == "trained"
    assert small_meta["is_preliminary"] is True
    assert "Preliminary model" in str(small_meta["preliminary_warning"])

    adequate_data = generate_synthetic_dataset(n_normal=50, n_unusual=5, seed=42)
    adequate_meta = train_website_model("site-adequate", adequate_data, artifacts_root=tmp_path)
    assert adequate_meta["status"] == "trained"
    assert adequate_meta["is_preliminary"] is False
    assert adequate_meta["preliminary_warning"] is None


def test_unified_registry_history_and_historical_comparison(tmp_path: Path):
    from ml.model_store import get_all_models_status, load_model_history
    from ml.registry import ALL_MODEL_TYPES

    reg = handle_command({"action": "registry"})
    assert reg["status"] == "ok"
    assert len(reg["models"]) == len(ALL_MODEL_TYPES) == 6

    data = generate_synthetic_dataset(n_normal=30, n_unusual=5, seed=42)
    train_website_model("site-unified", data, artifacts_root=tmp_path)
    train_website_model("site-unified", data, artifacts_root=tmp_path)

    history = load_model_history("site-unified", artifacts_root=tmp_path)
    assert len(history) == 2
    assert history[0]["model_version"] == "iforest-v2"

    all_status = get_all_models_status("site-unified", artifacts_root=tmp_path)
    assert len(all_status) == 6
    anom_status = next(m for m in all_status if m["model_type"] == "anomaly_detection")
    assert anom_status["status"] == "trained"
    assert anom_status["version_number"] == 2

    pred = predict_sessions("site-unified", data[:5], artifacts_root=tmp_path)
    assert pred["status"] == "ok"
    first = pred["predictions"][0]
    assert isinstance(first["historical_comparison"], list)
    assert len(first["historical_comparison"]) >= 5
    assert isinstance(first["anomalous_patterns"], list)


def test_unified_evaluate_all_models_and_traffic_distinction():
    result = handle_command({"action": "evaluate_all", "seed": 42})
    assert result["status"] == "ok"
    assert result["is_synthetic"] is True
    distinction = result["traffic_source_distinction"]
    assert "synthetic_scenarios" in distinction
    assert "automated_test_browser" in distinction
    assert "real_human_traffic" in distinction

    models = result["models"]
    assert set(models.keys()) == {
        "anomaly_detection",
        "clustering",
        "navigation_prediction",
        "ux_friction",
        "conversion_prediction",
        "traffic_forecasting",
    }
    assert models["anomaly_detection"]["isolation_forest"]["roc_auc"] > 0.7
    assert models["clustering"]["silhouette_score"] > 0.1
    assert models["navigation_prediction"]["top_3_accuracy"] >= models["navigation_prediction"]["top_1_accuracy"]
    assert models["ux_friction"]["f1_score"] > 0.5
    assert models["conversion_prediction"]["roc_auc"] > 0.6
    assert models["traffic_forecasting"]["mae"] >= 0.0
    assert models["traffic_forecasting"]["beats_naive_mae"] is True
