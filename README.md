# FlowLens 2.0 — AI-First Behavioural Intelligence & Predictive Web Analytics

FlowLens 2.0 transforms [Umami](https://umami.is) (`v3.5.0`, MIT License) into an AI-first, CPU-only behavioural intelligence platform backed by embedded SQLite (`better-sqlite3`), Next.js App Router, Python `scikit-learn` / `statsmodels`, and an optional OpenAI-compatible External LLM Analyst layer.

---

## Core Architecture: Deterministic ML + Optional External LLM Analyst

Traditional ML and statistical pipelines remain the **source of truth** for every metric and prediction. When configured explicitly under **System -> AI Configuration**, an external OpenAI-compatible LLM (`OpenAI`, `OpenRouter`, `DeepSeek`, or local Ollama/LM Studio/vLLM) interprets, connects, and communicates those actual outputs without fabricating predictions or requiring raw telemetry dumps. When unconfigured or offline, every workflow falls back cleanly to deterministic ML intelligence.

### 1. Six Website-Specific Intelligence Engines (`ml/`)

| Module | Method / Algorithm | Key Capabilities |
| --- | --- | --- |
| **Session Anomaly Detection** | `IsolationForest` (`15` shared features) | Rare path & trigram rarity scoring, loop/burst detection, historical median/p95 comparisons, overlays on Journey & Master Graphs, Explain with AI |
| **Behavioural Segmentation** | `KMeans` + Silhouette `k`-selection + 2D `PCA` | Automatic cohort discovery, interpretable profiles, stability (ARI), interactive PCA scatter plots, cohort Explain with AI |
| **Navigation Prediction** | Laplace-smoothed Markov Chain (`1st` + `2nd`-hop backoff) | Ranked next-page/action probabilities, deviation detection, held-out Top-1/Top-3 accuracy, predictive tree & Journey Graph overlay |
| **UX Friction Detection** | Adaptive percentile statistical scoring | Page- and session-level friction scores using loops, repeats, errors, bursts, and delays; explicitly separates observed indicators from confirmed frustration |
| **Conversion Prediction** | Leakage-free `RandomForestClassifier` | Configurable goals, pre-conversion prefix features, chronological ROC-AUC/Brier calibration, feature importances, bottleneck explanations |
| **Traffic Forecasting** | `Holt-Winters` seasonal exponential smoothing + fallbacks | Hourly/daily forecasts with 80%/95% intervals, deviation alerts ($|z| \ge 2.2$), MAE/RMSE baseline comparisons |

### 2. AI Workspace & Orchestration (`src/lib/ai/`)

- **AI Intelligence Overview (`/websites/<id>`):** On-demand cached AI briefings, Cross-Model Behavioral Insights linking patterns across multiple engines, Behavioral Health index, interactive charts, and inline contextual assistant.
- **Ask FlowLens (`/websites/<id>/ai/ask`):** Conversational streaming workspace with persistent history, session context, read-only validated tool calls across all 11 datasets, clickable citations, and validated AI charts (`line_chart`, `bar_chart`, `scatter_plot`, `cluster_distribution`, `conversion_funnel`, `navigation_graph`, `forecast_comparison`, `anomaly_distribution`, `summary_table`) saveable as Dashboard Studio widgets (`ai_custom_chart`).
- **AI Insight Centre (`/websites/<id>/ai/insights`):** Deduplicated insights separating **Measured Facts**, **ML Model Predictions**, and **AI / Analytical Interpretation**, with severity/confidence badges and persistent bookmark/dismiss workflows.
- **Contextual "Explain with AI":** Embedded directly across Anomaly Explorer, User Journey Anomaly Banner, Behavioural Clusters, Journey Predictor, UX Friction, Conversion Intelligence, Traffic Forecasting, and Model Management.

---

## Navigation Hierarchy

- **AI Workspace:** AI Intelligence Overview, Ask FlowLens, Insight Centre
- **Machine Learning:** Anomaly Explorer, Behavioural Clusters, Journey Predictor, UX Friction, Conversion Intelligence, Traffic Forecasting
- **Analytics:** Traffic Overview, Real-Time Analytics, Visitor Map, Session Explorer, Master Navigation Graph, Funnels, Reports
- **System:** Dashboard Studio (`28` widgets incl. saved AI charts), Model Management, AI Configuration, Website Management, Settings

---

## Documentation Index (Windows 11 Native)

- [`INSTALLATION.md`](INSTALLATION.md) — Node.js `>=20.19`, `pnpm 12.3.4`, SQLite Prisma migrations, and `uv` Python `.venv`
- [`ARCHITECTURE.md`](ARCHITECTURE.md) — Unified DB schema, Python ML bridge, OpenAI-compatible orchestrator, and security boundaries
- [`USER_GUIDE.md`](USER_GUIDE.md) — AI Workspace, ML modules, AI Configuration, Insight Centre, and Dashboard Studio
- [`DEMO_GUIDE.md`](DEMO_GUIDE.md) — Demo storefront, 10 Playwright scenarios, and historical forecasting simulation
- [`EVALUATION.md`](EVALUATION.md) — Synthetic benchmark metrics across all 6 ML engines vs automated test-browser vs human traffic
- [`LIMITATIONS.md`](LIMITATIONS.md) — Data sufficiency floors, LLM safeguards, friction caveats, and platform constraints

---

## License & Attribution

FlowLens preserves the **MIT License** ([`LICENSE`](LICENSE)) of Umami Software, Inc. All upstream Umami copyrights and attribution notices remain intact.
