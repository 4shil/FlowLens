"""Adaptive statistical UX friction detection for FlowLens (session- and page-level)."""

from __future__ import annotations

from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
import time
from typing import Any

import numpy as np
from sklearn.metrics import f1_score, precision_score, recall_score, roc_auc_score

from ml.features import _prepare_chronological_events, extract_session_diagnostics
from ml.insights import compute_baseline_stats
from ml.model_store import (
    acquire_training_lock,
    load_model_artifact,
    load_model_metadata,
    save_model_artifact_atomic,
)
from ml.preprocessing import extract_feature_matrix
from ml.registry import UX_FRICTION, get_model_spec

METHODOLOGY_DISCLAIMER = (
    "Scores measure observed behavioral friction indicators (navigation loops, repeated actions, "
    "recorded errors, pacing bursts, and prolonged transition delays) relative to website baseline "
    "percentiles. They indicate potential usability friction rather than confirmed user frustration."
)


def _robust_z(value: float, stats: dict[str, float], floor_scale: float = 1.0) -> float:
    """Computes positive excess over baseline median/p75 scaled cleanly for adaptive scoring."""
    median = float(stats.get("median", 0.0))
    p90 = float(stats.get("p90", median))
    std = float(stats.get("std", 0.0))
    scale = max(floor_scale, std, p90 - median)
    if value <= median:
        return 0.0
    return max(0.0, (value - median) / scale)


def _score_single_session(
    session: dict[str, Any],
    features: dict[str, float],
    baseline_stats: dict[str, dict[str, float]],
    transition_baseline: dict[str, int],
    sequence_baseline: dict[str, Any],
    *,
    weights: dict[str, float],
) -> dict[str, Any]:
    """Computes adaptive 0-100 friction score and evidence for a single session."""
    diag = extract_session_diagnostics(
        session,
        transition_baseline=transition_baseline,
        sequence_baseline=sequence_baseline,
    )
    cleaned = _prepare_chronological_events(session.get("events") or [])

    loops = float(features.get("navigation_loop_count", 0.0))
    repeats = float(features.get("repeated_action_frequency", 0.0))
    errors = float(features.get("recorded_error_frequency", 0.0))
    extra_errors = float(session.get("recordedErrorCount") or 0.0)
    total_errors = max(errors, extra_errors)
    epm = float(features.get("events_per_minute", 0.0))
    max_t = float(features.get("max_transition_sec", 0.0))
    revisit = float(features.get("page_revisit_ratio", 0.0))

    loop_comp = min(1.0, (_robust_z(loops, baseline_stats.get("navigation_loop_count", {}), 1.0) + (0.35 if loops >= 2 else 0.0)) / 2.2)
    repeat_comp = min(1.0, (_robust_z(repeats, baseline_stats.get("repeated_action_frequency", {}), 1.0) + (0.35 if repeats >= 2 else 0.0)) / 2.2)
    error_comp = min(1.0, total_errors / 2.5)
    freq_comp = min(1.0, _robust_z(epm, baseline_stats.get("events_per_minute", {}), 4.0) / 2.5)
    dur_comp = min(1.0, _robust_z(max_t, baseline_stats.get("max_transition_sec", {}), 30.0) / 3.0)
    revisit_comp = min(1.0, _robust_z(revisit, baseline_stats.get("page_revisit_ratio", {}), 0.25) / 2.0)

    raw_weighted = (
        weights["loop"] * loop_comp
        + weights["repeat"] * repeat_comp
        + weights["error"] * error_comp
        + weights["frequency"] * freq_comp
        + weights["duration"] * dur_comp
        + weights["revisit"] * revisit_comp
    )
    score = round(min(100.0, max(0.0, raw_weighted * 100.0)), 1)
    tier = "high" if score >= 60.0 else "moderate" if score >= 30.0 else "low"

    indicators: list[dict[str, Any]] = []
    if loops >= 1.0:
        indicators.append(
            {
                "kind": "observed_indicator",
                "signal": "navigation_loop",
                "label": f"{int(loops)} navigation loop(s)",
                "detail": f"Cycled across {', '.join(diag['loop_nodes'][:3]) or 'revisited pages'}.",
            }
        )
    if repeats >= 2.0:
        indicators.append(
            {
                "kind": "observed_indicator",
                "signal": "repeated_action",
                "label": f"{int(repeats)} repeated action(s)",
                "detail": "Consecutive identical page or event triggers without forward progress.",
            }
        )
    if total_errors >= 1.0:
        indicators.append(
            {
                "kind": "observed_indicator",
                "signal": "recorded_error",
                "label": f"{int(total_errors)} recorded error(s)",
                "detail": "Error events or 404/500 routes occurred during the session.",
            }
        )
    if freq_comp >= 0.45:
        indicators.append(
            {
                "kind": "observed_indicator",
                "signal": "interaction_burst",
                "label": f"High interaction cadence ({epm:.1f} ev/min)",
                "detail": "Elevated action frequency relative to website baseline p90/p95.",
            }
        )
    if dur_comp >= 0.45:
        indicators.append(
            {
                "kind": "observed_indicator",
                "signal": "transition_stall",
                "label": f"Long transition gap ({max_t:.0f}s)",
                "detail": "Extended inter-step pause may indicate hesitation or tab idling.",
            }
        )

    pages_touched = sorted({item["url_path"] for item in cleaned})
    return {
        "session_id": session.get("sessionId") or session.get("session_id"),
        "friction_score": score,
        "severity": tier,
        "indicator_type": "observed_behavioral_indicators",
        "indicators": indicators,
        "pages": pages_touched,
        "components": {
            "loop": round(loop_comp, 3),
            "repeat": round(repeat_comp, 3),
            "error": round(error_comp, 3),
            "frequency": round(freq_comp, 3),
            "duration": round(dur_comp, 3),
        },
        "loop_nodes": diag["loop_nodes"],
        "repeated_actions": diag["repeated_actions"],
        "rapid_transitions": diag["rapid_transitions"],
        "error_nodes": diag["error_nodes"],
    }


