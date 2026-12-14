"""CPU-only K-Means behavioural segmentation and 2D PCA projection for FlowLens."""

from __future__ import annotations

from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
import time
from typing import Any

import numpy as np
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.metrics import (
    adjusted_rand_score,
    calinski_harabasz_score,
    davies_bouldin_score,
    silhouette_score,
)

from ml.features import FEATURE_NAMES, FEATURE_SCHEMA_VERSION, validate_feature_schema
from ml.insights import compute_baseline_stats
from ml.model_store import (
    acquire_training_lock,
    load_model_artifact,
    load_model_metadata,
    save_model_artifact_atomic,
)
from ml.preprocessing import extract_feature_matrix, fit_scaler, transform_with_scaler
from ml.registry import CLUSTERING, get_model_spec

DEFAULT_SEED = 42


def _cluster_label_from_z(z_map: dict[str, float], cluster_idx: int) -> tuple[str, str]:
    """Generates a deterministic, interpretable behavioral profile label & summary from centroid z-scores."""
    epm_z = z_map.get("events_per_minute", 0.0)
    loops_z = z_map.get("navigation_loop_count", 0.0)
    revisit_z = z_map.get("page_revisit_ratio", 0.0)
    pages_z = z_map.get("total_page_visits", 0.0)
    unique_z = z_map.get("unique_pages_visited", 0.0)
    events_z = z_map.get("total_custom_events", 0.0)
    dur_z = z_map.get("observed_duration_sec", 0.0)
    err_z = z_map.get("recorded_error_frequency", 0.0)
    rarity_z = z_map.get("navigation_path_rarity", 0.0)
    repeat_z = z_map.get("repeated_action_frequency", 0.0)

    if err_z >= 1.0:
        return (
            "Error-Impacted Sessions",
            "Sessions encountering elevated error events or error routes relative to typical visitors.",
        )
    if epm_z >= 1.0 and (rarity_z >= 0.5 or repeat_z >= 0.8):
        return (
            "Rapid / Automated-Like Bursts",
            "High event cadence with short inter-step intervals or repeated actions.",
        )
    if loops_z >= 0.8 or revisit_z >= 0.8:
        return (
            "Looping / Revisiting Visitors",
            "Sessions cycling back across previously viewed pages or comparing options repeatedly.",
        )
    if unique_z >= 0.6 and events_z >= 0.5:
        return (
            "High-Engagement Explorers",
            "Deep multi-page exploration paired with frequent custom product or UI interactions.",
        )
    if dur_z >= 0.7 and pages_z >= 0.4:
        return (
            "Deep Deliberate Readers",
            "Extended session duration with steady multi-page progression.",
        )
    if pages_z <= -0.5 and dur_z <= -0.4:
        return (
            "Brief / Quick-Exit Visits",
            "Short, low-depth sessions visiting only one or two pages before exiting.",
        )
    if rarity_z >= 0.8:
        return (
            "Uncommon Path Visitors",
            "Visitors traversing transitions rarely seen in the overall website baseline.",
        )
    return (
        f"Steady Core Browsers (C{cluster_idx + 1})",
        "Balanced session depth, pacing, and transition patterns near website medians.",
    )


