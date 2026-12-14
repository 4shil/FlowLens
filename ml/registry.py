"""Canonical registry of FlowLens 2.0 behavioral intelligence models."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any

ANOMALY_DETECTION = "anomaly_detection"
CLUSTERING = "clustering"
NAVIGATION_PREDICTION = "navigation_prediction"
UX_FRICTION = "ux_friction"
CONVERSION_PREDICTION = "conversion_prediction"
TRAFFIC_FORECASTING = "traffic_forecasting"

ALL_MODEL_TYPES: tuple[str, ...] = (
    ANOMALY_DETECTION,
    CLUSTERING,
    NAVIGATION_PREDICTION,
    UX_FRICTION,
    CONVERSION_PREDICTION,
    TRAFFIC_FORECASTING,
)


@dataclass(frozen=True)
class ModelSpec:
    model_type: str
    display_name: str
    algorithm: str
    description: str
    min_required_samples: int
    recommended_min_samples: int
    default_config: dict[str, Any]
    limitations: str


MODEL_REGISTRY: dict[str, ModelSpec] = {
    ANOMALY_DETECTION: ModelSpec(
        model_type=ANOMALY_DETECTION,
        display_name="Session Anomaly Detection",
        algorithm="Isolation Forest (CPU-only)",
        description=(
            "Detects unusual session navigation patterns, loops, rapid automated bursts, "
            "repeated actions, and rare transition sequences using 15 standardized behavioral features."
        ),
        min_required_samples=15,
        recommended_min_samples=50,
        default_config={"contamination": 0.08, "n_estimators": 100, "random_state": 42},
        limitations=(
            "Flags statistical outliers relative to historical website traffic; unusual scores "
            "indicate behavioral divergence rather than confirmed malicious intent."
        ),
    ),
    CLUSTERING: ModelSpec(
        model_type=CLUSTERING,
        display_name="Behavioural Segmentation",
        algorithm="K-Means + PCA (2D)",
        description=(
            "Discovers visitor behavioral cohorts from standardized session features, selecting "
            "cluster count automatically by silhouette score and projecting to 2D with PCA."
        ),
        min_required_samples=20,
        recommended_min_samples=60,
        default_config={"min_k": 2, "max_k": 6, "random_state": 42},
        limitations=(
            "Cluster profiles summarize dominant feature centroids; sessions near cluster "
            "boundaries may exhibit mixed behaviors."
        ),
    ),
    NAVIGATION_PREDICTION: ModelSpec(
        model_type=NAVIGATION_PREDICTION,
        display_name="Navigation Prediction",
        algorithm="Markov Chain (Laplace-smoothed)",
        description=(
            "Learns directed transition probabilities from chronological session sequences to "
            "predict likely next pages/actions and highlight unexpected navigation deviations."
        ),
        min_required_samples=15,
        recommended_min_samples=50,
        default_config={"smoothing_alpha": 0.5, "top_k": 3},
        limitations=(
            "First-order Markov assumptions condition next-step probabilities primarily on the "
            "current node and recent transition context."
        ),
    ),
    UX_FRICTION: ModelSpec(
        model_type=UX_FRICTION,
        display_name="UX Friction Detection",
        algorithm="Adaptive Statistical Scoring",
        description=(
            "Scores page-level and session-level usability friction from navigation loops, "
            "repeated actions, recorded errors, rapid bursts, and transition duration anomalies."
        ),
        min_required_samples=10,
        recommended_min_samples=40,
        default_config={"loop_weight": 0.28, "repeat_weight": 0.22, "error_weight": 0.28},
        limitations=(
            "Identifies observed behavioral friction indicators rather than confirmed user "
            "frustration or subjective satisfaction."
        ),
    ),
    CONVERSION_PREDICTION: ModelSpec(
        model_type=CONVERSION_PREDICTION,
        display_name="Conversion Prediction",
        algorithm="Random Forest Classifier (Leakage-Free)",
        description=(
            "Predicts conversion probability using only pre-conversion behavioral prefix features "
            "and chronological train-test validation against configured conversion goals."
        ),
        min_required_samples=30,
        recommended_min_samples=80,
        default_config={"n_estimators": 100, "max_depth": 8, "random_state": 42},
        limitations=(
            "Requires both converted and non-converted historical sessions for meaningful "
            "discrimination and probability calibration."
        ),
    ),
    TRAFFIC_FORECASTING: ModelSpec(
        model_type=TRAFFIC_FORECASTING,
        display_name="Traffic Forecasting",
        algorithm="Holt-Winters Exponential Smoothing",
        description=(
            "Forecasts hourly or daily website traffic with confidence intervals and unexpected "
            "deviation detection, falling back to simpler smoothing when seasonal data is short."
        ),
        min_required_samples=14,
        recommended_min_samples=48,
        default_config={"granularity": "auto", "horizon": 14},
        limitations=(
            "Seasonal Holt-Winters requires at least two full seasonal cycles; shorter histories "
            "use damped or simple exponential smoothing fallbacks."
        ),
    ),
}


def get_model_spec(model_type: str) -> ModelSpec:
    """Returns the canonical ModelSpec for a model type or raises ValueError."""
    if model_type not in MODEL_REGISTRY:
        raise ValueError(f"Unknown model_type: {model_type}")
    return MODEL_REGISTRY[model_type]


def assess_sufficiency(
    model_type: str,
    sample_count: int,
    *,
    positive_count: int | None = None,
    negative_count: int | None = None,
    seasonal_periods: int | None = None,
) -> dict[str, Any]:
    """Single source of truth for whether a website has enough data to train a model.

    Returns a JSON-serializable assessment shared by every training pipeline:
    ``status`` is ``insufficient_data`` when training must not proceed and
    ``ok`` otherwise; ``is_preliminary`` marks models trained on less than the
    recommended sample count. Classifier models additionally require both
    classes; forecasters report (but do not fail on) short seasonal history,
    where simpler fallbacks apply.
    """
    spec = get_model_spec(model_type)
    reasons: list[str] = []

    if sample_count < spec.min_required_samples:
        reasons.append(
            f"At least {spec.min_required_samples} sessions are required for "
            f"{spec.display_name} (currently {sample_count})."
        )

    if model_type == CONVERSION_PREDICTION:
        if positive_count is not None and positive_count <= 0:
            reasons.append("Conversion training requires at least one converted session.")
        if negative_count is not None and negative_count <= 0:
            reasons.append("Conversion training requires at least one non-converted session.")

    is_preliminary = sample_count < spec.recommended_min_samples
    if seasonal_periods is not None and seasonal_periods < 2 and not reasons:
        is_preliminary = True

    sufficient = not reasons

    return {
        "status": "ok" if sufficient else "insufficient_data",
        "sufficient": sufficient,
        "is_preliminary": is_preliminary and sufficient,
        "model_type": model_type,
        "sample_count": sample_count,
        "min_required_samples": spec.min_required_samples,
        "recommended_min_samples": spec.recommended_min_samples,
        "positive_count": positive_count,
        "negative_count": negative_count,
        "seasonal_periods": seasonal_periods,
        "reasons": reasons,
        "message": " ".join(reasons) if reasons else None,
    }


def list_model_specs() -> list[dict[str, Any]]:
    """Returns serializable descriptions of all registered intelligence models."""
    return [asdict(MODEL_REGISTRY[k]) for k in ALL_MODEL_TYPES]
