from datetime import datetime, timedelta, timezone
from pathlib import Path

from ml.cli import handle_command
from ml.conversion import (
    _prepare_leakage_free_session,
    evaluate_conversion_benchmark,
    predict_conversions,
    train_conversion_model,
)
from ml.dataset import generate_synthetic_dataset
from ml.forecasting import (
    evaluate_forecast_benchmark,
    load_saved_forecast,
    train_and_forecast_traffic,
)


def test_conversion_leakage_prevention():
    goals = [{"goalType": "event", "targetValue": "purchase-complete", "isActive": True}]
    sess = {
        "sessionId": "s-leak",
        "events": [
            {"createdAt": "2026-10-01T10:00:00Z", "urlPath": "/", "eventType": 1},
            {"createdAt": "2026-10-01T10:00:10Z", "urlPath": "/pricing", "eventType": 1},
            {
                "createdAt": "2026-10-01T10:00:25Z",
                "urlPath": "/checkout",
                "eventType": 2,
                "eventName": "purchase-complete",
            },
            {"createdAt": "2026-10-01T10:00:40Z", "urlPath": "/thank-you", "eventType": 1},
        ],
    }
    prefix, label, _ = _prepare_leakage_free_session(sess, goals)
    assert label == 1
    assert len(prefix["events"]) == 2
    assert all(e.get("eventName") != "purchase-complete" for e in prefix["events"])
    assert all(e.get("urlPath") != "/thank-you" for e in prefix["events"])


def test_conversion_insufficient_data_states(tmp_path: Path):
    data = generate_synthetic_dataset(n_normal=40, n_unusual=5, seed=42)
    no_goal = train_conversion_model("s-none", data, goals=[], artifacts_root=tmp_path)
    assert no_goal["status"] == "insufficient_data"

    impossible_goal = [{"goalType": "event", "targetValue": "nonexistent-evt", "isActive": True}]
    one_class = train_conversion_model(
        "s-one",
        data,
        goals=impossible_goal,
        artifacts_root=tmp_path,
    )
    assert one_class["status"] == "insufficient_data"


def test_conversion_training_and_benchmark(tmp_path: Path):
    data = generate_synthetic_dataset(n_normal=120, n_unusual=10, seed=42)
    goals = [{"name": "Purchase", "goalType": "event", "targetValue": "purchase-complete", "isActive": True}]
    trained = train_conversion_model("s-conv", data, goals=goals, artifacts_root=tmp_path)

    assert trained["status"] == "trained"
    assert trained["model_version"] == "rf-conv-v1"
    assert len(trained["feature_importances"]) == 15
    assert 0.0 <= trained["evaluation_metrics"]["brier_score"] <= 1.0

    pred = predict_conversions("s-conv", data[:10], artifacts_root=tmp_path)
    assert pred["status"] == "ok"
    assert len(pred["predictions"]) == 10
    assert all(0.0 <= p["conversion_probability"] <= 1.0 for p in pred["predictions"])

    bench = evaluate_conversion_benchmark()
    assert bench["is_synthetic"] is True
    assert bench["roc_auc"] > 0.7

    cli_res = handle_command({"modelType": "conversion_prediction", "action": "evaluate"})
    assert cli_res["benchmark_type"] == "synthetic_conversion_prediction"


def test_forecasting_seasonal_fallback_and_evaluation(tmp_path: Path):
    base = datetime(2026, 9, 1, 0, 0, 0, tzinfo=timezone.utc)
    # Short series (<14 daily) triggers damped fallback when min_samples overridden, or insufficient_data at default 14
    short = [{"x": (base + timedelta(days=i)).isoformat().replace("+00:00", "Z"), "y": 20 + i} for i in range(10)]
    insuff = train_and_forecast_traffic("s-short", short, artifacts_root=tmp_path)
    assert insuff["status"] == "insufficient_data"

    # 12-point series with min_samples=10 uses damped trend fallback transparently
    fallback = train_and_forecast_traffic("s-fb", short, min_samples=8, artifacts_root=tmp_path)
    assert fallback["status"] == "trained"
    assert fallback["is_fallback"] is True
    assert fallback["fallback_reason"]

    # 35-day seasonal series with one clear spike deviation
    daily = []
    for d in range(35):
        val = 100.0 + (25.0 if d % 7 in (1, 2, 3) else 0.0)
        if d == 20:
            val = 340.0
        daily.append({"x": (base + timedelta(days=d)).isoformat().replace("+00:00", "Z"), "y": val})

    trained = train_and_forecast_traffic(
        "s-fc",
        daily,
        granularity="day",
        horizon=7,
        artifacts_root=tmp_path,
    )
    assert trained["status"] == "trained"
    assert trained["is_fallback"] is False
    assert len(trained["forecast"]) == 7
    assert len(trained["deviations"]) >= 1

    loaded = load_saved_forecast("s-fc", artifacts_root=tmp_path)
    assert loaded["status"] == "ok"
    assert len(loaded["forecast"]) == 7

    bench = evaluate_forecast_benchmark()
    assert bench["is_synthetic"] is True
    assert bench["mae"] is not None
    assert bench["rmse"] is not None

    cli_res = handle_command({"modelType": "traffic_forecasting", "action": "evaluate"})
    assert cli_res["benchmark_type"] == "synthetic_traffic_forecasting"
