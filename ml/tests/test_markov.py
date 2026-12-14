from pathlib import Path

from ml.cli import handle_command
from ml.dataset import generate_synthetic_dataset
from ml.markov import (
    evaluate_navigation_benchmark,
    predict_navigation,
    train_navigation_model,
)


def test_markov_insufficient_data(tmp_path: Path):
    small = generate_synthetic_dataset(n_normal=5, n_unusual=0, seed=42)
    res = train_navigation_model("site-small", small, artifacts_root=tmp_path)
    assert res["status"] == "insufficient_data"

    pred = predict_navigation("site-small", current_node="page:/", artifacts_root=tmp_path)
    assert pred["status"] == "insufficient_data"


def test_markov_training_prediction_and_deviations(tmp_path: Path):
    data = generate_synthetic_dataset(n_normal=60, n_unusual=10, seed=42)
    trained = train_navigation_model("site-nav", data, artifacts_root=tmp_path)

    assert trained["status"] == "trained"
    assert trained["model_version"] == "markov-v1"
    metrics = trained["evaluation_metrics"]
    assert metrics["top_1_accuracy"] is not None
    assert metrics["top_3_accuracy"] >= metrics["top_1_accuracy"]

    node_pred = predict_navigation("site-nav", current_node="/", top_k=3, artifacts_root=tmp_path)
    assert node_pred["status"] == "ok"
    assert len(node_pred["predictions"]) >= 1
    probs = [p["probability"] for p in node_pred["predictions"]]
    assert probs == sorted(probs, reverse=True)

    sess_pred = predict_navigation("site-nav", sessions=data, artifacts_root=tmp_path)
    assert sess_pred["status"] == "ok"
    assert len(sess_pred["session_predictions"]) == len(data)
    assert len(sess_pred["deviations"]) >= 1


def test_markov_benchmark_and_cli():
    bench = evaluate_navigation_benchmark()
    assert bench["is_synthetic"] is True
    assert bench["evaluated_transitions"] > 20
    assert bench["top_3_accuracy"] >= bench["top_1_accuracy"]

    cli_res = handle_command({"modelType": "navigation_prediction", "action": "evaluate"})
    assert cli_res["benchmark_type"] == "synthetic_navigation_prediction"
