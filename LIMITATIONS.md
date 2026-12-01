# FlowLens — Known Limitations & Scope Boundaries

1. **Automated Test-Browser vs. Human Traffic:** Real-world validation used 210 Playwright Chromium automated test-browser sessions against `public/demo-store/index.html` (`FlowLens-TestBrowser/1.0`) rather than live production human visitors.
2. **Minimum & Preliminary Sample Thresholds:** Isolation Forest enforces `MIN_TRAINING_SAMPLES = 15`. Models trained on `15–49` sessions are flagged as **preliminary** (`is_preliminary = true`) because false-positive rates are higher at `n = 15` (`5.0%` FPR in synthetic sweep) compared to `n >= 50` (`0.0%` FPR).
3. **Rare-Sequence Sensitivity:** In independent synthetic scenario evaluation, `rare_sequence` achieved `40%` (`4/10`) accuracy because rare page transitions with normal dwell times overlap with legitimate exploratory browsing.
4. **In-App Demo Store Routing:** `public/demo-store/index.html` uses client-side `history.pushState` from `/demo-store/index.html`; refreshing directly on a deep sub-path such as `/demo-store/catalog` without starting at `/demo-store/index.html` is not rewritten by Next.js static `public/` serving.
5. **Pre-Existing Upstream Test:** Running the full repository Vitest suite includes 1 pre-existing upstream timezone test failure in `src/lib/date.test.ts`, unrelated to FlowLens changes.
6. **Single-Host CPU-Only Execution:** Designed for local/academic single-node PostgreSQL + CPU-only `scikit-learn` (`n_jobs=1`), not distributed multi-worker streaming.
