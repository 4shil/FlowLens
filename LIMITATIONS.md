# FlowLens 2.0 — Known Limitations & Scope Boundaries

1. **External LLM Is Optional & Interpretive Only:**
   External OpenAI-compatible LLMs (`OpenAI`, `OpenRouter`, `DeepSeek`, local inference) interpret and summarize outputs from the six local ML engines; they do not train models, query raw SQL directly, or invent unsupported metrics. When disabled, unconfigured, or over budget, FlowLens serves deterministic ML explanations cleanly.
2. **Synthetic & Automated-Browser Evaluation vs. Human Traffic:**
   All accuracy, ROC-AUC, silhouette, top-k, Brier, and MAE/RMSE numbers in [`EVALUATION.md`](EVALUATION.md) come from deterministic synthetic generators (`ml/evaluate.py`) or automated Playwright scripts (`FlowLens-TestBrowser/1.0`). Real production visitor behaviour requires site-specific validation.
3. **Friction Indicators vs. Confirmed Frustration:**
   UX Friction scores quantify *observed behavioural indicators* (loops, repeats, errors, bursts, delays) rather than confirmed user frustration.
4. **Data Sufficiency Thresholds:**
   Minimum sample floors apply (`15` sessions for Anomaly/Friction/Navigation, `20` for Clustering, `30` with both outcomes for Conversion, `14` buckets for Forecasting), with `is_preliminary` warnings below `50`.
5. **Prompt Injection & Payload Boundaries:**
   Telemetry inputs are length-capped, stripped of control chars/markup escapes, and enclosed in `<untrusted_telemetry_data>` tags; visualizations are restricted to 9 Zod-validated chart schemas with zero code/HTML/SVG execution. Extreme multi-step tool chains are capped at 3 tool rounds per turn and bounded by configurable daily request/token budgets.
6. **Local Single-Host Windows 11 Deployment:**
   Uses embedded SQLite (`better-sqlite3`) and CPU-only Python (`n_jobs=1`), UTC date bucketing, and local default-admin mode (not multi-tenant cluster scaling). Direct browser refreshes on deep `/demo-store/*` pushState subpaths are not rewritten by static `public/` serving.
7. **Pre-Existing Upstream Timezone Test:**
   Running the full `vitest` suite on non-UTC hosts (`+05:30` IST) triggers 1 pre-existing upstream timezone test failure in `src/lib/date.test.ts`, unrelated to FlowLens code.
