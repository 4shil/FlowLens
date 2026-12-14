"""Explainable statistical baseline comparisons and pattern summaries for flagged sessions.

Note: These supporting observations compare session metrics against the website's
training baseline percentiles (median / p90 / p95). They are statistical context
indicators rather than exact Isolation Forest tree-path attributions or proof of
malicious intent.
"""

from __future__ import annotations

from typing import Any


def compute_baseline_stats(feature_dicts: list[dict[str, float]]) -> dict[str, dict[str, float]]:
    """Computes median, mean, std, min, max, p10, p90, and p95 across training feature vectors."""
    if not feature_dicts:
        return {}

    import numpy as np

    stats: dict[str, dict[str, float]] = {}
    keys = list(feature_dicts[0].keys())
    for key in keys:
        vals = np.array([float(d.get(key, 0.0)) for d in feature_dicts], dtype=float)
        stats[key] = {
            "median": round(float(np.median(vals)), 4),
            "mean": round(float(np.mean(vals)), 4),
            "std": round(float(np.std(vals)), 4),
            "min": round(float(np.min(vals)), 4),
            "max": round(float(np.max(vals)), 4),
            "p10": round(float(np.percentile(vals, 10)), 4),
            "p90": round(float(np.percentile(vals, 90)), 4),
            "p95": round(float(np.percentile(vals, 95)), 4),
        }
    return stats


def compute_historical_comparison(
    features: dict[str, float],
    baseline_stats: dict[str, dict[str, float]],
) -> list[dict[str, Any]]:
    """Builds transparent comparisons between a session's metrics and historical training stats."""
    if not baseline_stats:
        return []

    tracked = (
        ("events_per_minute", "Events / min"),
        ("navigation_path_rarity", "Path rarity"),
        ("navigation_loop_count", "Navigation loops"),
        ("repeated_action_frequency", "Repeated actions"),
        ("page_revisit_ratio", "Page revisit ratio"),
        ("observed_duration_sec", "Duration (sec)"),
        ("recorded_error_frequency", "Recorded errors"),
    )

    comparisons: list[dict[str, Any]] = []
    for key, label in tracked:
        b = baseline_stats.get(key)
        if not b:
            continue
        val = float(features.get(key, 0.0))
        median = float(b.get("median", 0.0))
        p95 = float(b.get("p95", 0.0))
        std = float(b.get("std", 0.0))
        z_approx = (val - float(b.get("mean", median))) / std if std > 1e-6 else 0.0
        ratio_vs_median = (val / median) if median > 1e-6 else (1.0 if val <= 1e-6 else val)
        comparisons.append(
            {
                "feature": key,
                "label": label,
                "session_value": round(val, 4),
                "baseline_median": round(median, 4),
                "baseline_p95": round(p95, 4),
                "z_score": round(z_approx, 2),
                "ratio_vs_median": round(ratio_vs_median, 2),
                "exceeds_p95": bool(val > p95 and val > 0),
            }
        )
    return comparisons


def summarize_anomalous_patterns(
    features: dict[str, float],
    diagnostics: dict[str, Any] | None = None,
    baseline_stats: dict[str, dict[str, float]] | None = None,
) -> list[dict[str, Any]]:
    """Identifies concrete behavioral pattern categories for UI and graph overlays."""
    diag = diagnostics or {}
    base = baseline_stats or {}
    patterns: list[dict[str, Any]] = []

    rapid = diag.get("rare_transitions") if False else diag.get("rapid_transitions") or []
    epm = float(features.get("events_per_minute", 0.0))
    epm_p95 = float(base.get("events_per_minute", {}).get("p95", 12.0))
    if len(rapid) >= 3 or (epm > max(12.0, epm_p95) and float(features.get("min_transition_sec", 99.0)) < 1.2):
        patterns.append(
            {
                "type": "rapid_automation",
                "label": "Rapid Automated-Like Burst",
                "severity": "high" if len(rapid) >= 5 else "medium",
                "detail": f"{len(rapid)} rapid transition(s) <= 1.5s ({epm:.1f} events/min).",
                "steps": [r["step"] for r in rapid[:10]],
            }
        )

    loops = float(features.get("navigation_loop_count", 0.0))
    loop_nodes = diag.get("loop_nodes") or []
    if loops >= 2.0:
        patterns.append(
            {
                "type": "navigation_loop",
                "label": "Navigation Loop",
                "severity": "high" if loops >= 4.0 else "medium",
                "detail": f"{int(loops)} cycle(s) across {', '.join(loop_nodes[:4]) or 'revisited nodes'}.",
                "nodes": loop_nodes[:6],
            }
        )

    repeats = float(features.get("repeated_action_frequency", 0.0))
    repeated_actions = diag.get("repeated_actions") or []
    if repeats >= 3.0:
        top_rep = repeated_actions[0]["node"] if repeated_actions else "same target"
        patterns.append(
            {
                "type": "repeated_action",
                "label": "Repeated Consecutive Actions",
                "severity": "medium",
                "detail": f"{int(repeats)} consecutive duplicate action(s) (top: {top_rep}).",
                "nodes": [r["node"] for r in repeated_actions[:5]],
            }
        )

    rarity = float(features.get("navigation_path_rarity", 0.0))
    rare_transitions = diag.get("rare_transitions") or []
    rare_trigrams = diag.get("rare_trigrams") or []
    unseen_trigrams = int(diag.get("unseen_trigram_count", 0))
    rarity_p90 = float(base.get("navigation_path_rarity", {}).get("p90", 0.75))
    if rarity > max(0.75, rarity_p90) or len(rare_transitions) >= 2 or len(rare_trigrams) >= 2:
        patterns.append(
            {
                "type": "rare_sequence",
                "label": "Rare Navigation Sequence",
                "severity": "high" if rarity >= 0.9 else "medium",
                "detail": (
                    f"Path rarity {rarity:.2f} with {len(rare_transitions)} rare/unseen edge(s) "
                    f"and {len(rare_trigrams)} rare/unseen 2-hop sequence(s) "
                    f"({unseen_trigrams} never observed in the training baseline)."
                ),
                "transitions": [f"{r['from']} -> {r['to']}" for r in rare_transitions[:5]],
                "sequences": [t["sequence"] for t in rare_trigrams[:5]],
                "unseen_trigrams": unseen_trigrams,
                "steps": [r["step"] for r in rare_transitions[:10]],
            }
        )

    errors = float(features.get("recorded_error_frequency", 0.0))
    error_nodes = diag.get("error_nodes") or []
    if errors >= 1.0:
        patterns.append(
            {
                "type": "recorded_errors",
                "label": "Error Events Encountered",
                "severity": "high" if errors >= 2.0 else "medium",
                "detail": f"{int(errors)} recorded error event(s) or error route(s).",
                "steps": [e["step"] for e in error_nodes[:10]],
            }
        )

    duration = float(features.get("observed_duration_sec", 0.0))
    dur_p95 = float(base.get("observed_duration_sec", {}).get("p95", 600.0))
    if duration > max(900.0, dur_p95 * 1.25):
        patterns.append(
            {
                "type": "prolonged_session",
                "label": "Prolonged Session Span",
                "severity": "low",
                "detail": f"Observed span {duration / 60.0:.1f} min exceeds baseline p95 ({dur_p95 / 60.0:.1f} min).",
            }
        )

    return patterns


