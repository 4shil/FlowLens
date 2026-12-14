# FlowLens 2.0 — Evaluation & Performance Benchmarks

All FlowLens 2.0 metrics below distinguish strictly among three data sources:
1. **Synthetic Scenarios (`ml/evaluate.py` / `action: "evaluate_all"`):** Reproducible algorithmic session and time-series benchmarks executed directly in CPU-only Python (`Python 3.14.9`, `scikit-learn 1.9.1`, `numpy 2.5.5`, `pandas 2.3.3`, `statsmodels 0.15.0`) on the Windows 11 host (`seed = 42`).
2. **Automated Test-Browser Traffic (`scripts/generate-demo-sessions.mjs`):** Scripted headless Playwright Chromium runs (`FlowLens-TestBrowser/1.0`) exercising `/demo-store` through `/script.js` -> `/api/send`. Realistic DOM & network latencies, but scripted behavioral paths.
3. **Real Human Traffic:** Genuine live website visitors (not bundled with the local repository). Site-specific human validation is required before making production accuracy guarantees.

---

## 1. Unified Synthetic Model Suite (`evaluate_all`, `seed = 42`)

Executed via:
```powershell
'{"action":"evaluate_all","seed":42}' | .venv\Scripts\python.exe -m ml.cli
```

### 1.1 Session Anomaly Detection (`IsolationForest` vs Statistical `p95 >= 2` Baseline)
- **Split:** `110` training sessions, `80` disjoint held-out test sessions (`60` normal, `20` unusual).
- **Isolation Forest:** Precision `1.0000`, Recall `0.9000`, F1 `0.9474`, ROC-AUC `1.0000`, FPR `0.0000` (`TN=60, FP=0, FN=2, TP=18`), Training `117.14 ms`, Inference (`80` sessions) `18.57 ms`, Artifact `103,990` bytes.
- **Statistical Baseline (`p95 >= 2`):** Precision `1.0000`, Recall `0.8500`, F1 `0.9189`, ROC-AUC `0.9950`, FPR `0.0000`, Inference `9.15 ms`.

### 1.2 Behavioural Segmentation (`KMeans` + Silhouette + `PCA`)
- **Dataset:** `108` synthetic sessions (`90` normal, `18` unusual).
- **Selected Clusters (`k = 6` via Silhouette scan `k=2..6`):** Silhouette Score `0.8316`, Cluster Stability (ARI across random seeds) `0.9983`.
- **Silhouette Sweep:** `k=2` (`0.7915`), `k=3` (`0.7462`), `k=4` (`0.7832`), `k=5` (`0.8094`), `k=6` (`0.8316`, Davies-Bouldin `0.4017`, Calinski-Harabasz `180.96`).

### 1.3 Navigation Prediction (Laplace-Smoothed Markov Chain + 2-Hop Backoff)
- **Dataset:** `115` synthetic sessions (`23` held-out sessions, `123` evaluated held-out transitions).
- **Held-Out Accuracy:** Top-1 Accuracy `0.5366` (`53.66%`), Top-3 Accuracy `0.6504` (`65.04%`), Mean Reciprocal Rank (`MRR`) `0.5966`.

### 1.4 UX Friction Detection (Adaptive Percentile Scoring)
- **Split:** `46` calibration sessions (`40` normal, `6` unusual) and `48` held-out test sessions (`threshold_score = 30.0`, `extremely_long_session` treated as ambiguous/non-friction `0`).
- **Held-Out Scenario Performance:** Precision `1.0000`, Recall `1.0000`, F1 `1.0000`, ROC-AUC `1.0000`.
- *Note:* These metrics measure detection of synthetic high-friction patterns (`navigation loops`, `repeats`, `rapid interactions`, `recorded errors`), not self-reported human frustration.

### 1.5 Conversion Prediction (`RandomForestClassifier`, Leakage-Free)
- **Split:** `135` synthetic sessions, chronological split (`101` train / `34` test, `conversion_rate = 0.1481`), target goal `purchase-complete`, strict pre-conversion prefix truncation prior to feature extraction.
- **Held-Out Metrics:** ROC-AUC `0.9140`, Brier Score `0.1157`, Precision `0.4000`, Recall `0.6667`, F1 `0.5000`.
- **Calibration Bins (`test`):** `0-20%` (mean pred `0.0621`, empirical `0.0`, `n=14`), `20-40%` (`0.3429` vs `0.0`, `n=9`), `40-60%` (`0.4810` vs `0.125`, `n=8`), `60-80%` (`0.7261` vs `0.6667`, `n=3`).

### 1.6 Traffic Forecasting (`Holt-Winters` Exponential Smoothing vs Baselines)
- **Dataset:** `42` synthetic daily points (weekly `period = 7` seasonality + upward trend + Gaussian noise), `7`-day holdout evaluation using `holt_winters_seasonal(period=7)`.
- **Forecast Error vs Naive Baselines:** Holt-Winters MAE `4.610` / RMSE `5.317` vs Naive (last-value) MAE `30.373` / RMSE `36.080` and Seasonal Naive MAE `11.613` (`beats_naive_mae: true`, residual std `4.607`).

---

## 2. Historical Validation Reference (Prior PostgreSQL Build)

The initial `210`-session Playwright test-browser validation on the pre-2.0 PostgreSQL build observed `210/210` completed Chromium sessions (`1,118` pageviews), Isolation Forest `iforest-v1` training in `99.11 ms`, artifact size `336,227` bytes, inference latency `24.51 ms`, `POST /api/send` mean latency `11.99 ms` (`p95 = 28.94 ms`), and Master Graph generation mean `77.73 ms` (`p95 = 145.95 ms`). Those measurements apply to the historical PostgreSQL + anomaly-only baseline; Section 1 above reports fresh FlowLens 2.0 measurements on the SQLite + unified 6-model build.

---

## 3. Automated Test Coverage

- **Python ML Suite (`ml/tests`):** `33` unit and synthetic benchmark tests covering feature extraction, trigram rarity diagnostics, sufficiency & health monitoring, K-Means/PCA clustering, Markov navigation prediction, UX friction scoring, conversion leakage prevention, Holt-Winters fallback & forecasting, atomic locking, and `evaluate_all`.
- **Node/TypeScript & React UI Suite (`vitest`):** Unit tests for `intelligence-insights.ts`, all 6 ML REST API routes (`/api/websites/[websiteId]/ml/*`, `/anomalies`), Studio widget registry (`24` widgets) & templates, reorganized sidebar navigation hook, interactive intelligence components & pages, and scenario planner validation.
