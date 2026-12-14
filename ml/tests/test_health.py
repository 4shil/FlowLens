from datetime import datetime, timedelta, timezone

from ml.health import HEALTH_STALE_DAYS, build_model_health
from ml.model_store import save_model_artifact_atomic
from ml.registry import ANOMALY_DETECTION, assess_sufficiency


def test_assess_sufficiency_thresholds():
    insufficient = assess_sufficiency(ANOMALY_DETECTION, 10)
    assert insufficient["status"] == "insufficient_data"
    assert insufficient["sufficient"] is False
    assert insufficient["min_required_samples"] == 15

    preliminary = assess_sufficiency(ANOMALY_DETECTION, 30)
    assert preliminary["status"] == "ok"
    assert preliminary["sufficient"] is True
    assert preliminary["is_preliminary"] is True

    full = assess_sufficiency(ANOMALY_DETECTION, 80)
    assert full["sufficient"] is True
    assert full["is_preliminary"] is False


def test_assess_sufficiency_conversion_requires_both_classes():
    result = assess_sufficiency(
        "conversion_prediction", 100, positive_count=0, negative_count=100
    )
    assert result["sufficient"] is False
    assert any("converted" in reason for reason in result["reasons"])


def _save_metadata(tmp_path, website_id, model_type, **overrides):
    metadata = {
        "status": "trained",
        "model_type": model_type,
        "website_id": website_id,
        "model_version": "v1",
        "version_number": 1,
        "sample_count": 80,
        "is_preliminary": False,
        "preliminary_warning": None,
        "trained_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "training_duration_ms": 42.0,
    }
    metadata.update(overrides)
    return save_model_artifact_atomic(
        website_id,
        artifact={"model": "placeholder"},
        metadata=metadata,
        artifacts_root=tmp_path,
        model_type=model_type,
        record_history=True,
    )


def test_health_untrained_models(tmp_path):
    health = build_model_health("site-1", artifacts_root=tmp_path)

    assert len(health["models"]) == 6
    assert all(m["health"] == "untrained" for m in health["models"])
    anomaly = next(m for m in health["models"] if m["model_type"] == ANOMALY_DETECTION)
    assert anomaly["warnings"]


def test_health_preliminary_and_stale(tmp_path):
    now = datetime.now(timezone.utc)

    _save_metadata(
        tmp_path,
        "site-1",
        ANOMALY_DETECTION,
        sample_count=20,
        is_preliminary=True,
        preliminary_warning="Preliminary model trained on 20 sessions.",
    )
    _save_metadata(
        tmp_path,
        "site-1",
        "clustering",
        trained_at=(now - timedelta(days=HEALTH_STALE_DAYS + 5))
        .isoformat()
        .replace("+00:00", "Z"),
    )

    health = build_model_health("site-1", artifacts_root=tmp_path, now=now)
    by_type = {m["model_type"]: m for m in health["models"]}

    assert by_type[ANOMALY_DETECTION]["health"] == "preliminary"
    assert by_type[ANOMALY_DETECTION]["sample_count"] == 20
    assert by_type["clustering"]["health"] == "stale"
    assert by_type["clustering"]["age_days"] > HEALTH_STALE_DAYS
    assert any("retrain" in w for w in by_type["clustering"]["warnings"])
    assert by_type["ux_friction"]["health"] == "untrained"


def test_health_healthy_recent_model(tmp_path):
    _save_metadata(tmp_path, "site-9", ANOMALY_DETECTION)

    health = build_model_health("site-9", artifacts_root=tmp_path)
    anomaly = next(m for m in health["models"] if m["model_type"] == ANOMALY_DETECTION)

    assert anomaly["health"] == "healthy"
    assert anomaly["training_duration_ms"] == 42.0
    assert anomaly["history_count"] == 1
    assert anomaly["warnings"] == []
