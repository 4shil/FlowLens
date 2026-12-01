# FlowLens — Development Roadmap

## Phase 0: Foundation & Baseline Verification (Sep 4–7, 2026)
- [x] Clone upstream Umami (`v3.5.0`) into `FlowLens` (`4shil/FlowLens`) on branch `phase-0`.
- [x] Inspect repository architecture, Prisma schema, event collection, session queries, and UI components.
- [x] Configure Windows local environment (Node.js, `pnpm 12.3.4`, PostgreSQL 16).
- [x] Build and run stock Umami locally; verify login, website registration, and `/api/send` event collection.
- [x] Author `PRD.md`, `ARCHITECTURE.md`, `ROADMAP.md`, and `AGENTS.md`.
- [x] Commit Phase 0 documentation locally.

## Phase 1: Branding, Navigation & Integration Placeholders (Sep 8–11, 2026)
- [x] Rename visible application to FlowLens (Logo, favicon, login, metadata).
- [x] Add FlowLens navigation items (`User Journey`, `Master Graph`, `Anomaly Detection`, `Settings`).
- [x] Create reusable `FeaturePlaceholder` component and placeholder pages.
- [x] Verify tests, build, and PR lifecycle (PR #1 merged into `main`).

## Phase 2: Interactive User Journey Mapping (Sep 12–21, 2026)
- [x] Install `@xyflow/react` for React Flow visualization.
- [x] Build chronological session event-to-graph reconstruction engine (`src/lib/journey-engine.ts`) with duration metrics, cycle/loop detection, and sensitive query parameter sanitization.
- [x] Add playback hook (`useJourneyPlayback.ts`) with play, pause, step forward/backward, timeline scrubbing, and 0.5x/1x/2x speed controls.
- [x] Build custom `JourneyNode` with color roles (Entry, Page, Event, Loop, Last, Error) and Obsidian-inspired slate theme.
- [x] Implement `JourneyStatsCard` and floating `NodeDetailPanel` for inspecting step details.
- [x] Implement `UserJourneyPage` with searchable Session Explorer, date range controls, and active session graph view.
- [x] Integrate interactive Journey Graph tab into `SessionProfile.tsx`.
- [x] Verify all 23 unit tests pass, type-checking passes with 0 errors, Biome passes with 0 diagnostics, and Next.js production build passes.
- [x] Merge PR #2 into `main` and delete phase branch.

## Phase 3: Aggregated Website Navigation Graph / Master Graph (Sep 22–29, 2026)
- [x] Implement Directly-Follows Graph (DFG) aggregation engine (`src/lib/master-graph-engine.ts`) with trace isolation (`sessionId::visitId`), URL sanitization, duration metrics, loop detection, visual scaling, and layered layout.
- [x] Implement deterministic statistical insights engine (`src/lib/master-graph-insights.ts`) with evidence-backed non-speculative findings.
- [x] Implement bounded SQL query (`src/queries/sql/journeys/getNavigationGraph.ts`), secured `/api/websites/[websiteId]/journeys/master-graph` route, and OpenAPI contract (`getWebsiteMasterGraph`).
- [x] Build interactive Master Graph visualization on `/websites/[websiteId]/master-graph` with custom nodes/edges, search, fullscreen, simplified view, filter controls, node/edge inspection drawers linked to Phase 2 User Journey Explorer, and lightweight polling.
- [x] Verify all Phase 3 unit/API/UI tests, production build, and live Playwright Chromium UI flow.
- [x] Merge PR #3 into `main` and delete phase branch.

## Phase 4: CPU-Only ML Session Anomaly Detection (Sep 30–Oct 7, 2026)
- [x] Initialize Python environment with `scikit-learn` and `numpy` (CPU-only via `uv`).
- [x] Implement `ml/` pipeline (`features.py`, `dataset.py`, `model_store.py`, `insights.py`, `train.py`, `predict.py`, `evaluate.py`, `cli.py`) using `IsolationForest` on 15 anonymous session behavioral features + 9 unit tests.
- [x] Add `SessionAnomaly` schema, Node-to-Python bridge, secured `/anomalies` API endpoints, Anomaly Detection dashboard, and User Journey / Master Graph anomaly integrations.
- [x] Verify Python tests, Vitest suites, production build, and live PostgreSQL + Playwright flow; merge PR #4 into `main`.

## Phase 5: Final Stabilization, Real-World Validation & Release (Oct 8–13, 2026)
- [x] Harden ML reliability with preliminary-model warnings (`< 50` sessions), sample-size sweep (`15–200`), and independent scenario evaluation.
- [x] Build e-commerce demonstration storefront (`public/demo-store/index.html`) and generate 210 automated test-browser sessions through `/script.js`.
- [x] Optimize Node metadata status lookup, verify desktop + mobile UI, audit security/RBAC, and measure latency benchmarks.
- [x] Complete academic & deployment documentation (`README.md`, `INSTALLATION.md`, `DEMO_GUIDE.md`, `USER_GUIDE.md`, `ARCHITECTURE.md`, `EVALUATION.md`, `LIMITATIONS.md`, `PHASE_5_REPORT.md`), merge PR #5, and tag `v1.0.0`.

## Phase 6: Dashboard Studio, Templates & Premium UI Upgrade
- [x] **Phase 6.1:** Premium UI shell, light/dark SaaS design tokens, skeleton/empty/error states, keyboard skip-link, and reduced-motion support (PR #6 merged into `main`).
- [x] **Phase 6.2:** Widget engine and responsive bento dashboard layout system (`PR #7` merged into `main`).
- [x] **Phase 6.3:** Predefined template dashboards (`PR #8` merged into `main`).
- [x] **Phase 6.4:** Dashboard Studio customization, JSON import/export, and persistence (`PR #9` merged into `main`).
- [x] **Phase 6.5:** Final Phase 6 testing, polish, and `v1.1.0` release (`PR #10` merged into `main`).
- [x] **Phase 6.6:** Curated templates (`Overview`, `User Flow`, `Visitor Intelligence`, `Behavior Analytics`, `Global Audience`, `ML Intelligence`, `Live Monitor`), interactive World Map & User Flow Sankey centerpieces, and clean view-first UX (`PR #11` merged into `main`).
