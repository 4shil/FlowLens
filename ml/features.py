"""Session behavioral feature extraction and schema validation for FlowLens."""

from __future__ import annotations

from collections import Counter
from datetime import datetime
import math
from typing import Any

FEATURE_SCHEMA_VERSION = "1.0.0"

FEATURE_NAMES: tuple[str, ...] = (
    "total_page_visits",
    "unique_pages_visited",
    "total_custom_events",
    "observed_duration_sec",
    "avg_transition_sec",
    "min_transition_sec",
    "max_transition_sec",
    "std_transition_sec",
    "page_revisit_ratio",
    "navigation_loop_count",
    "events_per_minute",
    "unique_page_ratio",
    "repeated_action_frequency",
    "navigation_path_rarity",
    "recorded_error_frequency",
)

DEDUPLICATE_JITTER_MS = 250


def normalize_url_path(path: Any) -> str:
    """Normalizes a URL path consistently with the TypeScript journey engine."""
    if not isinstance(path, str) or not path.strip():
        return "/"
    clean = path.strip()
    if not clean.startswith("/"):
        clean = f"/{clean}"
    if len(clean) > 1 and clean.endswith("/"):
        clean = clean[:-1]
    return clean


def parse_timestamp_ms(value: Any) -> float | None:
    """Parses ISO-8601 strings or numeric timestamps into epoch milliseconds."""
    if value is None:
        return None
    if isinstance(value, (int, float)):
        if math.isnan(value) or math.isinf(value):
            return None
        return float(value)
    if isinstance(value, str):
        raw = value.strip()
        if not raw:
            return None
        try:
            if raw.endswith("Z"):
                raw = raw[:-1] + "+00:00"
            dt = datetime.fromisoformat(raw)
            return dt.timestamp() * 1000.0
        except ValueError:
            return None
    return None


def _classify_event(event: dict[str, Any]) -> tuple[str, str, bool]:
    """Returns (node_id, kind, is_error) for an event dictionary."""
    url_path = normalize_url_path(event.get("urlPath") or event.get("url_path"))
    event_name_raw = event.get("eventName") or event.get("event_name") or ""
    event_name = event_name_raw.strip() if isinstance(event_name_raw, str) else ""

    try:
        event_type = int(event.get("eventType") or event.get("event_type") or 1)
    except (TypeError, ValueError):
        event_type = 1

    is_error = (
        "error" in event_name.lower()
        or url_path in ("/404", "/500")
        or url_path.startswith("/error")
    )
    if is_error:
        label = event_name or url_path
        return f"error:{label}", "error", True

    if event_type == 2 or bool(event_name):
        label = event_name or url_path
        return f"event:{label}", "event", False

    return f"page:{url_path}", "page", False


def _prepare_chronological_events(
    events: list[dict[str, Any]],
    jitter_ms: float = DEDUPLICATE_JITTER_MS,
) -> list[dict[str, Any]]:
    """Filters invalid timestamps, sorts chronologically, and removes pulse jitter."""
    parsed: list[tuple[float, dict[str, Any], str, str, bool]] = []
    for evt in events or []:
        if not isinstance(evt, dict):
            continue
        try:
            evt_type = int(evt.get("eventType") or evt.get("event_type") or 1)
        except (TypeError, ValueError):
            evt_type = 1
        if evt_type == 5:
            # Skip Web Vitals performance telemetry
            continue

        ts = parse_timestamp_ms(evt.get("createdAt") or evt.get("created_at"))
        if ts is None:
            continue

        node_id, kind, is_error = _classify_event(evt)
        parsed.append((ts, evt, node_id, kind, is_error))

    parsed.sort(key=lambda item: item[0])

    cleaned: list[dict[str, Any]] = []
    for ts, evt, node_id, kind, is_error in parsed:
        if cleaned:
            prev = cleaned[-1]
            if prev["node_id"] == node_id and abs(ts - prev["ts"]) <= jitter_ms:
                continue
        cleaned.append(
            {
                "ts": ts,
                "node_id": node_id,
                "url_path": normalize_url_path(evt.get("urlPath") or evt.get("url_path")),
                "kind": kind,
                "is_error": is_error,
            }
        )
    return cleaned


