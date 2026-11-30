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
- [ ] Implement multi-session transition aggregation query (`getNavigationGraph.ts`) to compute weighted directed transitions.
- [ ] Add `/api/websites/[websiteId]/journeys/master-graph` route with authentication and filtering.
- [ ] Build interactive Master Graph visualization on `/websites/[websiteId]/master-graph` with node clustering, edge weights, and threshold pruning.
- [ ] Add unit tests and verify production build.

## Phase 4: CPU-Only ML Session Anomaly Detection (Sep 30–Oct 7, 2026)
- [ ] Initialize Python environment with `scikit-learn` and `numpy` (CPU-only).
- [ ] Implement `ml/anomaly_detector.py` using `IsolationForest` on anonymous session behavioral features + unit tests.
- [ ] Add anomaly scoring endpoints and surface anomaly badges in `SessionsTable.tsx` and `SessionProfile.tsx`.

## Phase 5: Automated Behavioral Insights & Final Evaluation (Oct 8–13, 2026)
- [ ] Generate deterministic behavioral insights from top navigation paths, drop-off nodes, and Isolation Forest anomaly summaries.
- [ ] Display insights summary card in Overview / Journeys UI.
- [ ] Complete full academic project documentation, test evaluation report, and final polish.
