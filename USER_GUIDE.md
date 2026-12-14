# FlowLens 2.0 — User Guide

FlowLens 2.0 is organized around an **AI Workspace** grounded in six CPU-only machine learning engines, traditional web analytics, and customizable Dashboard Studio reporting.

---

## 1. AI Workspace

- **AI Intelligence Overview (`/websites/<id>` / `/websites/<id>/intelligence`):**
  - Displays an **AI Website Intelligence Briefing** (cached for 6 hours, refreshable on demand, falling back cleanly to deterministic ML synthesis when no external LLM is configured).
  - Surfaces **Cross-Model Behavioral Insights** linking co-occurring anomalies, friction loops, conversion drops, and forecast deviations without overclaiming causation.
  - Includes **Behavioral Health Score** (`/100`), prioritized **Explainable Findings**, interactive **PCA Clusters**, **Predictive Navigation Tree**, **Traffic Forecast**, and an inline **Contextual AI Analyst**.
- **Ask FlowLens (`/websites/<id>/ai/ask`):**
  - Streaming conversational analytics assistant with persistent thread history and optional session context scoping.
  - Uses 11 validated read-only tools across analytics and ML snapshots, renders up to 9 safe visualization types (`line_chart`, `bar_chart`, `scatter_plot`, `cluster_distribution`, `conversion_funnel`, `navigation_graph`, `forecast_comparison`, `anomaly_distribution`, `summary_table`), supports **Save to Studio**, and cites direct links to analytics pages.
- **Insight Centre (`/websites/<id>/ai/insights`):**
  - Deduplicated findings feed explicitly separating **Measured Facts**, **ML Model Predictions**, and **AI / Analytical Interpretation**.
  - Filter by severity or status (`Active`, `Bookmarked`, `Dismissed`) and take one-click **Explain with AI**, Bookmark, or Dismiss actions.

---

## 2. Machine Learning Engines

Each module below retains full standalone functionality without an external LLM and adds contextual **Explain with AI** buttons:
- **Anomaly Explorer (`/websites/<id>/anomalies`):** Isolation Forest training/evaluation, score histogram, pattern breakdown, historical baseline comparisons, and User Journey overlays.
- **Behavioural Clusters (`/websites/<id>/intelligence/clusters`):** Silhouette-selected K-Means + interactive 2D PCA scatter and member session exploration.
- **Journey Predictor (`/websites/<id>/intelligence/predictor`):** Markov Chain transition probabilities, Top-1/Top-3 accuracy, deviation detection, and predicted next-step overlays on User Journey.
- **UX Friction (`/websites/<id>/intelligence/friction`):** Page & session friction scoring from loops, repeats, errors, bursts, and delays (separating observed indicators from confirmed user frustration).
- **Conversion Intelligence (`/websites/<id>/intelligence/conversion`):** Goal setup + leakage-free Random Forest propensity scoring, calibration, and feature importances.
- **Traffic Forecasting (`/websites/<id>/intelligence/forecasting`):** Hourly/daily Holt-Winters forecasts with 80%/95% intervals, deviation alerts, and seasonal fallbacks.

---

## 3. Analytics & System

- **Analytics:** **Traffic Overview**, **Real-Time Analytics**, **Visitor Map**, **Session Explorer** (with step-by-step playback & anomaly explanation banner), **Master Navigation Graph**, **Funnels**, and **Reports**.
- **System:** **Dashboard Studio** (`28` widgets including `ai_custom_chart` saved from Ask FlowLens), **Model Management** (`/websites/<id>/intelligence/models`), **AI Configuration** (`/settings/ai`), **Website Management**, and **Settings**.