def compute_transition_baseline(sessions: list[dict[str, Any]]) -> dict[str, int]:
    """Computes observed directed transition frequencies across a collection of sessions."""
    counts: Counter[str] = Counter()
    for session in sessions or []:
        events = session.get("events") or []
        cleaned = _prepare_chronological_events(events)
        for i in range(len(cleaned) - 1):
            key = f"{cleaned[i]['node_id']}=>{cleaned[i + 1]['node_id']}"
            counts[key] += 1
    return dict(counts)


def compute_sequence_baseline(sessions: list[dict[str, Any]]) -> dict[str, Any]:
    """Computes 1-hop bigram, 2-hop trigram, and node visit baselines for rare sequence detection."""
    bigrams: Counter[str] = Counter()
    trigrams: Counter[str] = Counter()
    node_counts: Counter[str] = Counter()
    total_transitions = 0

    for session in sessions or []:
        events = session.get("events") or []
        cleaned = _prepare_chronological_events(events)
        for item in cleaned:
            node_counts[item["node_id"]] += 1
        for i in range(len(cleaned) - 1):
            bigrams[f"{cleaned[i]['node_id']}=>{cleaned[i + 1]['node_id']}"] += 1
            total_transitions += 1
        for i in range(len(cleaned) - 2):
            trigrams[
                f"{cleaned[i]['node_id']}=>{cleaned[i + 1]['node_id']}=>{cleaned[i + 2]['node_id']}"
            ] += 1

    return {
        "bigrams": dict(bigrams),
        "trigrams": dict(trigrams),
        "node_counts": dict(node_counts),
        "total_transitions": total_transitions,
    }


