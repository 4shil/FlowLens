"""CPU-only Markov Chain navigation predictor and deviation detector for FlowLens."""

from __future__ import annotations

from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
import time
from typing import Any

from ml.features import _prepare_chronological_events
from ml.model_store import (
    acquire_training_lock,
    load_model_artifact,
    load_model_metadata,
    save_model_artifact_atomic,
)
from ml.registry import NAVIGATION_PREDICTION, get_model_spec

DEFAULT_ALPHA = 0.5
DEFAULT_TOP_K = 3
DEFAULT_SEED = 42


def _extract_sequence(session: dict[str, Any]) -> list[str]:
    """Extracts ordered node identifiers (page:/event:/error:) from a session."""
    cleaned = _prepare_chronological_events(session.get("events") or [])
    return [item["node_id"] for item in cleaned]


def _node_display_label(node_id: str) -> str:
    if node_id.startswith("page:"):
        return node_id[5:] or "/"
    if node_id.startswith("event:"):
        return f"Event: {node_id[6:]}"
    if node_id.startswith("error:"):
        return f"Error: {node_id[6:]}"
    return node_id


def _fit_markov_counts(
    sequences: list[list[str]],
    *,
    smoothing_alpha: float = DEFAULT_ALPHA,
) -> dict[str, Any]:
    """Builds 1st-order and 2nd-order transition count tables with Laplace smoothing."""
    first_order: dict[str, Counter[str]] = defaultdict(Counter)
    second_order: dict[str, Counter[str]] = defaultdict(Counter)
    node_visits: Counter[str] = Counter()
    entry_counts: Counter[str] = Counter()
    exit_counts: Counter[str] = Counter()
    total_transitions = 0

    for seq in sequences:
        if not seq:
            continue
        entry_counts[seq[0]] += 1
        exit_counts[seq[-1]] += 1
        for n in seq:
            node_visits[n] += 1
        for i in range(len(seq) - 1):
            src, dst = seq[i], seq[i + 1]
            first_order[src][dst] += 1
            total_transitions += 1
        for i in range(len(seq) - 2):
            ctx = f"{seq[i]}=>{seq[i + 1]}"
            second_order[ctx][seq[i + 2]] += 1

    vocab = sorted(node_visits.keys())
    vocab_size = max(1, len(vocab))

    transition_probs: dict[str, list[dict[str, Any]]] = {}
    for src, targets in first_order.items():
        raw_total = sum(targets.values())
        denom = raw_total + smoothing_alpha * vocab_size
        ranked: list[dict[str, Any]] = []
        for dst, cnt in targets.most_common():
            prob = (cnt + smoothing_alpha) / denom
            emp_share = cnt / raw_total if raw_total > 0 else 0.0
            ranked.append(
                {
                    "target_node": dst,
                    "target_label": _node_display_label(dst),
                    "count": int(cnt),
                    "probability": round(float(prob), 4),
                    "empirical_share": round(float(emp_share), 4),
                }
            )
        transition_probs[src] = ranked

    second_order_probs: dict[str, list[dict[str, Any]]] = {}
    for ctx, targets in second_order.items():
        raw_total = sum(targets.values())
        if raw_total < 2:
            continue
        denom = raw_total + smoothing_alpha * vocab_size
        second_order_probs[ctx] = [
            {
                "target_node": dst,
                "target_label": _node_display_label(dst),
                "count": int(cnt),
                "probability": round(float((cnt + smoothing_alpha) / denom), 4),
                "empirical_share": round(float(cnt / raw_total), 4),
            }
            for dst, cnt in targets.most_common()
        ]

    return {
        "transition_probs": transition_probs,
        "second_order_probs": second_order_probs,
        "node_visits": dict(node_visits),
        "entry_counts": dict(entry_counts),
        "exit_counts": dict(exit_counts),
        "vocab": vocab,
        "vocab_size": vocab_size,
        "total_transitions": total_transitions,
    }


def _rank_next_from_tables(
    tables: dict[str, Any],
    current_node: str,
    prev_node: str | None = None,
    top_k: int = DEFAULT_TOP_K,
) -> list[dict[str, Any]]:
    """Returns top-k ranked next nodes using 2nd-order context backoff to 1st-order Markov."""
    if prev_node:
        ctx_key = f"{prev_node}=>{current_node}"
        second = tables.get("second_order_probs", {}).get(ctx_key)
        if second:
            return second[:top_k]

    first = tables.get("transition_probs", {}).get(current_node)
    if first:
        return first[:top_k]

    return []