def _aggregate_page_and_path_friction(
    sessions: list[dict[str, Any]],
    session_scores: list[dict[str, Any]],
    error_counts_by_page: dict[str, int] | None = None,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Aggregates page-level friction heatmap metrics and high-friction navigation paths."""
    page_visits: Counter[str] = Counter()
    page_sessions: dict[str, set[str]] = defaultdict(set)
    page_loop_hits: Counter[str] = Counter()
    page_repeat_hits: Counter[str] = Counter()
    page_error_hits: Counter[str] = Counter(error_counts_by_page or {})
    page_rapid_hits: Counter[str] = Counter()
    page_durations: dict[str, list[float]] = defaultdict(list)
    page_session_scores: dict[str, list[float]] = defaultdict(list)
    path_stats: dict[str, dict[str, Any]] = {}

    score_by_sid = {s["session_id"]: s for s in session_scores if s.get("session_id")}

    for sess in sessions:
        sid = sess.get("sessionId") or sess.get("session_id") or ""
        s_res = score_by_sid.get(sid)
        cleaned = _prepare_chronological_events(sess.get("events") or [])
        if not cleaned:
            continue

        seen_pages: set[str] = set()
        for idx, item in enumerate(cleaned):
            p = item["url_path"]
            page_visits[p] += 1
            page_sessions[p].add(sid)
            if p not in seen_pages and s_res:
                page_session_scores[p].append(s_res["friction_score"])
                seen_pages.add(p)
            if item["is_error"]:
                page_error_hits[p] += 1

            if idx < len(cleaned) - 1:
                nxt = cleaned[idx + 1]
                dt = max(0.0, (nxt["ts"] - item["ts"]) / 1000.0)
                page_durations[p].append(dt)
                if item["url_path"] == nxt["url_path"]:
                    page_repeat_hits[p] += 1
                if dt <= 1.5:
                    page_rapid_hits[p] += 1

                edge_key = f"{item['url_path']}=>{nxt['url_path']}"
                entry = path_stats.get(edge_key)
                if not entry:
                    entry = {
                        "from_page": item["url_path"],
                        "to_page": nxt["url_path"],
                        "transitions": 0,
                        "sessions": set(),
                        "repeat_count": 0,
                        "rapid_count": 0,
                        "durations": [],
                        "session_scores": [],
                    }
                    path_stats[edge_key] = entry
                entry["transitions"] += 1
                entry["sessions"].add(sid)
                if item["url_path"] == nxt["url_path"]:
                    entry["repeat_count"] += 1
                if dt <= 1.5:
                    entry["rapid_count"] += 1
                entry["durations"].append(dt)
                if s_res:
                    entry["session_scores"].append(s_res["friction_score"])

        if s_res:
            for ln in s_res.get("loop_nodes") or []:
                clean_p = ln.replace("page:", "").replace("event:", "").replace("error:", "")
                if clean_p.startswith("/"):
                    page_loop_hits[clean_p] += 1

    pages_out: list[dict[str, Any]] = []
    for p, visits in page_visits.items():
        loops = page_loop_hits[p]
        repeats = page_repeat_hits[p]
        errors = page_error_hits[p]
        rapids = page_rapid_hits[p]
        mean_sess = float(np.mean(page_session_scores[p])) if page_session_scores[p] else 0.0
        avg_dur = float(np.mean(page_durations[p])) if page_durations[p] else 0.0

        incident_rate = (loops * 1.4 + repeats * 1.1 + errors * 2.0 + rapids * 0.6) / max(1, visits)
        page_score = round(min(100.0, 0.45 * mean_sess + 55.0 * min(1.0, incident_rate)), 1)

        suggestions: list[str] = []
        if errors > 0:
            suggestions.append(
                f"Investigate {errors} recorded error(s) linked to {p} and verify form/API error states."
            )
        if loops > 0:
            suggestions.append(
                f"Visitors looped back to {p} {loops} time(s); clarify navigation hierarchy or next-step CTAs."
            )
        if repeats >= 2:
            suggestions.append(
                f"Repeated consecutive actions ({repeats}) observed on {p}; check loading feedback and button debouncing."
            )
        if rapids >= 3:
            suggestions.append(
                f"Rapid transition bursts ({rapids}) detected from {p}; inspect for rage-click or automated traffic."
            )
        if not suggestions:
            suggestions.append(f"Observed metrics on {p} are within typical baseline friction thresholds.")

        pages_out.append(
            {
                "page": p,
                "friction_score": page_score,
                "severity": "high" if page_score >= 60 else "moderate" if page_score >= 30 else "low",
                "visits": int(visits),
                "unique_sessions": len(page_sessions[p]),
                "loop_hits": int(loops),
                "repeat_hits": int(repeats),
                "error_hits": int(errors),
                "rapid_hits": int(rapids),
                "avg_dwell_sec": round(avg_dur, 1),
                "observations": [
                    f"{visits} visits across {len(page_sessions[p])} sessions",
                    f"Loops: {loops}, Repeats: {repeats}, Errors: {errors}, Rapid steps: {rapids}",
                ],
                "suggestions": suggestions,
            }
        )

    pages_out.sort(key=lambda r: (r["friction_score"], r["visits"]), reverse=True)

    paths_out: list[dict[str, Any]] = []
    for entry in path_stats.values():
        mean_score = float(np.mean(entry["session_scores"])) if entry["session_scores"] else 0.0
        avg_dt = float(np.mean(entry["durations"])) if entry["durations"] else 0.0
        if entry["transitions"] >= 2 or entry["repeat_count"] > 0 or mean_score >= 35:
            paths_out.append(
                {
                    "from_page": entry["from_page"],
                    "to_page": entry["to_page"],
                    "transitions": entry["transitions"],
                    "unique_sessions": len(entry["sessions"]),
                    "repeat_count": entry["repeat_count"],
                    "rapid_count": entry["rapid_count"],
                    "avg_duration_sec": round(avg_dt, 1),
                    "mean_session_friction": round(mean_score, 1),
                }
            )
    paths_out.sort(key=lambda r: (r["mean_session_friction"], r["transitions"]), reverse=True)
    return pages_out, paths_out[:25]


def train_and_analyze_friction(
    website_id: str,
    sessions: list[dict[str, Any]],
    *,
    error_counts_by_page: dict[str, int] | None = None,
    min_samples: int | None = None,
    artifacts_root: Path | str | None = None,
    bump_version: bool = True,
) -> dict[str, Any]:
    """Calibrates adaptive baseline thresholds and computes session- and page-level friction scores."""
    spec = get_model_spec(UX_FRICTION)
    required_min = min_samples if min_samples is not None else spec.min_required_samples
    valid_sessions = [s for s in (sessions or []) if s.get("events")]
    sample_count = len(valid_sessions)

    if sample_count < required_min:
        return {
            "status": "insufficient_data",
            "model_type": UX_FRICTION,
            "website_id": website_id,
            "sample_count": sample_count,
            "min_required_samples": required_min,
            "recommended_min_samples": spec.recommended_min_samples,
            "message": (
                f"At least {required_min} non-empty sessions are required to calibrate adaptive UX "
                f"friction thresholds (currently {sample_count})."
            ),
        }

    with acquire_training_lock(
        website_id,
        artifacts_root=artifacts_root,
        model_type=UX_FRICTION,
    ):
        t0 = time.perf_counter()
        _, feature_dicts, transition_baseline, sequence_baseline = extract_feature_matrix(
            valid_sessions
        )
        baseline_stats = compute_baseline_stats(feature_dicts)

        weights = {
            "loop": 0.28,
            "repeat": 0.22,
            "error": 0.28,
            "frequency": 0.12,
            "duration": 0.05,
            "revisit": 0.05,
        }

        session_scores = [
            _score_single_session(
                valid_sessions[i],
                feature_dicts[i],
                baseline_stats,
                transition_baseline,
                sequence_baseline,
                weights=weights,
            )
            for i in range(sample_count)
        ]

        pages, problematic_paths = _aggregate_page_and_path_friction(
            valid_sessions,
            session_scores,
            error_counts_by_page=error_counts_by_page,
        )

        scores_arr = np.array([s["friction_score"] for s in session_scores], dtype=float)
        high_count = sum(1 for s in session_scores if s["severity"] == "high")
        mod_count = sum(1 for s in session_scores if s["severity"] == "moderate")
        mean_score = round(float(np.mean(scores_arr)), 1)
        p90_score = round(float(np.percentile(scores_arr, 90)), 1)

        duration_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        prev_meta = load_model_metadata(
            website_id,
            artifacts_root=artifacts_root,
            model_type=UX_FRICTION,
        )
        prev_ver = (
            prev_meta["version_number"]
            if prev_meta and isinstance(prev_meta.get("version_number"), int)
            else 0
        )
        version_number = (prev_ver + 1) if bump_version else max(1, prev_ver)
        model_version = f"friction-v{version_number}"
        trained_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
        is_preliminary = sample_count < spec.recommended_min_samples

        evaluation_metrics = {
            "mean_friction_score": mean_score,
            "p90_friction_score": p90_score,
            "high_friction_sessions": high_count,
            "moderate_friction_sessions": mod_count,
            "pages_analyzed": len(pages),
        }

        artifact = {
            "model_type": UX_FRICTION,
            "model_version": model_version,
            "version_number": version_number,
            "baseline_stats": baseline_stats,
            "transition_baseline": transition_baseline,
            "sequence_baseline": sequence_baseline,
            "weights": weights,
            "pages": pages,
            "problematic_paths": problematic_paths,
            "evaluation_metrics": evaluation_metrics,
            "methodology_note": METHODOLOGY_DISCLAIMER,
            "trained_at": trained_at,
            "sample_count": sample_count,
            "training_duration_ms": duration_ms,
        }

        metadata = {
            "status": "trained",
            "model_type": UX_FRICTION,
            "website_id": website_id,
            "model_version": model_version,
            "version_number": version_number,
            "sample_count": sample_count,
            "min_required_samples": required_min,
            "recommended_min_samples": spec.recommended_min_samples,
            "is_preliminary": is_preliminary,
            "preliminary_warning": (
                f"Preliminary friction baseline calibrated on {sample_count} sessions."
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
            model_type=UX_FRICTION,
            record_history=True,
        )

        session_scores.sort(key=lambda s: s["friction_score"], reverse=True)
        return {
            **saved_meta,
            "methodology_note": METHODOLOGY_DISCLAIMER,
            "summary": {
                **evaluation_metrics,
                "total_sessions": sample_count,
            },
            "pages": pages,
            "problematic_paths": problematic_paths,
            "session_scores": session_scores,
        }


def score_friction_sessions(
    website_id: str,
    sessions: list[dict[str, Any]],
    *,
    error_counts_by_page: dict[str, int] | None = None,
    artifacts_root: Path | str | None = None,
) -> dict[str, Any]:
    """Scores sessions and pages using the saved adaptive UX friction baseline."""
    artifact = load_model_artifact(
        website_id,
        artifacts_root=artifacts_root,
        model_type=UX_FRICTION,
    )
    if artifact is None:
        return {
            "status": "insufficient_data",
            "model_type": UX_FRICTION,
            "website_id": website_id,
            "message": "No calibrated UX friction model found for this website.",
            "session_scores": [],
        }

    t0 = time.perf_counter()
    t_base = artifact.get("transition_baseline") or {}
    s_base = artifact.get("sequence_baseline") or {}
    b_stats = artifact.get("baseline_stats") or {}
    weights = artifact.get("weights") or {
        "loop": 0.28,
        "repeat": 0.22,
        "error": 0.28,
        "frequency": 0.12,
        "duration": 0.05,
        "revisit": 0.05,
    }

    _, feature_dicts, _, _ = extract_feature_matrix(
        sessions,
        transition_baseline=t_base,
        sequence_baseline=s_base,
    )
    session_scores = [
        _score_single_session(
            sessions[i],
            feature_dicts[i],
            b_stats,
            t_base,
            s_base,
            weights=weights,
        )
        for i in range(len(sessions))
    ]
    pages, problematic_paths = _aggregate_page_and_path_friction(
        sessions,
        session_scores,
        error_counts_by_page=error_counts_by_page,
    )
    session_scores.sort(key=lambda s: s["friction_score"], reverse=True)
    latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    return {
        "status": "ok",
        "model_type": UX_FRICTION,
        "website_id": website_id,
        "model_version": artifact["model_version"],
        "methodology_note": METHODOLOGY_DISCLAIMER,
        "pages": pages,
        "problematic_paths": problematic_paths,
        "session_scores": session_scores,
        "inference_latency_ms": latency_ms,
    }


def evaluate_friction_benchmark(seed: int = 42) -> dict[str, Any]:
    """Evaluates UX friction detection on labelled synthetic low- vs high-friction scenarios."""
    from ml.dataset import generate_normal_session, generate_unusual_session
    import random

    rng = random.Random(seed)
    base = datetime(2026, 9, 30, 10, 0, 0, tzinfo=timezone.utc)
    from datetime import timedelta

    # Normal scenarios = low friction (0); loop/repeated/rapid/rare(errors) = friction (1)
    train_sessions = [generate_normal_session(i, rng, base + timedelta(minutes=i * 3)) for i in range(40)]
    train_sessions += [generate_unusual_session(j, rng, base + timedelta(hours=4, minutes=j * 3)) for j in range(6)]

    rng_test = random.Random(seed + 999)
    test_sessions: list[dict[str, Any]] = []
    y_true: list[int] = []
    for i in range(30):
        test_sessions.append(generate_normal_session(i, rng_test, base + timedelta(days=1, minutes=i * 3)))
        y_true.append(0)
    for j in range(18):
        s = generate_unusual_session(j, rng_test, base + timedelta(days=1, hours=3, minutes=j * 3))
        # extremely_long_session alone is mild/ambiguous; others are high-friction indicators
        label = 0 if s["scenario"] == "extremely_long_session" else 1
        test_sessions.append(s)
        y_true.append(label)

    import tempfile

    with tempfile.TemporaryDirectory() as tmp:
        train_and_analyze_friction("friction-eval", train_sessions, artifacts_root=Path(tmp))
        scored = score_friction_sessions("friction-eval", test_sessions, artifacts_root=Path(tmp))

    by_sid = {s["session_id"]: s["friction_score"] for s in scored["session_scores"]}
    y_score = [by_sid[s["sessionId"]] / 100.0 for s in test_sessions]
    y_pred = [1 if by_sid[s["sessionId"]] >= 30.0 else 0 for s in test_sessions]

    return {
        "benchmark_type": "synthetic_ux_friction",
        "is_synthetic": True,
        "seed": seed,
        "test_samples": len(test_sessions),
        "precision": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, y_pred, zero_division=0)), 4),
        "f1_score": round(float(f1_score(y_true, y_pred, zero_division=0)), 4),
        "roc_auc": round(float(roc_auc_score(y_true, y_score)), 4),
        "threshold_score": 30.0,
    }
