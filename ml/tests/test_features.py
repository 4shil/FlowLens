import pytest
from ml.features import (
    FEATURE_NAMES,
    FEATURE_SCHEMA_VERSION,
    compute_transition_baseline,
    extract_session_features,
    features_to_vector,
    validate_feature_schema,
)


def test_empty_and_invalid_sessions():
    empty_feats = extract_session_features({"sessionId": "s0", "events": []})
    assert len(empty_feats) == len(FEATURE_NAMES)
    assert all(val == 0.0 for val in empty_feats.values())

    invalid_feats = extract_session_features(
        {
            "sessionId": "s-bad",
            "events": [
                {"createdAt": "not-a-date", "urlPath": "/home", "eventType": 1},
                {"createdAt": None, "urlPath": "/pricing", "eventType": 1},
            ],
        }
    )
    assert invalid_feats["total_page_visits"] == 0.0
    assert invalid_feats["observed_duration_sec"] == 0.0


def test_feature_extraction_and_loops():
    session = {
        "sessionId": "s1",
        "events": [
            {"createdAt": "2026-10-01T10:00:00Z", "urlPath": "/", "eventType": 1},
            # Duplicate jitter within 100ms should be ignored
            {"createdAt": "2026-10-01T10:00:00.100Z", "urlPath": "/", "eventType": 1},
            {"createdAt": "2026-10-01T10:00:10Z", "urlPath": "/docs/", "eventType": 1},
            {"createdAt": "2026-10-01T10:00:25Z", "urlPath": "/", "eventType": 1},
            {"createdAt": "2026-10-01T10:00:35Z", "urlPath": "/docs", "eventType": 2, "eventName": "cta-click"},
            {"createdAt": "2026-10-01T10:00:45Z", "urlPath": "/404", "eventType": 1},
        ],
    }

    baseline = compute_transition_baseline([session])
    feats = extract_session_features(session, transition_baseline=baseline)

    assert feats["total_page_visits"] == 3.0  # /, /docs, /
    assert feats["unique_pages_visited"] == 2.0  # /, /docs
    assert feats["total_custom_events"] == 1.0  # cta-click
    assert feats["recorded_error_frequency"] == 1.0  # /404
    assert feats["observed_duration_sec"] == 45.0
    assert feats["navigation_loop_count"] == 1.0  # / -> /docs -> /
    assert feats["page_revisit_ratio"] == pytest.approx(1.0 / 3.0, rel=1e-3)
    assert feats["unique_page_ratio"] == pytest.approx(2.0 / 3.0, rel=1e-3)
    assert feats["avg_transition_sec"] == pytest.approx(11.25, rel=1e-3)
    assert feats["min_transition_sec"] == 10.0
    assert feats["max_transition_sec"] == 15.0
    assert feats["events_per_minute"] > 5.0

    vec = features_to_vector(feats)
    assert len(vec) == len(FEATURE_NAMES)


def test_validate_feature_schema():
    validate_feature_schema(FEATURE_SCHEMA_VERSION, FEATURE_NAMES)
    with pytest.raises(ValueError, match="version mismatch"):
        validate_feature_schema("0.0.1", FEATURE_NAMES)
    with pytest.raises(ValueError, match="column list"):
        validate_feature_schema(FEATURE_SCHEMA_VERSION, ["wrong_col"])
