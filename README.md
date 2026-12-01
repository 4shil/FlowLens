# FlowLens — Behavioral Web Analytics & Session Anomaly Detection

FlowLens is a BCA final-year academic project built on top of the open-source [Umami](https://umami.is) (`v3.5.0`, MIT License) web analytics platform. It preserves Umami's privacy-first, cookie-less event collection and Next.js/PostgreSQL architecture while adding interactive individual session journey graphs, an aggregated website master navigation graph, and CPU-only Isolation Forest session anomaly detection.

---

## Upstream Attribution vs. Original FlowLens Contributions

| Component | Origin | Description |
| --- | --- | --- |
| Event SDK (`public/script.js`), `/api/send`, `Session` / `WebsiteEvent` storage, Auth & RBAC, Website Management, Settings, Overview Analytics, `@umami/react-zen` UI | **Reused Upstream (Umami `v3.5.0`, MIT)** | Core privacy-first web analytics platform |
| **Individual User Journey Mapping** (`src/lib/journey-engine.ts`, `useJourneyPlayback.ts`, `UserJourneyPage.tsx`, `JourneyGraphView.tsx`, `SessionAnomalyBanner.tsx`) | **Original FlowLens (Phase 2 & 4)** | Chronological event-to-graph reconstruction, loop detection, step-by-step playback, and anomaly banner integration |
| **Aggregated Master Navigation Graph** (`src/lib/master-graph-engine.ts`, `master-graph-insights.ts`, `getNavigationGraph.ts`, `MasterGraphPage.tsx`) | **Original FlowLens (Phase 3 & 4)** | Trace-isolated Directly-Follows Graph (DFG) discovery, transition weights, loop metrics, deterministic insights, and unusual-session filtering |
| **CPU-Only ML Anomaly Detection** (`ml/`, `src/lib/ml-bridge.ts`, `sessionAnomalies.ts`, `SessionAnomaly` table, `AnomaliesPage.tsx`) | **Original FlowLens (Phase 4 & 5)** | 15-feature behavioral extraction, `scikit-learn` `IsolationForest`, atomic per-website model storage, statistical baseline comparison, and synthetic held-out benchmark |
| **E-Commerce Demo & 210-Session Test Generator** (`public/demo-store/index.html`, `scripts/generate-demo-sessions.mjs`, `scripts/demo-seed.ps1`) | **Original FlowLens (Phase 5)** | Self-contained demonstration store connected to `/script.js` and automated Chromium session generator |

---

## Screenshots

![FlowLens Demo Overview](docs/screenshots/phase5-demo-overview.png)
![FlowLens User Journey Graph](docs/screenshots/phase5-user-journey.png)
![FlowLens Master Navigation Graph](docs/screenshots/phase5-master-graph.png)
![FlowLens Anomaly Detection Dashboard](docs/screenshots/phase5-anomalies.png)

---

## Quick Start (Windows 11)

1. See [`INSTALLATION.md`](INSTALLATION.md) for prerequisites (Node.js `>=20.19`, `pnpm 12.3.4`, PostgreSQL `16+`, `uv` + Python `3.12+`) and fresh setup.
2. See [`DEMO_GUIDE.md`](DEMO_GUIDE.md) to seed 210 automated test-browser sessions against the built-in e-commerce demonstration storefront.
3. See [`USER_GUIDE.md`](USER_GUIDE.md), [`ARCHITECTURE.md`](ARCHITECTURE.md), [`EVALUATION.md`](EVALUATION.md), and [`LIMITATIONS.md`](LIMITATIONS.md) for full documentation.

---

## License & Attribution

FlowLens preserves the **MIT License** ([`LICENSE`](LICENSE)) of Umami Software, Inc. All upstream Umami copyrights and attribution notices remain intact.