def _select_best_k(
    X_scaled: np.ndarray,
    *,
    min_k: int = 2,
    max_k: int = 6,
    random_state: int = DEFAULT_SEED,
) -> tuple[int, list[dict[str, Any]]]:
    """Selects optimal cluster count using silhouette score across candidate k values."""
    n_samples = X_scaled.shape[0]
    n_unique = int(np.unique(np.round(X_scaled, 6), axis=0).shape[0])
    upper_k = min(max_k, n_samples - 1, n_unique)
    lower_k = max(2, min_k)

    if upper_k < lower_k:
        return 1, []

    curve: list[dict[str, Any]] = []
    best_k = lower_k
    best_sil = -1.0

    for k in range(lower_k, upper_k + 1):
        km = KMeans(n_clusters=k, random_state=int(random_state), n_init=10)
        labels = km.fit_predict(X_scaled)
        if len(set(labels)) < 2:
            continue
        sil = float(silhouette_score(X_scaled, labels))
        db = float(davies_bouldin_score(X_scaled, labels))
        ch = float(calinski_harabasz_score(X_scaled, labels))
        curve.append(
            {
                "k": k,
                "silhouette_score": round(sil, 4),
                "davies_bouldin": round(db, 4),
                "calinski_harabasz": round(ch, 2),
                "inertia": round(float(km.inertia_), 2),
            }
        )
        if sil > best_sil:
            best_sil = sil
            best_k = k

    return best_k, curve


def _compute_cluster_stability(
    X_scaled: np.ndarray,
    k: int,
    base_labels: np.ndarray,
    random_state: int = DEFAULT_SEED,
    n_trials: int = 5,
) -> float:
    """Measures clustering stability via Adjusted Rand Index across subsampled/reseeded runs."""
    if k < 2 or X_scaled.shape[0] < k + 4:
        return 1.0
    rng = np.random.default_rng(int(random_state))
    aris: list[float] = []
    n = X_scaled.shape[0]
    sample_size = max(k + 2, int(round(n * 0.85)))
    for trial in range(n_trials):
        idx = rng.choice(n, size=sample_size, replace=False)
        km_sub = KMeans(n_clusters=k, random_state=int(random_state) + trial + 1, n_init=10)
        sub_labels = km_sub.fit_predict(X_scaled[idx])
        aris.append(float(adjusted_rand_score(base_labels[idx], sub_labels)))
    return round(max(0.0, float(np.mean(aris))) if aris else 1.0, 4)


def _session_day(session: dict[str, Any]) -> str | None:
    events = session.get("events") or []
    for evt in events:
        raw = evt.get("createdAt") or evt.get("created_at")
        if isinstance(raw, str) and len(raw) >= 10:
            return raw[:10]
    return None


