from pathlib import Path

from ml.cli import handle_command
from ml.clustering import (
    evaluate_clustering_benchmark,
    predict_clusters,
    train_clustering_model,
)
from ml.dataset import generate_synthetic_dataset


def test_clustering_insufficient_data(tmp_path: Path):
    small = generate_synthetic_dataset(n_normal=8, n_unusual=2, seed=42)
    res = train_clustering_model("site-small", small, artifacts_root=tmp_path)
    assert res["status"] == "insufficient_data"

    pred = predict_clusters("site-small", small, artifacts_root=tmp_path)
    assert pred["status"] == "insufficient_data"


def test_clustering_training_pca_and_prediction(tmp_path: Path):
    data = generate_synthetic_dataset(n_normal=48, n_unusual=12, seed=42)
    trained = train_clustering_model("site-clust", data, artifacts_root=tmp_path)

    assert trained["status"] == "trained"
    assert trained["model_version"] == "kmeans-v1"
    assert 2 <= trained["cluster_count"] <= 6
    assert len(trained["points"]) == len(data)
    assert len(trained["pca_explained_variance"]) == 2
    assert trained["evaluation_metrics"]["silhouette_score"] > 0.1
    assert 0.0 <= trained["evaluation_metrics"]["stability_ari"] <= 1.0

    for prof in trained["cluster_profiles"]:
        assert prof["label"]
        assert prof["size"] > 0
        assert len(prof["representative_sessions"]) >= 1

    pred = predict_clusters("site-clust", data[:10], artifacts_root=tmp_path)
    assert pred["status"] == "ok"
    assert len(pred["assignments"]) == 10
    for item in pred["assignments"]:
        assert isinstance(item["pca_x"], float)
        assert isinstance(item["pca_y"], float)
        assert item["cluster_label"]


def test_clustering_benchmark_and_cli():
    bench = evaluate_clustering_benchmark()
    assert bench["is_synthetic"] is True
    assert bench["selected_k"] >= 2
    assert bench["silhouette_score"] > 0.1

    cli_res = handle_command({"modelType": "clustering", "action": "evaluate"})
    assert cli_res["benchmark_type"] == "synthetic_clustering"
