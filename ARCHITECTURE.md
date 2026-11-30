# FlowLens — System Architecture & Integration Design

## 1. Existing Umami Architecture (v3.5.0)
- **Framework:** Next.js `16.4.5` (App Router + Turbopack), React `19.3.1`, TypeScript.
- **UI & Design System:** `@umami/react-zen` (`^0.255.0`), `@tanstack/react-query` (`^5.104.1`), `chart.js` (`^4.5.1`), `lucide-react`.
- **Database & ORM:** PostgreSQL with Prisma (`^7.10.0`, `@prisma/adapter-pg`). Core tables in `prisma/schema.prisma`:
  - `user` (`User`) — authentication and roles
  - `website` (`Website`) — registered sites and domains
  - `session` (`Session`) — anonymous visitor metadata (`browser`, `os`, `device`, `country`, `distinct_id`)
  - `website_event` (`WebsiteEvent`) — pageviews (`event_type = 1`) and custom events (`event_type = 2`) linked by `website_id`, `session_id`, `visit_id`, `url_path`, `event_name`, `created_at`
  - `event_data` / `session_data` — optional structured properties
- **Event Collection & Session Resolution:**
  - Browser tracker (`src/tracker/index.ts`, built to `public/script.js` via Rollup) sends payloads to `POST /api/send` (`src/app/api/send/route.ts`).
  - `resolveIdentifiedSession` (`src/lib/collection-session.ts`) computes deterministic, privacy-preserving `sessionId` and `visitId` hashes without cookies.
- **Existing Reusable Queries & UI:**
  - `src/queries/sql/sessions/getWebsiteSession.ts` & `getSessionActivity.ts` — fetch session summary and up to 500 chronological events.
  - `src/queries/sql/journeys/getJourney.ts` & `src/app/api/websites/[websiteId]/journeys/route.ts` — aggregate multi-step `visit_id` sequences.
  - `src/app/(main)/websites/[websiteId]/sessions/SessionProfile.tsx` & `SessionActivity.tsx` — tabbed session detail view.
  - `src/app/(main)/websites/[websiteId]/(reports)/journeys/Journey.tsx` — existing column-based journey report.

## 2. Minimal Integration Approach

### 2.1 React Flow (`@xyflow/react`)
- **Dependency:** Add `@xyflow/react` to `package.json` (no extra graph/layout frameworks unless needed; simple deterministic layered/grid coordinates can be computed in TypeScript).
- **Individual Session Journey Graph:**
  - Reuse `useSessionActivityQuery` inside a new tab (`Journey Graph`) in `SessionProfile.tsx`.
  - Transform the chronological `WebsiteEvent[]` array into React Flow `Node[]` (one node per step or deduplicated page with step badges) and `Edge[]` (showing transition order and time delta `Δt` between consecutive events).
- **Aggregated Website Navigation Graph:**
  - Add a new SQL query in `src/queries/sql/journeys/` (e.g., `getNavigationGraph.ts`) that computes `(source_path, target_path, transition_count)` pairs across `visit_id` partitions in `website_event`.
  - Expose via `GET /api/websites/[websiteId]/journeys/graph` (reusing `canViewWebsiteSection` and `getQueryFilters`).
  - Render in `(reports)/journeys/` using `@xyflow/react` styled with `@umami/react-zen` theme tokens.

### 2.2 CPU-Only Scikit-learn Isolation Forest
- **Runtime:** Python 3.12+ managed via `uv` in a local `.venv` with `scikit-learn` and `numpy` (CPU-only, no PyTorch/GPU).
- **Script (`ml/anomaly_detector.py`):**
  - Accepts anonymous session feature vectors as JSON via `stdin` and outputs anomaly predictions (`is_anomaly`, `anomaly_score`, `reason_tags`) to `stdout`.
  - Features per session (derived strictly from `session` + `website_event` aggregates):
    1. `views` (pageviews count)
    2. `events` (custom events count)
    3. `visits` (distinct `visit_id` count)
    4. `totaltime` (session duration in seconds)
    5. `unique_paths` (distinct `url_path` count)
    6. `events_per_minute` (activity rate)
- **Next.js Bridge:**
  - A lightweight API route (`POST /api/websites/[websiteId]/sessions/anomalies`) queries aggregated session features from PostgreSQL via Prisma, invokes `ml/anomaly_detector.py` via `child_process.execFile`, and returns the scored sessions to the UI.
  - No background daemon, message queue, or external ML microservice is required.

## 3. Phase 1 Integration Points (Prepared Routes & Components)
- **Website Navigation Hook (`src/components/hooks/useWebsiteNavItems.tsx`):** Exposes `User Journey`, `Master Graph`, `Anomaly Detection`, and `Settings` alongside existing Umami sections.
- **Global Navigation (`src/app/(main)/SideNav.tsx`, `src/app/(main)/MobileNav.tsx`):** Displays FlowLens branding and links `Dashboard`, `Boards`, `Websites`, `Links`, `Pixels`, and `Settings`.
- **Placeholder Routes:**
  - `/websites/[websiteId]/user-journey` → hooks into `getSessionActivity` & `useSessionActivityQuery` for Phase 2 React Flow rendering.
  - `/websites/[websiteId]/master-graph` → hooks into `website_event` transition aggregation for Phase 2 site-wide React Flow graph.
  - `/websites/[websiteId]/anomalies` → hooks into `getWebsiteSessions` + CPU-only `ml/anomaly_detector.py` for Phase 3 Isolation Forest scoring.