def _evaluate_held_out(
    sequences: list[list[str]],
    *,
    smoothing_alpha: float = DEFAULT_ALPHA,
) -> dict[str, Any]:
    """Evaluates Markov top-1 and top-3 accuracy on held-out sessions (last 20% chronologically)."""
    multi_step = [s for s in sequences if len(s) >= 2]
    if len(multi_step) < 5:
        return {
            "held_out_sessions": 0,
            "evaluated_transitions": 0,
            "top_1_accuracy": None,
            "top_3_accuracy": None,
            "mrr": None,
        }

    split_idx = max(1, int(len(multi_step) * 0.8))
    train_seqs = multi_step[:split_idx]
    test_seqs = multi_step[split_idx:]
    if not test_seqs:
        test_seqs = multi_step[-1:]
        train_seqs = multi_step[:-1]

    tables = _fit_markov_counts(train_seqs, smoothing_alpha=smoothing_alpha)
    total = 0
    top1_hits = 0
    top3_hits = 0
    rr_sum = 0.0

    for seq in test_seqs:
        for i in range(len(seq) - 1):
            prev_n = seq[i - 1] if i > 0 else None
            curr_n = seq[i]
            actual_next = seq[i + 1]
            preds = _rank_next_from_tables(tables, curr_n, prev_node=prev_n, top_k=5)
            total += 1
            pred_nodes = [p["target_node"] for p in preds]
            if pred_nodes and pred_nodes[0] == actual_next:
                top1_hits += 1
            if actual_next in pred_nodes[:3]:
                top3_hits += 1
            if actual_next in pred_nodes:
                rank = pred_nodes.index(actual_next) + 1
                rr_sum += 1.0 / rank

    return {
        "held_out_sessions": len(test_seqs),
        "evaluated_transitions": total,
        "top_1_accuracy": round(top1_hits / total, 4) if total > 0 else 0.0,
        "top_3_accuracy": round(top3_hits / total, 4) if total > 0 else 0.0,
        "mrr": round(rr_sum / total, 4) if total > 0 else 0.0,
    }