def generate_supporting_observations(
    features: dict[str, float],
    baseline_stats: dict[str, dict[str, float]],
    classification: str,
    diagnostics: dict[str, Any] | None = None,
) -> list[str]:
    """Generates plain-language statistical baseline observations for a session."""
    observations: list[str] = []
    diag = diagnostics or {}

    revisit = features.get("page_revisit_ratio", 0.0)
    revisit_p90 = baseline_stats.get("page_revisit_ratio", {}).get("p90", 0.4)
    if revisit > max(0.35, revisit_p90) and features.get("total_page_visits", 0.0) >= 3:
        observations.append(
            f"Session revisit ratio ({revisit:.2f}) is above the baseline 90th percentile ({revisit_p90:.2f})."
        )

    epm = features.get("events_per_minute", 0.0)
    epm_p95 = baseline_stats.get("events_per_minute", {}).get("p95", 12.0)
    rapid = diag.get("rapid_transitions") or []
    if epm > max(8.0, epm_p95) or len(rapid) >= 4:
        observations.append(
            f"Navigation frequency ({epm:.1f} events/min, {len(rapid)} step(s) <=1.5s) exceeds the observed baseline ({epm_p95:.1f} events/min p95)."
        )

    loops = features.get("navigation_loop_count", 0.0)
    loops_p90 = baseline_stats.get("navigation_loop_count", {}).get("p90", 1.0)
    if loops >= 2.0 and loops > loops_p90:
        loop_nodes = diag.get("loop_nodes") or []
        suffix = f" involving {', '.join(loop_nodes[:3])}" if loop_nodes else ""
        observations.append(
            f"Session recorded {int(loops)} repeated navigation loop(s){suffix}, above typical sessions ({loops_p90:.1f} p90)."
        )

    repeats = features.get("repeated_action_frequency", 0.0)
    repeats_p90 = baseline_stats.get("repeated_action_frequency", {}).get("p90", 1.0)
    if repeats >= 3.0 and repeats > repeats_p90:
        observations.append(
            f"Consecutive repeated actions ({int(repeats)}) exceeded baseline p90 ({repeats_p90:.1f})."
        )

    duration = features.get("observed_duration_sec", 0.0)
    dur_p95 = baseline_stats.get("observed_duration_sec", {}).get("p95", 600.0)
    if duration > max(600.0, dur_p95):
        observations.append(
            f"Observed session duration ({duration / 60.0:.1f} min) is unusually long compared to baseline ({dur_p95 / 60.0:.1f} min p95)."
        )

    rarity = features.get("navigation_path_rarity", 0.0)
    rarity_p90 = baseline_stats.get("navigation_path_rarity", {}).get("p90", 0.75)
    rare_transitions = diag.get("rare_transitions") or []
    if rarity > max(0.75, rarity_p90) or len(rare_transitions) >= 2:
        sample_edge = (
            f" (e.g. {rare_transitions[0]['from']} -> {rare_transitions[0]['to']})"
            if rare_transitions
            else ""
        )
        observations.append(
            f"Navigation sequence rarity ({rarity:.2f}) indicates transitions rarely observed in the training baseline{sample_edge}."
        )

    unseen_trigrams = int(diag.get("unseen_trigram_count", 0))
    if unseen_trigrams >= 2:
        rare_sequences = [t.get("sequence") for t in (diag.get("rare_trigrams") or []) if t.get("sequence")]
        sample_sequence = f" (e.g. {rare_sequences[0]})" if rare_sequences else ""
        observations.append(
            f"Session contains {unseen_trigrams} navigation sequence(s) never observed in the "
            f"training baseline{sample_sequence}."
        )

    errors = features.get("recorded_error_frequency", 0.0)
    if errors >= 2.0:
        observations.append(
            f"Session encountered {int(errors)} recorded error event(s) or error pages."
        )

    if not observations:
        if classification == "unusual":
            observations.append(
                "Combined multi-feature behavioral profile diverged from the Isolation Forest baseline."
            )
        else:
            observations.append(
                "Observed behavioral metrics fall within typical baseline ranges."
            )

    return observations
