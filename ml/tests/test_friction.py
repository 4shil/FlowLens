from pathlib import Path

from ml.cli import handle_command
from ml.dataset import generate_synthetic_dataset
from ml.friction import (
    METHODOLOGY_DISCLAIMER,
    evaluate_friction_benchmark,
    score_friction_sessions,
    train_and_analyze_friction,
)


def test_friction_insufficient_data(tmp_path: Path):
    small = generate_synthetic_dataset(n_normal=4, n_unusual=1, seed=42)
    res = train_and_analyze_friction("site-small", small, artifacts_root=tmp_path)
    assert res["status"] == "insufficient_data"

    pred = score_friction_sessions("site-small", small, artifacts_root=tmp_path)
    assert pred["status"] == "insufficient_data"


def test_friction_calibration_and_scoring(tmp_path: Path):
    data = generate_synthetic_dataset(n_normal=35, n_unusual=8, seed=42)
    trained = train_and_analyze_friction(
        "site-fric",
        data,
        error_counts_by_page={"/checkout": 4},
        artifacts_root=tmp_path,
    )

    assert trained["status"] == "trained"
    assert trained["model_version"] == "friction-v1"
    assert trained["methodology_note"] == METHODOLOGY_DISCLAIMER
    assert len(trained["pages"]) > 0
    assert len(trained["session_scores"]) == len(data)
    assert all(0.0 <= s["friction_score"] <= 100.0 for s in trained["session_scores"])

    # Verify observed indicator framing
    for sc in trained["session_scores"]:
        assert sc["indicator_type"] == "observed_behavioral_indicators"

    scored = score_friction_sessions("site-fric", data[:10], artifacts_root=tmp_path)
    assert scored["status"] == "ok"
    assert len(scored["session_scores"]) == 10


def test_friction_benchmark_and_cli():
    bench = evaluate_friction_benchmark()
    assert bench["is_synthetic"] is True
    assert bench["f1_score"] > 0.65
    assert bench["roc_auc"] > 0.75

    cli_res = handle_command({"modelType": "ux_friction", "action": "evaluate"})
    assert cli_res["benchmark_type"] == "synthetic_ux_friction"