def train_clustering_model(
    website_id: str,
    sessions: list[dict[str, Any]],
    *,
    min_k: int = 2,
    max_k: int = 6,
    random_state: int = DEFAULT_SEED,
    min_samples: int | None = None,
    artifacts_root: Path | str | None = None,
    bump_version: bool = True,
) -> dict[str, Any]:
    """Discovers visitor behavioral clusters via K-Means + silhouette selection and 2D PCA."""
    spec = get_model_spec(CLUSTERING)
    required_min = min_samples if min_samples is not None else spec.min_required_samples
    valid_sessions = [s for s in (sessions or []) if s.get("events")]
    sample_count = len(valid_sessions)

    if sample_count < required_min:
        return {
            "status": "insufficient_data",
            "model_type": CLUSTERING,
            "website_id": website_id,
            "sample_count": sample_count,
            "min_required_samples": required_min,
            "recommended_min_samples": spec.recommended_min_samples,
            "message": (
                f"At least {required_min} non-empty sessions are required for K-Means "
                f"behavioral segmentation (currently {sample_count})."
            ),
        }

    with acquire_training_lock(
        website_id,
        artifacts_root=artifacts_root,
        model_type=CLUSTERING,
    ):
        t0 = time.perf_counter()

        X, feature_dicts, transition_baseline, sequence_baseline = extract_feature_matrix(
            valid_sessions
        )
        scaler, X_scaled = fit_scaler(X)

        best_k, silhouette_curve = _select_best_k(
            X_scaled,
            min_k=min_k,
            max_k=max_k,
            random_state=random_state,
        )
        if best_k < 2:
            return {
                "status": "insufficient_data",
                "model_type": CLUSTERING,
                "website_id": website_id,
                "sample_count": sample_count,
                "min_required_samples": required_min,
                "message": "Recorded sessions lack sufficient behavioral variance to form >= 2 distinct clusters.",
            }

        kmeans = KMeans(n_clusters=best_k, random_state=int(random_state), n_init=10)
        cluster_ids = kmeans.fit_predict(X_scaled)

        pca = PCA(n_components=2, random_state=int(random_state))
        coords_2d = pca.fit_transform(X_scaled)
        explained_var = [round(float(v), 4) for v in pca.explained_variance_ratio_]

        final_sil = round(float(silhouette_score(X_scaled, cluster_ids)), 4)
        stability = _compute_cluster_stability(
            X_scaled,
            best_k,
            cluster_ids,
            random_state=random_state,
        )

        baseline_stats = compute_baseline_stats(feature_dicts)
        global_means = np.mean(X, axis=0)
        global_stds = np.std(X, axis=0)

        used_labels: Counter[str] = Counter()
        cluster_profiles: list[dict[str, Any]] = []
        day_cluster_counts: dict[str, Counter[int]] = defaultdict(Counter)

        for idx, session in enumerate(valid_sessions):
            day = _session_day(session)
            if day:
                day_cluster_counts[day][int(cluster_ids[idx])] += 1

        for cid in range(best_k):
            member_mask = cluster_ids == cid
            member_indices = np.where(member_mask)[0]
            size = int(member_indices.shape[0])
            if size == 0:
                continue

            cluster_X = X[member_indices]
            cluster_scaled = X_scaled[member_indices]
            centroid_raw = np.mean(cluster_X, axis=0)
            centroid_scaled = kmeans.cluster_centers_[cid]
            pca_centroid = np.mean(coords_2d[member_indices], axis=0)

            z_map: dict[str, float] = {}
            distinguishing_traits: list[dict[str, Any]] = []
            centroid_features: dict[str, float] = {}

            for f_idx, fname in enumerate(FEATURE_NAMES):
                val = float(centroid_raw[f_idx])
                centroid_features[fname] = round(val, 4)
                std = float(global_stds[f_idx])
                z_val = (val - float(global_means[f_idx])) / std if std > 1e-6 else 0.0
                z_map[fname] = z_val
                if abs(z_val) >= 0.35:
                    distinguishing_traits.append(
                        {
                            "feature": fname,
                            "cluster_mean": round(val, 4),
                            "overall_mean": round(float(global_means[f_idx]), 4),
                            "z_score": round(z_val, 2),
                            "direction": "higher" if z_val > 0 else "lower",
                        }
                    )

            distinguishing_traits.sort(key=lambda item: abs(item["z_score"]), reverse=True)
            base_label, base_desc = _cluster_label_from_z(z_map, cid)
            used_labels[base_label] += 1
            final_label = (
                base_label
                if used_labels[base_label] == 1
                else f"{base_label} #{used_labels[base_label]}"
            )

            # Closest sessions to centroid in scaled space
            dists = np.linalg.norm(cluster_scaled - centroid_scaled, axis=1)
            nearest_order = np.argsort(dists)[:5]
            representative_sessions = [
                {
                    "session_id": valid_sessions[int(member_indices[pos])].get("sessionId")
                    or valid_sessions[int(member_indices[pos])].get("session_id"),
                    "distance": round(float(dists[pos]), 4),
                    "pca_x": round(float(coords_2d[int(member_indices[pos]), 0]), 4),
                    "pca_y": round(float(coords_2d[int(member_indices[pos]), 1]), 4),
                }
                for pos in nearest_order
            ]

            cluster_profiles.append(
                {
                    "cluster_id": int(cid),
                    "label": final_label,
                    "description": base_desc,
                    "size": size,
                    "share_pct": round((size / sample_count) * 100.0, 1),
                    "pca_centroid": {
                        "x": round(float(pca_centroid[0]), 4),
                        "y": round(float(pca_centroid[1]), 4),
                    },
                    "centroid_features": centroid_features,
                    "distinguishing_traits": distinguishing_traits[:4],
                    "representative_sessions": representative_sessions,
                }
            )

        cluster_profiles.sort(key=lambda c: c["size"], reverse=True)
        label_by_cid = {c["cluster_id"]: c["label"] for c in cluster_profiles}

        points = [
            {
                "session_id": valid_sessions[i].get("sessionId")
                or valid_sessions[i].get("session_id"),
                "cluster_id": int(cluster_ids[i]),
                "cluster_label": label_by_cid.get(int(cluster_ids[i]), f"Cluster {cluster_ids[i]}"),
                "pca_x": round(float(coords_2d[i, 0]), 4),
                "pca_y": round(float(coords_2d[i, 1]), 4),
                "features": feature_dicts[i],
            }
            for i in range(sample_count)
        ]

        behavioral_trends = [
            {
                "date": day,
                "total": sum(counts.values()),
                "clusters": {
                    label_by_cid.get(cid, f"Cluster {cid}"): count
                    for cid, count in counts.items()
                },
            }
            for day, counts in sorted(day_cluster_counts.items())
        ]

        duration_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        prev_meta = load_model_metadata(
            website_id,
            artifacts_root=artifacts_root,
            model_type=CLUSTERING,
        )
        prev_ver = (
            prev_meta["version_number"]
            if prev_meta and isinstance(prev_meta.get("version_number"), int)
            else 0
        )
        version_number = (prev_ver + 1) if bump_version else max(1, prev_ver)
        model_version = f"kmeans-v{version_number}"
        trained_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
        is_preliminary = sample_count < spec.recommended_min_samples

        evaluation_metrics = {
            "k": best_k,
            "silhouette_score": final_sil,
            "stability_ari": stability,
            "pca_explained_variance": explained_var,
            "silhouette_curve": silhouette_curve,
        }

        artifact = {
            "model": kmeans,
            "scaler": scaler,
            "pca": pca,
            "model_type": CLUSTERING,
            "model_version": model_version,
            "version_number": version_number,
            "feature_schema_version": FEATURE_SCHEMA_VERSION,
            "feature_names": list(FEATURE_NAMES),
            "transition_baseline": transition_baseline,
            "sequence_baseline": sequence_baseline,
            "baseline_stats": baseline_stats,
            "cluster_profiles": cluster_profiles,
            "label_by_cid": label_by_cid,
            "evaluation_metrics": evaluation_metrics,
            "behavioral_trends": behavioral_trends,
            "trained_at": trained_at,
            "sample_count": sample_count,
            "training_duration_ms": duration_ms,
        }

        metadata = {
            "status": "trained",
            "model_type": CLUSTERING,
            "website_id": website_id,
            "model_version": model_version,
            "version_number": version_number,
            "feature_schema_version": FEATURE_SCHEMA_VERSION,
            "feature_names": list(FEATURE_NAMES),
            "sample_count": sample_count,
            "min_required_samples": required_min,
            "recommended_min_samples": spec.recommended_min_samples,
            "is_preliminary": is_preliminary,
            "preliminary_warning": (
                f"Preliminary clustering trained on {sample_count} sessions; collect >= {spec.recommended_min_samples} for tighter cohorts."
                if is_preliminary
                else None
            ),
            "training_duration_ms": duration_ms,
            "trained_at": trained_at,
            "evaluation_metrics": evaluation_metrics,
            "cluster_count": len(cluster_profiles),
        }

        saved_meta = save_model_artifact_atomic(
            website_id,
            artifact=artifact,
            metadata=metadata,
            artifacts_root=artifacts_root,
            model_type=CLUSTERING,
            record_history=True,
        )

        return {
            **saved_meta,
            "cluster_profiles": cluster_profiles,
            "points": points,
            "behavioral_trends": behavioral_trends,
            "pca_explained_variance": explained_var,
        }


