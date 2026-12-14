"""Holt-Winters traffic forecasting with seasonal/non-seasonal fallbacks and deviation detection."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path
import time
from typing import Any

import numpy as np

from ml.model_store import (
    acquire_training_lock,
    load_model_artifact,
    load_model_metadata,
    save_model_artifact_atomic,
)
from ml.registry import TRAFFIC_FORECASTING, get_model_spec


def _parse_iso(ts: str) -> datetime:
    raw = ts.strip()
    if raw.endswith("Z"):
        raw = raw[:-1] + "+00:00"
    dt = datetime.fromisoformat(raw)
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _format_iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _fit_and_forecast_series(
    values: np.ndarray,
    horizon: int,
    seasonal_period: int,
) -> tuple[np.ndarray, np.ndarray, str, bool, str | None]:
    """Fits Holt-Winters (seasonal or damped fallback) and returns (fitted, forecast, method, is_fallback, note)."""
    from statsmodels.tsa.holtwinters import ExponentialSmoothing, SimpleExpSmoothing

    n = len(values)
    clean = np.maximum(0.0, values.astype(float))

    # Full seasonal Holt-Winters requires >= 2 full seasonal cycles
    if n >= 2 * seasonal_period and seasonal_period >= 2:
        try:
            model = ExponentialSmoothing(
                clean,
                trend="add",
                seasonal="add",
                seasonal_periods=seasonal_period,
                initialization_method="estimated",
            ).fit(optimized=True)
            fitted = np.maximum(0.0, np.asarray(model.fittedvalues, dtype=float))
            fc = np.maximum(0.0, np.asarray(model.forecast(horizon), dtype=float))
            return (
                fitted,
                fc,
                f"holt_winters_seasonal(period={seasonal_period})",
                False,
                None,
            )
        except Exception:
            pass

    # Damped trend fallback when >= 8 observations exist
    if n >= 8:
        try:
            model = ExponentialSmoothing(
                clean,
                trend="add",
                damped_trend=True,
                seasonal=None,
                initialization_method="estimated",
            ).fit(optimized=True)
            fitted = np.maximum(0.0, np.asarray(model.fittedvalues, dtype=float))
            fc = np.maximum(0.0, np.asarray(model.forecast(horizon), dtype=float))
            return (
                fitted,
                fc,
                "holt_damped_trend_fallback",
                True,
                f"Used damped trend fallback (need >= {2 * seasonal_period} points for seasonal cycle).",
            )
        except Exception:
            pass

    # Simple exponential smoothing fallback for short series
    try:
        model = SimpleExpSmoothing(clean, initialization_method="estimated").fit(optimized=True)
        fitted = np.maximum(0.0, np.asarray(model.fittedvalues, dtype=float))
        fc = np.maximum(0.0, np.asarray(model.forecast(horizon), dtype=float))
        return (
            fitted,
            fc,
            "simple_exponential_smoothing_fallback",
            True,
            f"Used simple smoothing fallback due to limited history ({n} points).",
        )
    except Exception:
        mean_val = float(np.mean(clean)) if n > 0 else 0.0
        return (
            np.full(n, mean_val),
            np.full(horizon, mean_val),
            "moving_average_fallback",
            True,
            "Used mean fallback due to constant/degenerate series.",
        )


def _evaluate_forecast_backtest(
    values: np.ndarray,
    seasonal_period: int,
) -> dict[str, Any]:
    """Evaluates MAE & RMSE against last-value naive and seasonal-naive baselines on a chronological holdout."""
    n = len(values)
    holdout = min(seasonal_period, max(3, n // 5))
    if n - holdout < 6:
        return {
            "holdout_points": 0,
            "mae": None,
            "rmse": None,
            "naive_mae": None,
            "naive_rmse": None,
            "seasonal_naive_mae": None,
        }

    train_vals = values[: n - holdout]
    test_vals = values[n - holdout :]

    _, fc, method, _, _ = _fit_and_forecast_series(train_vals, holdout, seasonal_period)
    errors = test_vals - fc
    mae = float(np.mean(np.abs(errors)))
    rmse = float(np.sqrt(np.mean(errors ** 2)))

    # Persistence naive baseline (repeat last observed training point)
    naive_fc = np.full(holdout, float(train_vals[-1]))
    naive_err = test_vals - naive_fc
    naive_mae = float(np.mean(np.abs(naive_err)))
    naive_rmse = float(np.sqrt(np.mean(naive_err ** 2)))

    s_naive_mae = None
    if len(train_vals) >= seasonal_period:
        s_fc = np.array(
            [train_vals[-seasonal_period + (i % seasonal_period)] for i in range(holdout)],
            dtype=float,
        )
        s_naive_mae = round(float(np.mean(np.abs(test_vals - s_fc))), 3)

    return {
        "holdout_points": int(holdout),
        "backtest_method": method,
        "mae": round(mae, 3),
        "rmse": round(rmse, 3),
        "naive_mae": round(naive_mae, 3),
        "naive_rmse": round(naive_rmse, 3),
        "seasonal_naive_mae": s_naive_mae,
        "beats_naive_mae": bool(mae <= naive_mae),
    }


def train_and_forecast_traffic(
    website_id: str,
    series: list[dict[str, Any]],
    *,
    granularity: str = "auto",
    horizon: int | None = None,
    metric_key: str = "pageviews",
    min_samples: int | None = None,
    artifacts_root: Path | str | None = None,
    bump_version: bool = True,
) -> dict[str, Any]:
    """Fits Holt-Winters forecasting on historical buckets and returns forecasts + deviations."""
    spec = get_model_spec(TRAFFIC_FORECASTING)
    required_min = min_samples if min_samples is not None else spec.min_required_samples

    # Normalize & sort chronologically
    rows: list[tuple[datetime, str, float]] = []
    for item in series or []:
        ts_raw = item.get("x") or item.get("timestamp") or item.get("date")
        if not isinstance(ts_raw, str) or not ts_raw.strip():
            continue
        try:
            dt = _parse_iso(ts_raw)
        except ValueError:
            continue
        val = float(item.get(metric_key) if item.get(metric_key) is not None else (item.get("y") or 0.0))
        rows.append((dt, _format_iso(dt), max(0.0, val)))

    rows.sort(key=lambda r: r[0])
    sample_count = len(rows)

    if sample_count < required_min:
        return {
            "status": "insufficient_data",
            "model_type": TRAFFIC_FORECASTING,
            "website_id": website_id,
            "sample_count": sample_count,
            "min_required_samples": required_min,
            "recommended_min_samples": spec.recommended_min_samples,
            "message": (
                f"At least {required_min} historical time buckets are required for traffic "
                f"forecasting (currently {sample_count})."
            ),
        }

    # Infer hourly vs daily granularity
    if granularity in ("hour", "day"):
        resolved_granularity = granularity
    else:
        diffs_hours = [
            (rows[i + 1][0] - rows[i][0]).total_seconds() / 3600.0
            for i in range(sample_count - 1)
        ]
        median_step_h = float(np.median(diffs_hours)) if diffs_hours else 24.0
        resolved_granularity = "hour" if median_step_h <= 3.0 else "day"

    seasonal_period = 24 if resolved_granularity == "hour" else 7
    resolved_horizon = horizon if horizon is not None else (24 if resolved_granularity == "hour" else 14)
    step_delta = timedelta(hours=1) if resolved_granularity == "hour" else timedelta(days=1)

    with acquire_training_lock(
        website_id,
        artifacts_root=artifacts_root,
        model_type=TRAFFIC_FORECASTING,
    ):
        t0 = time.perf_counter()
        values = np.array([r[2] for r in rows], dtype=float)

        fitted, forecast_vals, method, is_fallback, fallback_reason = _fit_and_forecast_series(
            values,
            resolved_horizon,
            seasonal_period,
        )
        residuals = values - fitted
        resid_std = max(1.0, float(np.std(residuals)))

        backtest = _evaluate_forecast_backtest(values, seasonal_period)

        historical_out: list[dict[str, Any]] = []
        deviations: list[dict[str, Any]] = []
        for idx, (dt, ts_str, actual) in enumerate(rows):
            fitted_val = float(fitted[idx])
            exp = round(fitted_val, 2)
            z = float((actual - fitted_val) / resid_std) if resid_std > 0 else 0.0
            is_dev = bool(abs(z) >= 2.2 and abs(actual - fitted_val) >= 3.0)
            historical_out.append(
                {
                    "timestamp": ts_str,
                    "actual": round(float(actual), 2),
                    "fitted": exp,
                    "is_deviation": is_dev,
                    "z_score": round(z, 2),
                }
            )
            if is_dev:
                deviations.append(
                    {
                        "timestamp": ts_str,
                        "actual": round(float(actual), 2),
                        "expected": exp,
                        "z_score": round(z, 2),
                        "direction": "spike" if z > 0 else "drop",
                    }
                )

        last_dt = rows[-1][0]
        forecast_out: list[dict[str, Any]] = []
        for step_idx in range(1, resolved_horizon + 1):
            f_dt = last_dt + step_delta * step_idx
            yhat = float(forecast_vals[step_idx - 1])
            half_80 = 1.28 * resid_std * float(np.sqrt(1.0 + 0.08 * step_idx))
            half_95 = 1.96 * resid_std * float(np.sqrt(1.0 + 0.08 * step_idx))
            forecast_out.append(
                {
                    "timestamp": _format_iso(f_dt),
                    "predicted": round(yhat, 2),
                    "lower_80": round(max(0.0, yhat - half_80), 2),
                    "upper_80": round(yhat + half_80, 2),
                    "lower_95": round(max(0.0, yhat - half_95), 2),
                    "upper_95": round(yhat + half_95, 2),
                }
            )

        duration_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        prev_meta = load_model_metadata(
            website_id,
            artifacts_root=artifacts_root,
            model_type=TRAFFIC_FORECASTING,
        )
        prev_ver = (
            prev_meta["version_number"]
            if prev_meta and isinstance(prev_meta.get("version_number"), int)
            else 0
        )
        version_number = (prev_ver + 1) if bump_version else max(1, prev_ver)
        model_version = f"hw-forecast-v{version_number}"
        trained_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
        is_fallback = bool(is_fallback)
        is_preliminary = bool(sample_count < spec.recommended_min_samples or is_fallback)

        evaluation_metrics = {
            **backtest,
            "granularity": resolved_granularity,
            "seasonal_period": seasonal_period,
            "method": method,
            "is_fallback": is_fallback,
            "residual_std": round(resid_std, 3),
            "deviation_count": len(deviations),
        }

        artifact = {
            "model_type": TRAFFIC_FORECASTING,
            "model_version": model_version,
            "version_number": version_number,
            "granularity": resolved_granularity,
            "horizon": resolved_horizon,
            "method": method,
            "is_fallback": is_fallback,
            "fallback_reason": fallback_reason,
            "historical": historical_out,
            "forecast": forecast_out,
            "deviations": deviations,
            "evaluation_metrics": evaluation_metrics,
            "trained_at": trained_at,
            "sample_count": sample_count,
            "training_duration_ms": duration_ms,
        }

        metadata = {
            "status": "trained",
            "model_type": TRAFFIC_FORECASTING,
            "website_id": website_id,
            "model_version": model_version,
            "version_number": version_number,
            "sample_count": sample_count,
            "min_required_samples": required_min,
            "recommended_min_samples": spec.recommended_min_samples,
            "is_preliminary": is_preliminary,
            "preliminary_warning": fallback_reason
            or (
                f"Forecast trained on {sample_count} buckets; collect >= {spec.recommended_min_samples} for seasonal confidence."
                if sample_count < spec.recommended_min_samples
                else None
            ),
            "training_duration_ms": duration_ms,
            "trained_at": trained_at,
            "evaluation_metrics": evaluation_metrics,
        }

        saved_meta = save_model_artifact_atomic(
            website_id,
            artifact=artifact,
            metadata=metadata,
            artifacts_root=artifacts_root,
            model_type=TRAFFIC_FORECASTING,
            record_history=True,
        )

        return {
            **saved_meta,
            "granularity": resolved_granularity,
            "method": method,
            "is_fallback": is_fallback,
            "fallback_reason": fallback_reason,
            "historical": historical_out,
            "forecast": forecast_out,
            "deviations": deviations,
        }


def load_saved_forecast(
    website_id: str,
    *,
    artifacts_root: Path | str | None = None,
) -> dict[str, Any]:
    """Returns the latest persisted forecast payload for a website."""
    artifact = load_model_artifact(
        website_id,
        artifacts_root=artifacts_root,
        model_type=TRAFFIC_FORECASTING,
    )
    if artifact is None:
        return {
            "status": "insufficient_data",
            "model_type": TRAFFIC_FORECASTING,
            "website_id": website_id,
            "message": "No trained Holt-Winters forecast found for this website.",
            "forecast": [],
            "historical": [],
            "deviations": [],
        }

    return {
        "status": "ok",
        "model_type": TRAFFIC_FORECASTING,
        "website_id": website_id,
        "model_version": artifact["model_version"],
        "granularity": artifact.get("granularity"),
        "method": artifact.get("method"),
        "is_fallback": artifact.get("is_fallback", False),
        "fallback_reason": artifact.get("fallback_reason"),
        "historical": artifact.get("historical", []),
        "forecast": artifact.get("forecast", []),
        "deviations": artifact.get("deviations", []),
        "evaluation_metrics": artifact.get("evaluation_metrics", {}),
    }


def evaluate_forecast_benchmark(seed: int = 42) -> dict[str, Any]:
    """Evaluates Holt-Winters seasonal forecasting vs naive baselines on synthetic daily traffic."""
    rng = np.random.default_rng(seed)
    base = datetime(2026, 9, 1, 0, 0, 0, tzinfo=timezone.utc)
    series: list[dict[str, Any]] = []
    for day in range(42):
        # Weekly seasonality + mild upward trend + Gaussian noise
        seasonal = 35.0 * np.sin(2.0 * np.pi * (day % 7) / 7.0)
        val = max(5.0, 120.0 + day * 1.4 + seasonal + float(rng.normal(0.0, 6.0)))
        series.append(
            {
                "x": _format_iso(base + timedelta(days=day)),
                "y": round(val, 2),
            }
        )

    import tempfile

    with tempfile.TemporaryDirectory() as tmp:
        res = train_and_forecast_traffic(
            "forecast-eval",
            series,
            granularity="day",
            horizon=7,
            artifacts_root=Path(tmp),
        )
    return {
        "benchmark_type": "synthetic_traffic_forecasting",
        "is_synthetic": True,
        "seed": seed,
        "sample_count": len(series),
        **(res.get("evaluation_metrics") or {}),
    }
