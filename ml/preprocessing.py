"""Shared feature extraction, scaling, and sequence preprocessing for FlowLens ML."""

from __future__ import annotations

from typing import Any

import numpy as np
from sklearn.preprocessing import StandardScaler

from ml.features import (
    FEATURE_NAMES,
    FEATURE_SCHEMA_VERSION,
    compute_sequence_baseline,
    compute_transition_baseline,
    extract_session_features,
    features_to_vector,
)


def extract_feature_matrix(
    sessions: list[dict[str, Any]],
    *,
    transition_baseline: dict[str, int] | None = None,
    sequence_baseline: dict[str, Any] | None = None,
) -> tuple[np.ndarray, list[dict[str, float]], dict[str, int], dict[str, Any]]:
    """Extracts the shared 15-feature matrix and baseline transition tables for a batch of sessions."""
    t_base = (
        transition_baseline
        if transition_baseline is not None
        else compute_transition_baseline(sessions)
    )
    s_base = (
        sequence_baseline
        if sequence_baseline is not None
        else compute_sequence_baseline(sessions)
    )

    feature_dicts = [
        extract_session_features(
            s,
            transition_baseline=t_base,
            sequence_baseline=s_base,
        )
        for s in sessions
    ]
    if not feature_dicts:
        return np.empty((0, len(FEATURE_NAMES)), dtype=float), [], t_base, s_base

    X = np.array([features_to_vector(fd) for fd in feature_dicts], dtype=float)
    X = np.nan_to_num(X, nan=0.0, posinf=0.0, neginf=0.0)
    return X, feature_dicts, t_base, s_base


def fit_scaler(X: np.ndarray) -> tuple[StandardScaler, np.ndarray]:
    """Fits a StandardScaler safely even if some columns have zero variance."""
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)
    X_scaled = np.nan_to_num(X_scaled, nan=0.0, posinf=0.0, neginf=0.0)
    return scaler, X_scaled


def transform_with_scaler(scaler: StandardScaler, X: np.ndarray) -> np.ndarray:
    """Transforms a feature matrix using a fitted scaler with NaN/Inf protection."""
    if X.size == 0:
        return X
    X_scaled = scaler.transform(X)
    return np.nan_to_num(X_scaled, nan=0.0, posinf=0.0, neginf=0.0)


def get_feature_schema_info() -> dict[str, Any]:
    """Returns canonical feature schema metadata shared across models."""
    return {
        "feature_schema_version": FEATURE_SCHEMA_VERSION,
        "feature_names": list(FEATURE_NAMES),
        "feature_count": len(FEATURE_NAMES),
    }
