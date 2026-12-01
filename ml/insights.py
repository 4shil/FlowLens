"""Explainable statistical baseline comparisons for flagged sessions.

Note: These supporting observations compare session metrics against the website's
training baseline percentiles (median / p90 / p95). They are statistical context
indicators rather than exact Isolation Forest tree-path attributions or proof of
malicious intent.
"""

from __future__ import annotations

from typing import Any


def compute_baseline_stats(feature_dicts: list[dict[str, float]]) -> dict[str, dict[str, float]]:
    """Computes median, mean, std, p90, and p95 across training feature vectors."""
    if not feature_dicts:
        return {}

    import numpy as np

    stats: dict[str, dict[str, float]] = {}
    keys = list(feature_dicts[0].keys())
    for key in keys:
        vals = np.array([float(d.get(key, 0.0)) for d in feature_dicts], dtype=float)
        stats[key] = {
            "median": float(np.median(vals)),
            "mean": float(np.mean(vals)),
            "std": float(np.std(vals)),
            "p90": float(np.percentile(vals, 90)),
            "p95": float(np.percentile(vals, 95)),
        }
    return stats


def generate_supporting_observations(
    features: dict[str, float],
    baseline_stats: dict[str, dict[str, float]],
    classification: str,
) -> list[str]:
    """Generates plain-language statistical baseline observations for a session."""
    observations: list[str] = []

    revisit = features.get("page_revisit_ratio", 0.0)
    revisit_p90 = baseline_stats.get("page_revisit_ratio", {}).get("p90", 0.4)
    if revisit > max(0.35, revisit_p90) and features.get("total_page_visits", 0.0) >= 3:
        observations.append(
            f"Session revisit ratio ({revisit:.2f}) is above the baseline 90th percentile ({revisit_p90:.2f})."
        )

    epm = features.get("events_per_minute", 0.0)
    epm_p95 = baseline_stats.get("events_per_minute", {}).get("p95", 12.0)
    if epm > max(8.0, epm_p95):
        observations.append(
            f"Navigation frequency ({epm:.1f} events/min) exceeds the observed baseline ({epm_p95:.1f} events/min p95)."
        )

    loops = features.get("navigation_loop_count", 0.0)
    loops_p90 = baseline_stats.get("navigation_loop_count", {}).get("p90", 1.0)
    if loops >= 2.0 and loops > loops_p90:
        observations.append(
            f"Session recorded {int(loops)} repeated navigation loop(s), above typical sessions ({loops_p90:.1f} p90)."
        )

    duration = features.get("observed_duration_sec", 0.0)
    dur_p95 = baseline_stats.get("observed_duration_sec", {}).get("p95", 600.0)
    if duration > max(600.0, dur_p95):
        observations.append(
            f"Observed session duration ({duration / 60.0:.1f} min) is unusually long compared to baseline ({dur_p95 / 60.0:.1f} min p95)."
        )

    rarity = features.get("navigation_path_rarity", 0.0)
    rarity_p90 = baseline_stats.get("navigation_path_rarity", {}).get("p90", 0.75)
    if rarity > max(0.75, rarity_p90):
        observations.append(
            f"Navigation sequence rarity ({rarity:.2f}) indicates transitions rarely observed in the training baseline."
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