def extract_session_diagnostics(
    session: dict[str, Any],
    transition_baseline: dict[str, int] | None = None,
    sequence_baseline: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Extracts detailed step-level patterns (loops, rapid bursts, repeats, rare paths, errors)."""
    cleaned = _prepare_chronological_events(session.get("events") or [])
    if not cleaned:
        return {
            "rare_transitions": [],
            "rare_trigrams": [],
            "loop_nodes": [],
            "loop_details": [],
            "repeated_actions": [],
            "rapid_transitions": [],
            "rapid_transition_count": 0,
            "burst_max_10s": 0,
            "unseen_transition_count": 0,
            "unseen_trigram_count": 0,
            "mean_trigram_rarity": 0.0,
            "max_trigram_rarity": 0.0,
            "error_nodes": [],
        }

    t_base = transition_baseline or {}
    max_freq = max(t_base.values()) if t_base else 0
    trigrams = (sequence_baseline or {}).get("trigrams") or {}
    max_tri_freq = max(trigrams.values()) if trigrams else 0

    rare_transitions: list[dict[str, Any]] = []
    rare_trigrams: list[dict[str, Any]] = []
    rapid_transitions: list[dict[str, Any]] = []
    repeated_counts: Counter[str] = Counter()

    for i in range(len(cleaned) - 1):
        curr = cleaned[i]
        nxt = cleaned[i + 1]
        delta_s = max(0.0, (nxt["ts"] - curr["ts"]) / 1000.0)
        if delta_s <= 1.5:
            rapid_transitions.append(
                {
                    "from": curr["node_id"],
                    "to": nxt["node_id"],
                    "delta_sec": round(delta_s, 3),
                    "step": i + 1,
                }
            )
        if curr["node_id"] == nxt["node_id"]:
            repeated_counts[curr["node_id"]] += 1

        if max_freq > 0:
            t_key = f"{curr['node_id']}=>{nxt['node_id']}"
            freq = t_base.get(t_key, 0)
            rarity = 1.0 - (math.log1p(freq) / math.log1p(max_freq))
            if freq == 0 or rarity >= 0.8:
                rare_transitions.append(
                    {
                        "from": curr["node_id"],
                        "to": nxt["node_id"],
                        "baseline_count": int(freq),
                        "rarity": round(rarity, 4),
                        "step": i + 1,
                    }
                )

    trigram_rarity_scores: list[float] = []
    unseen_trigram_count = 0
    if max_tri_freq > 0 and len(cleaned) >= 3:
        for i in range(len(cleaned) - 2):
            tri_key = f"{cleaned[i]['node_id']}=>{cleaned[i + 1]['node_id']}=>{cleaned[i + 2]['node_id']}"
            freq = trigrams.get(tri_key, 0)
            rarity = 1.0 - (math.log1p(freq) / math.log1p(max_tri_freq))
            trigram_rarity_scores.append(rarity)
            if freq == 0:
                unseen_trigram_count += 1
            if freq == 0 or rarity >= 0.8:
                rare_trigrams.append(
                    {
                        "sequence": tri_key,
                        "step": i + 1,
                        "baseline_count": int(freq),
                        "rarity": round(rarity, 4),
                    }
                )

    last_seen_idx: dict[str, int] = {}
    loop_nodes_set: list[str] = []
    loop_details_by_node: dict[str, dict[str, Any]] = {}
    error_nodes: list[dict[str, Any]] = []
    for idx, item in enumerate(cleaned):
        nid = item["node_id"]
        if nid in last_seen_idx and last_seen_idx[nid] < idx - 1:
            if nid not in loop_nodes_set:
                loop_nodes_set.append(nid)
            detail = loop_details_by_node.get(nid)
            if detail is None:
                loop_details_by_node[nid] = {"node": nid, "revisits": 1, "first_step": idx + 1}
            else:
                detail["revisits"] += 1
        last_seen_idx[nid] = idx
        if item["is_error"]:
            error_nodes.append({"node": nid, "url_path": item["url_path"], "step": idx + 1})

    # Burst intensity: maximum number of events inside any rolling 10-second window.
    burst_max_10s = 0
    window_start = 0
    for idx, item in enumerate(cleaned):
        while item["ts"] - cleaned[window_start]["ts"] > 10_000:
            window_start += 1
        burst_max_10s = max(burst_max_10s, idx - window_start + 1)

    return {
        "rare_transitions": rare_transitions,
        "rare_trigrams": rare_trigrams,
        "loop_nodes": loop_nodes_set,
        "loop_details": sorted(
            loop_details_by_node.values(), key=lambda d: d["first_step"]
        ),
        "repeated_actions": [
            {"node": node, "count": count} for node, count in repeated_counts.most_common()
        ],
        "rapid_transitions": rapid_transitions,
        "rapid_transition_count": len(rapid_transitions),
        "burst_max_10s": int(burst_max_10s),
        "unseen_transition_count": int(
            sum(1 for r in rare_transitions if r["baseline_count"] == 0)
        ),
        "unseen_trigram_count": int(unseen_trigram_count),
        "mean_trigram_rarity": round(
            sum(trigram_rarity_scores) / len(trigram_rarity_scores), 4
        )
        if trigram_rarity_scores
        else 0.0,
        "max_trigram_rarity": round(max(trigram_rarity_scores), 4) if trigram_rarity_scores else 0.0,
        "error_nodes": error_nodes,
    }


def extract_session_features(
    session: dict[str, Any],
    transition_baseline: dict[str, int] | None = None,
    sequence_baseline: dict[str, Any] | None = None,
) -> dict[str, float]:
    """Extracts the 15 versioned numerical features from a recorded anonymous session."""
    events = session.get("events") or []
    cleaned = _prepare_chronological_events(events)

    if not cleaned:
        return {name: 0.0 for name in FEATURE_NAMES}

    total_page_visits = 0
    total_custom_events = 0
    error_count = 0
    unique_pages: set[str] = set()

    for item in cleaned:
        if item["is_error"]:
            error_count += 1
        if item["kind"] == "page":
            total_page_visits += 1
            unique_pages.add(item["url_path"])
        elif item["kind"] == "event":
            total_custom_events += 1

    unique_pages_visited = len(unique_pages)
    total_events = len(cleaned)

    first_ts = cleaned[0]["ts"]
    last_ts = cleaned[-1]["ts"]
    observed_duration_sec = max(0.0, (last_ts - first_ts) / 1000.0)

    deltas_sec: list[float] = []
    repeated_action_freq = 0
    rarity_scores: list[float] = []
    trigram_rarity_scores: list[float] = []

    max_baseline_freq = max(transition_baseline.values()) if transition_baseline else 1
    if max_baseline_freq <= 0:
        max_baseline_freq = 1

    trigrams = (sequence_baseline or {}).get("trigrams") or {}
    max_trigram_freq = max(trigrams.values()) if trigrams else 0

    for i in range(total_events - 1):
        curr = cleaned[i]
        nxt = cleaned[i + 1]
        delta_s = max(0.0, (nxt["ts"] - curr["ts"]) / 1000.0)
        deltas_sec.append(delta_s)

        if curr["node_id"] == nxt["node_id"]:
            repeated_action_freq += 1

        if transition_baseline:
            t_key = f"{curr['node_id']}=>{nxt['node_id']}"
            freq = transition_baseline.get(t_key, 0)
            # Log-scaled inverse frequency preserves sharp separation between unseen (1.0), rare, and common edges
            rarity_scores.append(1.0 - (math.log1p(freq) / math.log1p(max_baseline_freq)))
        else:
            rarity_scores.append(0.5)

    if max_trigram_freq > 0 and total_events >= 3:
        for i in range(total_events - 2):
            tri_key = f"{cleaned[i]['node_id']}=>{cleaned[i + 1]['node_id']}=>{cleaned[i + 2]['node_id']}"
            tri_freq = trigrams.get(tri_key, 0)
            trigram_rarity_scores.append(
                1.0 - (math.log1p(tri_freq) / math.log1p(max_trigram_freq))
            )

    if deltas_sec:
        avg_transition_sec = sum(deltas_sec) / len(deltas_sec)
        min_transition_sec = min(deltas_sec)
        max_transition_sec = max(deltas_sec)
        variance = sum((d - avg_transition_sec) ** 2 for d in deltas_sec) / len(deltas_sec)
        std_transition_sec = math.sqrt(variance)
    else:
        avg_transition_sec = 0.0
        min_transition_sec = 0.0
        max_transition_sec = 0.0
        std_transition_sec = 0.0

    # Loop count: revisiting a node after visiting at least one other node (A -> ... -> A)
    last_seen_idx: dict[str, int] = {}
    loop_count = 0
    for idx, item in enumerate(cleaned):
        nid = item["node_id"]
        if nid in last_seen_idx and last_seen_idx[nid] < idx - 1:
            loop_count += 1
        last_seen_idx[nid] = idx

    page_revisit_ratio = (
        float(total_page_visits - unique_pages_visited) / float(total_page_visits)
        if total_page_visits > 0
        else 0.0
    )
    unique_page_ratio = (
        float(unique_pages_visited) / float(total_page_visits)
        if total_page_visits > 0
        else 0.0
    )

    # Bounded denominator (15s = 0.25 min) avoids divide-by-zero on ultra-fast bursts
    events_per_minute = (
        float(total_events) / max(observed_duration_sec / 60.0, 0.25)
        if total_events > 1
        else 0.0
    )

    hop1_rarity = sum(rarity_scores) / len(rarity_scores) if rarity_scores else 0.0
    if trigram_rarity_scores:
        hop2_rarity = sum(trigram_rarity_scores) / len(trigram_rarity_scores)
        navigation_path_rarity = 0.7 * hop1_rarity + 0.3 * hop2_rarity
    else:
        navigation_path_rarity = hop1_rarity

    return {
        "total_page_visits": float(total_page_visits),
        "unique_pages_visited": float(unique_pages_visited),
        "total_custom_events": float(total_custom_events),
        "observed_duration_sec": round(observed_duration_sec, 4),
        "avg_transition_sec": round(avg_transition_sec, 4),
        "min_transition_sec": round(min_transition_sec, 4),
        "max_transition_sec": round(max_transition_sec, 4),
        "std_transition_sec": round(std_transition_sec, 4),
        "page_revisit_ratio": round(page_revisit_ratio, 4),
        "navigation_loop_count": float(loop_count),
        "events_per_minute": round(events_per_minute, 4),
        "unique_page_ratio": round(unique_page_ratio, 4),
        "repeated_action_frequency": float(repeated_action_freq),
        "navigation_path_rarity": round(navigation_path_rarity, 4),
        "recorded_error_frequency": float(error_count),
    }


def features_to_vector(feature_dict: dict[str, float]) -> list[float]:
    """Converts a feature dictionary into an ordered vector matching FEATURE_NAMES."""
    vector: list[float] = []
    for name in FEATURE_NAMES:
        val = feature_dict.get(name, 0.0)
        if not isinstance(val, (int, float)) or math.isnan(val) or math.isinf(val):
            val = 0.0
        vector.append(float(val))
    return vector


def validate_feature_schema(schema_version: str, feature_names: list[str] | tuple[str, ...]) -> None:
    """Ensures model artifact feature schema matches the current extractor."""
    if schema_version != FEATURE_SCHEMA_VERSION:
        raise ValueError(
            f"Feature schema version mismatch: expected {FEATURE_SCHEMA_VERSION}, got {schema_version}"
        )
    if tuple(feature_names) != FEATURE_NAMES:
        raise ValueError("Feature column list does not match current schema")
