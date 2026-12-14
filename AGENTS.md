# AGENTS.md — FlowLens Engineering Guidelines

## 1. Environment & Tooling (Windows 11 Native)
- **OS & Shell:** Windows 11 with PowerShell. Avoid WSL-only or Linux-only shell commands.
- **Node.js & Package Manager:** Node.js `>=20.19` and `pnpm 12.3.4` (as specified in `package.json`).
- **Database:** Local PostgreSQL `16+` configured via `.env` (`DATABASE_URL`).
- **Python ML (Phase 3+):** Managed via `uv` (`.venv`), CPU-only `scikit-learn` + `numpy`. Never require GPU/CUDA.

## 2. Architectural & Design Guardrails
- **Preserve Umami:** Keep Umami's Next.js App Router structure, Prisma schema conventions, and `@umami/react-zen` design system.
- **Reuse First:** Reuse existing queries (`getSessionActivity`, `getWebsiteSession`, `getJourney`), hooks (`useSessionActivityQuery`, `useWebsiteSessionQuery`), and permission helpers (`canViewWebsiteSection`).
- **No Unnecessary Complexity:** No microservices, Docker-only runtime dependencies, or architectural rewrites.
- **Privacy & Licensing:** Preserve MIT License and upstream Umami attribution. Keep tracking anonymous and cookie-less; never capture PII or sensitive form inputs.

## 3. Execution & Verification Rules
- **Single Primary Agent:** Execute work directly in the primary agent without spawning subagents.
- **Git & PR Workflow (Phase 1+):**
  - Use one branch and one merge-commit PR per phase (`--merge`, never squash).
  - Use granular, meaningful Conventional Commits (`feat(...)`, `fix(...)`, `test(...)`, `docs(...)`, `perf(...)`, etc.) with actual author and committer timestamps.
  - Never manufacture changes or empty commits to meet daily commit targets; report actual daily commit counts and any shortfall.
  - Never bypass branch protection, failed checks, or unresolved merge conflicts; never push to upstream `umami-software/umami.git`.
- **Honest Reporting:** Never fabricate test results, build outputs, or runtime checks. Report exact commands and observed outcomes.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