def predict_clusters(
    website_id: str,
    sessions: list[dict[str, Any]],
    *,
    artifacts_root: Path | str | None = None,
) -> dict[str, Any]:
    """Projects sessions onto the trained K-Means clusters and 2D PCA coordinates."""
    artifact = load_model_artifact(
        website_id,
        artifacts_root=artifacts_root,
        model_type=CLUSTERING,
    )
    if artifact is None:
        return {
            "status": "insufficient_data",
            "model_type": CLUSTERING,
            "website_id": website_id,
            "message": "No trained K-Means clustering model found for this website.",
            "assignments": [],
        }

    validate_feature_schema(
        artifact.get("feature_schema_version", ""),
        artifact.get("feature_names", []),
    )

    if not sessions:
        return {
            "status": "ok",
            "model_type": CLUSTERING,
            "website_id": website_id,
            "model_version": artifact["model_version"],
            "cluster_profiles": artifact.get("cluster_profiles", []),
            "evaluation_metrics": artifact.get("evaluation_metrics", {}),
            "behavioral_trends": artifact.get("behavioral_trends", []),
            "inference_latency_ms": 0.0,
            "assignments": [],
        }

    t0 = time.perf_counter()
    kmeans: KMeans = artifact["model"]
    scaler = artifact["scaler"]
    pca: PCA = artifact["pca"]
    label_by_cid: dict[int, str] = artifact.get("label_by_cid") or {}

    X, feature_dicts, _, _ = extract_feature_matrix(
        sessions,
        transition_baseline=artifact.get("transition_baseline") or {},
        sequence_baseline=artifact.get("sequence_baseline") or {},
    )
    X_scaled = transform_with_scaler(scaler, X)
    cids = kmeans.predict(X_scaled)
    coords = pca.transform(X_scaled)
    all_dists = kmeans.transform(X_scaled)

    assignments: list[dict[str, Any]] = []
    for i, session in enumerate(sessions):
        cid = int(cids[i])
        dist = float(all_dists[i, cid])
        assignments.append(
            {
                "session_id": session.get("sessionId") or session.get("session_id"),
                "cluster_id": cid,
                "cluster_label": label_by_cid.get(cid, f"Cluster {cid}"),
                "pca_x": round(float(coords[i, 0]), 4),
                "pca_y": round(float(coords[i, 1]), 4),
                "centroid_distance": round(dist, 4),
                "features": feature_dicts[i],
            }
        )

    latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    return {
        "status": "ok",
        "model_type": CLUSTERING,
        "website_id": website_id,
        "model_version": artifact["model_version"],
        "cluster_profiles": artifact.get("cluster_profiles", []),
        "evaluation_metrics": artifact.get("evaluation_metrics", {}),
        "behavioral_trends": artifact.get("behavioral_trends", []),
        "inference_latency_ms": latency_ms,
        "assignments": assignments,
    }


def evaluate_clustering_benchmark(seed: int = DEFAULT_SEED) -> dict[str, Any]:
    """Evaluates K-Means clustering silhouette score and stability on held-out synthetic sessions."""
    from ml.dataset import generate_synthetic_dataset

    sessions = generate_synthetic_dataset(n_normal=90, n_unusual=18, seed=seed)
    X, _, _, _ = extract_feature_matrix(sessions)
    _, X_scaled = fit_scaler(X)
    best_k, curve = _select_best_k(X_scaled, min_k=2, max_k=6, random_state=seed)
    km = KMeans(n_clusters=best_k, random_state=seed, n_init=10)
    labels = km.fit_predict(X_scaled)
    sil = round(float(silhouette_score(X_scaled, labels)), 4)
    stability = _compute_cluster_stability(X_scaled, best_k, labels, random_state=seed)
    return {
        "benchmark_type": "synthetic_clustering",
        "is_synthetic": True,
        "seed": seed,
        "sample_count": len(sessions),
        "selected_k": best_k,
        "silhouette_score": sil,
        "stability_ari": stability,
        "silhouette_curve": curve,
    }
