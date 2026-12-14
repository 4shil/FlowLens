# FlowLens 2.0 — System Architecture

FlowLens 2.0 extends Umami (`v3.5.0`, MIT) with a unified CPU-only Python ML pipeline and an OpenAI-compatible AI orchestration layer over embedded SQLite (`better-sqlite3`).

## High-Level Architecture

```mermaid
flowchart LR
  Browser["Tracked Browser / Demo Store (/script.js)"] -->|POST /api/send| Ingest["Umami Event Ingestion API"]
  Ingest --> DB[("SQLite via Prisma (Analytics + ML + AI Workspace Tables)")]
  DB --> MLEngines["6 CPU-Only Python Engines (ml/cli.py)"]
  MLEngines -->|Atomic joblib + JSON| Store["ml/artifacts/<websiteId>/<modelType>/"]
  DB --> Tools["11 Read-Only Validated AI Tools (src/lib/ai/tools.ts)"]
  MLEngines --> Tools
  Tools --> Orchestrator["AI Orchestrator & Briefing Synthesizer (src/lib/ai/)"]
  Orchestrator <-->|Encrypted API Key · Bounded Telemetry| LLM["External OpenAI-Compatible Provider (Optional)"]
  Orchestrator --> UI["AI Overview, Ask FlowLens, Insight Centre, Studio, 6 ML Pages"]
```

## Database Schema Extensions (`prisma/schema.prisma`)

- **ML Infrastructure (`20261209092504_add_unified_ml_intelligence`):** `SessionAnomaly`, `MlModelState`, `MlJob`, `MlPredictionSnapshot`, `MlSessionProfile`, `MlConversionGoal`.
- **AI Workspace & Caching (`20261209121819_add_ai_workspace`):**
  - `AiConversation` & `AiMessage`: Persistent conversation threads storing sanitized tool calls, validated visualizations (`ai_custom_chart`), clickable citations, and token usage.
  - `AiBriefingCache`: Version- and date-scoped executive briefing cache (`6h` TTL) preventing redundant LLM calls.
  - `AiInsightState`: Per-website finding bookmark / dismiss / restore state.
  - `AiUsageLedger`: Request latency, token counts, and estimated USD cost ledger powering daily request/token budgets.
  - `AppSetting` (`flowlens.ai.config`): Stores external AI provider preferences with API keys encrypted via `AES-256-GCM` (`src/lib/crypto.ts` + `APP_SECRET`).

## Security, Privacy & Reliability Controls

- **Zero Credential Exposure:** API keys are encrypted at rest, never returned in API responses (`hasApiKey` + `maskedApiKey` only), and scrubbed from all provider errors/logs (`scrubSensitiveStrings`).
- **Prompt Injection Defense (`src/lib/ai/sanitize.ts`):** Tracked page URLs, event names, and observations are stripped of control sequences/tag escapes, length-capped, scrubbed of accidental PII/credential keys, and wrapped inside `<untrusted_telemetry_data>` boundaries.
- **Read-Only Tool Isolation:** All 11 structured tools validate arguments with `zod`, check `canViewWebsite` + `canViewWebsiteSection`, and return bounded aggregates/top rows rather than database dumps or shell/code execution.
- **Validated Visualizations (`src/lib/ai/visualization-schema.ts`):** Only 9 allowlisted chart types render via React components; malformed or arbitrary code/SVG specs are discarded cleanly.
- **Deterministic Fallback:** When external AI is disabled, misconfigured, rate-limited, or unreachable, all dashboards, briefings, Insights, Ask FlowLens, and Explain-with-AI panels operate deterministically from FlowLens's 6 ML models.
