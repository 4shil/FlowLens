# FlowLens — Session Handoff

## Current Environment
- **Workspace:** `C:\Users\ashil\AI-Projects\WebAL` (GitHub remote `origin`: `https://github.com/4shil/FlowLens.git`, `upstream`: `https://github.com/umami-software/umami.git`)
- **Active Branch:** `main` (synced with `origin/main` at PR #1 merge)
- **Database:** PostgreSQL `16.6` (`%LOCALAPPDATA%\PostgreSQL\16`) running on `127.0.0.1:5432` (`flowlens` DB, 27 Prisma migrations applied)
- **App Server:** Next.js standalone server on `http://localhost:3000`

## Next Step (Phase 2)
1. Sync `main` and create `phase/02-journey-graphs`.
2. Install `@xyflow/react`.
3. Implement chronological session event-to-graph transformer + unit tests and integrate into `SessionProfile.tsx` and `/websites/[websiteId]/user-journey`.
4. Implement `getNavigationGraph` SQL query + `/api/websites/[websiteId]/journeys/graph` + `/websites/[websiteId]/master-graph` React Flow view.