def train_navigation_model(
    website_id: str,
    sessions: list[dict[str, Any]],
    *,
    smoothing_alpha: float = DEFAULT_ALPHA,
    top_k: int = DEFAULT_TOP_K,
    min_samples: int | None = None,
    artifacts_root: Path | str | None = None,
    bump_version: bool = True,
) -> dict[str, Any]:
    """Trains a website-specific Markov Chain navigation predictor and evaluates held-out accuracy."""
    spec = get_model_spec(NAVIGATION_PREDICTION)
    required_min = min_samples if min_samples is not None else spec.min_required_samples
    valid_sessions = [s for s in (sessions or []) if s.get("events")]
    sample_count = len(valid_sessions)

    if sample_count < required_min:
        return {
            "status": "insufficient_data",
            "model_type": NAVIGATION_PREDICTION,
            "website_id": website_id,
            "sample_count": sample_count,
            "min_required_samples": required_min,
            "recommended_min_samples": spec.recommended_min_samples,
            "message": (
                f"At least {required_min} non-empty sessions are required to train Markov "
                f"navigation prediction (currently {sample_count})."
            ),
        }

    with acquire_training_lock(
        website_id,
        artifacts_root=artifacts_root,
        model_type=NAVIGATION_PREDICTION,
    ):
        t0 = time.perf_counter()

        # Sort sessions chronologically when timestamps exist so held-out split respects time order
        def _first_ts(sess: dict[str, Any]) -> str:
            evts = sess.get("events") or []
            return str(evts[0].get("createdAt") or evts[0].get("created_at") or "") if evts else ""

        ordered = sorted(valid_sessions, key=_first_ts)
        sequences = [_extract_sequence(s) for s in ordered]
        sequences = [seq for seq in sequences if len(seq) >= 1]

        tables = _fit_markov_counts(sequences, smoothing_alpha=smoothing_alpha)
        held_out_metrics = _evaluate_held_out(sequences, smoothing_alpha=smoothing_alpha)

        # Top global transitions and deviation candidates
        top_nodes = [
            {
                "node_id": nid,
                "label": _node_display_label(nid),
                "visits": cnt,
                "predictions": _rank_next_from_tables(tables, nid, top_k=top_k),
            }
            for nid, cnt in sorted(
                tables["node_visits"].items(),
                key=lambda kv: kv[1],
                reverse=True,
            )[:25]
        ]

        duration_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        prev_meta = load_model_metadata(
            website_id,
            artifacts_root=artifacts_root,
            model_type=NAVIGATION_PREDICTION,
        )
        prev_ver = (
            prev_meta["version_number"]
            if prev_meta and isinstance(prev_meta.get("version_number"), int)
            else 0
        )
        version_number = (prev_ver + 1) if bump_version else max(1, prev_ver)
        model_version = f"markov-v{version_number}"
        trained_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
        is_preliminary = sample_count < spec.recommended_min_samples

        evaluation_metrics = {
            **held_out_metrics,
            "vocab_size": tables["vocab_size"],
            "total_transitions": tables["total_transitions"],
            "smoothing_alpha": float(smoothing_alpha),
        }

        artifact = {
            "model_type": NAVIGATION_PREDICTION,
            "model_version": model_version,
            "version_number": version_number,
            "smoothing_alpha": float(smoothing_alpha),
            "top_k": int(top_k),
            "tables": tables,
            "top_nodes": top_nodes,
            "evaluation_metrics": evaluation_metrics,
            "trained_at": trained_at,
            "sample_count": sample_count,
            "training_duration_ms": duration_ms,
        }

        metadata = {
            "status": "trained",
            "model_type": NAVIGATION_PREDICTION,
            "website_id": website_id,
            "model_version": model_version,
            "version_number": version_number,
            "sample_count": sample_count,
            "min_required_samples": required_min,
            "recommended_min_samples": spec.recommended_min_samples,
            "is_preliminary": is_preliminary,
            "preliminary_warning": (
                f"Preliminary Markov model trained on {sample_count} sessions; collect >= {spec.recommended_min_samples} for denser transition coverage."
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
            model_type=NAVIGATION_PREDICTION,
            record_history=True,
        )

        return {
            **saved_meta,
            "top_nodes": top_nodes,
            "transition_probs": tables["transition_probs"],
            "entry_counts": tables["entry_counts"],
        }


def predict_navigation(
    website_id: str,
    *,
    current_node: str | None = None,
    prev_node: str | None = None,
    sessions: list[dict[str, Any]] | None = None,
    top_k: int = DEFAULT_TOP_K,
    artifacts_root: Path | str | None = None,
) -> dict[str, Any]:
    """Predicts likely next pages/actions for a node or evaluates deviations across sessions."""
    artifact = load_model_artifact(
        website_id,
        artifacts_root=artifacts_root,
        model_type=NAVIGATION_PREDICTION,
    )
    if artifact is None:
        return {
            "status": "insufficient_data",
            "model_type": NAVIGATION_PREDICTION,
            "website_id": website_id,
            "message": "No trained Markov navigation model found for this website.",
            "predictions": [],
        }

    t0 = time.perf_counter()
    tables = artifact.get("tables") or {}

    # Node-level next-step query
    if current_node:
        # Accept raw URL path (e.g. "/products") or prefixed node ID ("page:/products")
        candidate = (
            current_node
            if current_node.startswith(("page:", "event:", "error:"))
            else f"page:{current_node}"
        )
        preds = _rank_next_from_tables(tables, candidate, prev_node=prev_node, top_k=top_k)
        if not preds and candidate != current_node:
            preds = _rank_next_from_tables(tables, current_node, prev_node=prev_node, top_k=top_k)
        return {
            "status": "ok",
            "model_type": NAVIGATION_PREDICTION,
            "website_id": website_id,
            "model_version": artifact["model_version"],
            "current_node": candidate,
            "predictions": preds,
            "inference_latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
        }

    # Session-level next-step predictions + deviation detection
    session_predictions: list[dict[str, Any]] = []
    deviations: list[dict[str, Any]] = []
    t_probs = tables.get("transition_probs") or {}

    for sess in sessions or []:
        sid = sess.get("sessionId") or sess.get("session_id")
        seq = _extract_sequence(sess)
        if not seq:
            continue
        last_node = seq[-1]
        prev_n = seq[-2] if len(seq) >= 2 else None
        next_preds = _rank_next_from_tables(tables, last_node, prev_node=prev_n, top_k=top_k)

        session_devs: list[dict[str, Any]] = []
        for i in range(len(seq) - 1):
            src, dst = seq[i], seq[i + 1]
            outgoing = t_probs.get(src) or []
            matched = next((o for o in outgoing if o["target_node"] == dst), None)
            emp_share = matched["empirical_share"] if matched else 0.0
            if emp_share < 0.08:
                dev = {
                    "session_id": sid,
                    "step": i + 1,
                    "from_node": src,
                    "from_label": _node_display_label(src),
                    "to_node": dst,
                    "to_label": _node_display_label(dst),
                    "observed_share": round(emp_share, 4),
                    "expected_top": outgoing[0]["target_label"] if outgoing else None,
                    "expected_share": outgoing[0]["empirical_share"] if outgoing else 0.0,
                }
                session_devs.append(dev)
                deviations.append(dev)

        session_predictions.append(
            {
                "session_id": sid,
                "last_node": last_node,
                "last_label": _node_display_label(last_node),
                "predicted_next": next_preds,
                "deviation_count": len(session_devs),
                "deviations": session_devs[:5],
            }
        )

    latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    return {
        "status": "ok",
        "model_type": NAVIGATION_PREDICTION,
        "website_id": website_id,
        "model_version": artifact["model_version"],
        "evaluation_metrics": artifact.get("evaluation_metrics", {}),
        "top_nodes": artifact.get("top_nodes", []),
        "session_predictions": session_predictions,
        "deviations": deviations[:50],
        "inference_latency_ms": latency_ms,
    }


def evaluate_navigation_benchmark(seed: int = DEFAULT_SEED) -> dict[str, Any]:
    """Evaluates Markov Chain top-1 and top-3 accuracy on held-out synthetic sessions."""
    from ml.dataset import generate_synthetic_dataset

    sessions = generate_synthetic_dataset(n_normal=100, n_unusual=15, seed=seed)
    sequences = [_extract_sequence(s) for s in sessions]
    metrics = _evaluate_held_out(sequences, smoothing_alpha=DEFAULT_ALPHA)
    return {
        "benchmark_type": "synthetic_navigation_prediction",
        "is_synthetic": True,
        "seed": seed,
        "sample_count": len(sessions),
        **metrics,
    }
