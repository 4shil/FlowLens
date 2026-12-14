"""Leakage-free Random Forest conversion prediction with chronological validation."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
import time
from typing import Any

import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    brier_score_loss,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)

from ml.features import (
    FEATURE_NAMES,
    FEATURE_SCHEMA_VERSION,
    normalize_url_path,
    parse_timestamp_ms,
    validate_feature_schema,
)
from ml.model_store import (
    acquire_training_lock,
    load_model_artifact,
    load_model_metadata,
    save_model_artifact_atomic,
)
from ml.preprocessing import extract_feature_matrix, fit_scaler, transform_with_scaler
from ml.registry import CONVERSION_PREDICTION, get_model_spec

DEFAULT_SEED = 42


def _matches_goal(event: dict[str, Any], goals: list[dict[str, Any]]) -> bool:
    """Checks if a single event satisfies any active conversion goal."""
    url_path = normalize_url_path(event.get("urlPath") or event.get("url_path"))
    event_name = str(event.get("eventName") or event.get("event_name") or "").strip()

    for g in goals:
        if g.get("isActive", True) is False:
            continue
        g_type = str(g.get("goalType") or g.get("goal_type") or "").lower()
        target = str(g.get("targetValue") or g.get("target_value") or "").strip()
        if not target:
            continue
        if g_type == "event" and event_name and event_name == target:
            return True
        if g_type == "url" and url_path == normalize_url_path(target):
            return True
    return False


def _prepare_leakage_free_session(
    session: dict[str, Any],
    goals: list[dict[str, Any]],
) -> tuple[dict[str, Any], int, float]:
    """Labels a session against conversion goals and truncates events strictly BEFORE conversion.

    Returns (prefix_session, label, first_timestamp_ms).
    """
    events = [e for e in (session.get("events") or []) if isinstance(e, dict)]
    parsed: list[tuple[float, dict[str, Any]]] = []
    for e in events:
        ts = parse_timestamp_ms(e.get("createdAt") or e.get("created_at"))
        if ts is not None:
            parsed.append((ts, e))
    parsed.sort(key=lambda item: item[0])

    if not parsed:
        return {"sessionId": session.get("sessionId") or session.get("session_id"), "events": []}, 0, 0.0

    first_ts = parsed[0][0]
    conv_idx: int | None = None
    for idx, (_, evt) in enumerate(parsed):
        if _matches_goal(evt, goals):
            conv_idx = idx
            break

    if conv_idx is None:
        return (
            {
                "sessionId": session.get("sessionId") or session.get("session_id"),
                "events": [e for _, e in parsed],
            },
            0,
            first_ts,
        )

    # Strictly pre-conversion events only (exclude conversion event and anything after it)
    prefix_events = [e for _, e in parsed[:conv_idx]]
    if not prefix_events:
        # Conversion occurred on first recorded event: keep sanitized entry shell with no goal name/path
        prefix_events = [
            {
                "createdAt": parsed[0][1].get("createdAt") or parsed[0][1].get("created_at"),
                "urlPath": "/__entry__",
                "eventType": 1,
            }
        ]

    return (
        {
            "sessionId": session.get("sessionId") or session.get("session_id"),
            "events": prefix_events,
        },
        1,
        first_ts,
    )


def _calibration_bins(y_true: np.ndarray, y_prob: np.ndarray, n_bins: int = 5) -> list[dict[str, Any]]:
    """Computes reliability/calibration bins comparing mean predicted prob vs empirical rate."""
    bins: list[dict[str, Any]] = []
    edges = np.linspace(0.0, 1.0, n_bins + 1)
    for i in range(n_bins):
        lo, hi = float(edges[i]), float(edges[i + 1])
        mask = (y_prob >= lo) & (y_prob <= hi if i == n_bins - 1 else y_prob < hi)
        count = int(np.sum(mask))
        bins.append(
            {
                "bin": f"{int(lo * 100)}-{int(hi * 100)}%",
                "count": count,
                "mean_predicted": round(float(np.mean(y_prob[mask])), 4) if count > 0 else None,
                "empirical_rate": round(float(np.mean(y_true[mask])), 4) if count > 0 else None,
            }
        )
    return bins


def train_conversion_model(
    website_id: str,
    sessions: list[dict[str, Any]],
    goals: list[dict[str, Any]],
    *,
    n_estimators: int = 100,
    max_depth: int = 8,
    random_state: int = DEFAULT_SEED,
    min_samples: int | None = None,
    artifacts_root: Path | str | None = None,
    bump_version: bool = True,
) -> dict[str, Any]:
    """Trains a leakage-free Random Forest conversion model using chronological train/test splits."""
    spec = get_model_spec(CONVERSION_PREDICTION)
    required_min = min_samples if min_samples is not None else spec.min_required_samples

    active_goals = [g for g in (goals or []) if g.get("isActive", True) is not False and g.get("targetValue") or g.get("target_value")]
    if not active_goals:
        return {
            "status": "insufficient_data",
            "model_type": CONVERSION_PREDICTION,
            "website_id": website_id,
            "sample_count": len(sessions or []),
            "min_required_samples": required_min,
            "message": "Configure at least one active conversion goal (event name or target URL) before training.",
        }

    prepared: list[tuple[dict[str, Any], int, float]] = []
    for s in sessions or []:
        if not s.get("events"):
            continue
        pref, label, ts = _prepare_leakage_free_session(s, active_goals)
        if pref["events"]:
            prepared.append((pref, label, ts))

    sample_count = len(prepared)
    if sample_count < required_min:
        return {
            "status": "insufficient_data",
            "model_type": CONVERSION_PREDICTION,
            "website_id": website_id,
            "sample_count": sample_count,
            "min_required_samples": required_min,
            "recommended_min_samples": spec.recommended_min_samples,
            "message": (
                f"At least {required_min} labelled sessions are required for conversion "
                f"prediction (currently {sample_count})."
            ),
        }

    # Chronological sort to strictly prevent future-to-past target leakage
    prepared.sort(key=lambda item: item[2])
    prefix_sessions = [p[0] for p in prepared]
    y_all = np.array([p[1] for p in prepared], dtype=int)

    pos_total = int(np.sum(y_all == 1))
    neg_total = int(np.sum(y_all == 0))
    if pos_total < 5 or neg_total < 5:
        return {
            "status": "insufficient_data",
            "model_type": CONVERSION_PREDICTION,
            "website_id": website_id,
            "sample_count": sample_count,
            "positive_count": pos_total,
            "negative_count": neg_total,
            "min_required_samples": required_min,
            "message": (
                f"Meaningful conversion training requires at least 5 converted and 5 non-converted "
                f"sessions (currently {pos_total} converted, {neg_total} non-converted)."
            ),
        }

    target_split = max(10, min(sample_count - 4, int(round(sample_count * 0.75))))
    split_idx = target_split
    if len(set(y_all[:split_idx])) < 2 or len(set(y_all[split_idx:])) < 2:
        # Search for a strictly chronological cutoff closest to 75% where both partitions have >=2 pos and >=2 neg
        min_k = max(10, int(round(sample_count * 0.45)))
        max_k = sample_count - 4
        candidates = [
            k
            for k in range(min_k, max_k + 1)
            if int(np.sum(y_all[:k] == 1)) >= 2
            and int(np.sum(y_all[:k] == 0)) >= 2
            and int(np.sum(y_all[k:] == 1)) >= 2
            and int(np.sum(y_all[k:] == 0)) >= 2
        ]
        if candidates:
            split_idx = min(candidates, key=lambda k: abs(k - target_split))

    y_train = y_all[:split_idx]
    y_test = y_all[split_idx:]
    if len(set(y_train)) < 2 or len(set(y_test)) < 2:
        return {
            "status": "insufficient_data",
            "model_type": CONVERSION_PREDICTION,
            "website_id": website_id,
            "sample_count": sample_count,
            "positive_count": pos_total,
            "negative_count": neg_total,
            "message": (
                "Chronological train/test split lacks both converted and non-converted sessions "
                "in one partition. Collect more temporally distributed conversions before training."
            ),
        }

    with acquire_training_lock(
        website_id,
        artifacts_root=artifacts_root,
        model_type=CONVERSION_PREDICTION,
    ):
        t0 = time.perf_counter()

        # Compute baselines ONLY on training split to prevent leakage from test sequences
        X_train, train_feats, train_t_base, train_s_base = extract_feature_matrix(
            prefix_sessions[:split_idx]
        )
        X_test, _, _, _ = extract_feature_matrix(
            prefix_sessions[split_idx:],
            transition_baseline=train_t_base,
            sequence_baseline=train_s_base,
        )

        scaler, X_train_s = fit_scaler(X_train)
        X_test_s = transform_with_scaler(scaler, X_test)

        clf = RandomForestClassifier(
            n_estimators=int(n_estimators),
            max_depth=int(max_depth),
            min_samples_leaf=2,
            class_weight="balanced",
            random_state=int(random_state),
            n_jobs=1,
        )
        clf.fit(X_train_s, y_train)

        test_probs = clf.predict_proba(X_test_s)[:, 1]
        test_preds = (test_probs >= 0.5).astype(int)

        precision = round(float(precision_score(y_test, test_preds, zero_division=0)), 4)
        recall = round(float(recall_score(y_test, test_preds, zero_division=0)), 4)
        f1 = round(float(f1_score(y_test, test_preds, zero_division=0)), 4)
        roc_auc = round(float(roc_auc_score(y_test, test_probs)), 4)
        brier = round(float(brier_score_loss(y_test, test_probs)), 4)
        calibration_bins = _calibration_bins(y_test, test_probs)

        importances = [
            {
                "feature": fname,
                "label": fname.replace("_", " "),
                "importance": round(float(imp), 4),
            }
            for fname, imp in zip(FEATURE_NAMES, clf.feature_importances_)
        ]
        importances.sort(key=lambda item: item["importance"], reverse=True)

        # Funnel / behavioral insights comparing pre-conversion prefixes
        conv_feats = [train_feats[i] for i in range(len(train_feats)) if y_train[i] == 1]
        non_feats = [train_feats[i] for i in range(len(train_feats)) if y_train[i] == 0]
        funnel_insights: list[dict[str, Any]] = []
        for top_imp in importances[:4]:
            fname = top_imp["feature"]
            c_mean = float(np.mean([f[fname] for f in conv_feats])) if conv_feats else 0.0
            n_mean = float(np.mean([f[fname] for f in non_feats])) if non_feats else 0.0
            funnel_insights.append(
                {
                    "feature": fname,
                    "importance": top_imp["importance"],
                    "converter_pre_mean": round(c_mean, 3),
                    "non_converter_pre_mean": round(n_mean, 3),
                    "direction": "higher before conversion" if c_mean >= n_mean else "lower before conversion",
                }
            )

        # Fit production classifier on full chronological prefix dataset for scoring live sessions
        X_all, _, full_t_base, full_s_base = extract_feature_matrix(prefix_sessions)
        full_scaler, X_all_s = fit_scaler(X_all)
        prod_clf = RandomForestClassifier(
            n_estimators=int(n_estimators),
            max_depth=int(max_depth),
            min_samples_leaf=2,
            class_weight="balanced",
            random_state=int(random_state),
            n_jobs=1,
        )
        prod_clf.fit(X_all_s, y_all)
        all_probs = prod_clf.predict_proba(X_all_s)[:, 1]

        duration_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        prev_meta = load_model_metadata(
            website_id,
            artifacts_root=artifacts_root,
            model_type=CONVERSION_PREDICTION,
        )
        prev_ver = (
            prev_meta["version_number"]
            if prev_meta and isinstance(prev_meta.get("version_number"), int)
            else 0
        )
        version_number = (prev_ver + 1) if bump_version else max(1, prev_ver)
        model_version = f"rf-conv-v{version_number}"
        trained_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
        is_preliminary = sample_count < spec.recommended_min_samples

        evaluation_metrics = {
            "precision": precision,
            "recall": recall,
            "f1_score": f1,
            "roc_auc": roc_auc,
            "brier_score": brier,
            "train_samples": int(split_idx),
            "test_samples": int(sample_count - split_idx),
            "conversion_rate": round(pos_total / sample_count, 4),
            "calibration_bins": calibration_bins,
        }

        session_predictions = [
            {
                "session_id": prefix_sessions[i].get("sessionId"),
                "conversion_probability": round(float(all_probs[i]), 4),
                "actual_converted": int(y_all[i]),
            }
            for i in range(sample_count)
        ]

        artifact = {
            "model": prod_clf,
            "scaler": full_scaler,
            "model_type": CONVERSION_PREDICTION,
            "model_version": model_version,
            "version_number": version_number,
            "feature_schema_version": FEATURE_SCHEMA_VERSION,
            "feature_names": list(FEATURE_NAMES),
            "goals": active_goals,
            "transition_baseline": full_t_base,
            "sequence_baseline": full_s_base,
            "feature_importances": importances,
            "funnel_insights": funnel_insights,
            "evaluation_metrics": evaluation_metrics,
            "trained_at": trained_at,
            "sample_count": sample_count,
            "training_duration_ms": duration_ms,
        }

        metadata = {
            "status": "trained",
            "model_type": CONVERSION_PREDICTION,
            "website_id": website_id,
            "model_version": model_version,
            "version_number": version_number,
            "feature_schema_version": FEATURE_SCHEMA_VERSION,
            "feature_names": list(FEATURE_NAMES),
            "sample_count": sample_count,
            "positive_count": pos_total,
            "negative_count": neg_total,
            "min_required_samples": required_min,
            "recommended_min_samples": spec.recommended_min_samples,
            "is_preliminary": is_preliminary,
            "preliminary_warning": (
                f"Preliminary conversion model trained on {sample_count} sessions ({pos_total} conversions)."
                if is_preliminary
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
            model_type=CONVERSION_PREDICTION,
            record_history=True,
        )

        return {
            **saved_meta,
            "feature_importances": importances,
            "funnel_insights": funnel_insights,
            "session_predictions": session_predictions,
        }


def predict_conversions(
    website_id: str,
    sessions: list[dict[str, Any]],
    *,
    artifacts_root: Path | str | None = None,
) -> dict[str, Any]:
    """Scores sessions with pre-conversion Random Forest probability estimates."""
    artifact = load_model_artifact(
        website_id,
        artifacts_root=artifacts_root,
        model_type=CONVERSION_PREDICTION,
    )
    if artifact is None:
        return {
            "status": "insufficient_data",
            "model_type": CONVERSION_PREDICTION,
            "website_id": website_id,
            "message": "No trained Random Forest conversion model found for this website.",
            "predictions": [],
        }

    validate_feature_schema(
        artifact.get("feature_schema_version", ""),
        artifact.get("feature_names", []),
    )

    if not sessions:
        return {
            "status": "ok",
            "model_type": CONVERSION_PREDICTION,
            "website_id": website_id,
            "model_version": artifact["model_version"],
            "feature_importances": artifact.get("feature_importances", []),
            "funnel_insights": artifact.get("funnel_insights", []),
            "evaluation_metrics": artifact.get("evaluation_metrics", {}),
            "predictions": [],
        }

    t0 = time.perf_counter()
    goals = artifact.get("goals") or []
    prepared = [_prepare_leakage_free_session(s, goals) for s in sessions]
    prefixes = [p[0] for p in prepared]
    labels = [p[1] for p in prepared]

    X, _, _, _ = extract_feature_matrix(
        prefixes,
        transition_baseline=artifact.get("transition_baseline") or {},
        sequence_baseline=artifact.get("sequence_baseline") or {},
    )
    X_s = transform_with_scaler(artifact["scaler"], X)
    probs = artifact["model"].predict_proba(X_s)[:, 1]

    preds = [
        {
            "session_id": prefixes[i].get("sessionId"),
            "conversion_probability": round(float(probs[i]), 4),
            "actual_converted": int(labels[i]),
        }
        for i in range(len(prefixes))
    ]
    preds.sort(key=lambda r: r["conversion_probability"], reverse=True)

    return {
        "status": "ok",
        "model_type": CONVERSION_PREDICTION,
        "website_id": website_id,
        "model_version": artifact["model_version"],
        "feature_importances": artifact.get("feature_importances", []),
        "funnel_insights": artifact.get("funnel_insights", []),
        "evaluation_metrics": artifact.get("evaluation_metrics", {}),
        "inference_latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
        "predictions": preds,
    }


def evaluate_conversion_benchmark(seed: int = DEFAULT_SEED) -> dict[str, Any]:
    """Evaluates leakage-free Random Forest conversion prediction on synthetic storefront sessions."""
    from ml.dataset import generate_synthetic_dataset
    import tempfile

    sessions = generate_synthetic_dataset(n_normal=120, n_unusual=15, seed=seed)
    goals = [{"name": "Checkout Complete", "goalType": "event", "targetValue": "purchase-complete"}]
    with tempfile.TemporaryDirectory() as tmp:
        res = train_conversion_model(
            "conv-eval",
            sessions,
            goals,
            artifacts_root=Path(tmp),
        )
    return {
        "benchmark_type": "synthetic_conversion_prediction",
        "is_synthetic": True,
        "seed": seed,
        "sample_count": res.get("sample_count", 0),
        **(res.get("evaluation_metrics") or {}),
    }
