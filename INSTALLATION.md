# FlowLens 2.0 — Windows 11 Installation & Deployment Guide

This guide covers fresh setup on Windows 11 using native PowerShell (`5.1+`). No WSL, Docker, GPU, or paid AI API is required (external LLM integration is strictly optional).

---

## 1. Prerequisites

- **Node.js:** `20.19+`
- **pnpm:** `12.3.4` (`corepack enable` or `npm install -g pnpm@12.3.4`)
- **SQLite:** Embedded via `better-sqlite3`
- **Python & `uv`:** `uv` package manager (`winget install astral-sh.uv` or `pip install uv`) targeting Python `3.12+`

---

## 2. Environment Configuration

Copy `.env.example` to `.env`:
```powershell
Copy-Item .env.example .env
```

Verify `.env` contains a strong `APP_SECRET` (required for encrypting external AI API keys at rest with AES-256-GCM):
```env
DATABASE_URL="file:./flowlens.db"
APP_SECRET="replace-with-a-random-32-character-secret"
DISABLE_TELEMETRY="1"
```

---

## 3. SQLite Initialization & Prisma Migrations

```powershell
pnpm install
pnpm exec prisma migrate deploy
pnpm run build:db
pnpm run check:db
```

This applies both SQLite migrations (`20261209092504_add_unified_ml_intelligence` and `20261209121819_add_ai_workspace`) and seeds the default local admin row.

---

## 4. Python CPU-Only ML Environment (`uv`)

```powershell
uv venv .venv --python 3.12
uv pip install --python .venv\Scripts\python.exe -r ml\requirements.txt
.venv\Scripts\python.exe -m pytest ml\tests -v
```

---

## 5. Startup & Optional External AI Provider Setup

```powershell
pnpm run build
$env:PORT = "3000"
$env:HOSTNAME = "127.0.0.1"
pnpm start
```

- Open **System -> AI Configuration** (`/settings/ai`) to optionally connect OpenAI, OpenRouter, DeepSeek, or a local OpenAI-compatible server (`http://127.0.0.1:11434/v1` for Ollama, etc.), configure token/request budgets and pricing, and run **Test Connection**.
- Leave **AI Configuration** disabled to run FlowLens 100% locally in Deterministic ML Mode.

---

## 6. Automated Demo & Multi-Scenario Seeding

```powershell
node scripts/generate-demo-sessions.mjs
# Optional: seed 21 days of synthetic historical daily buckets for Holt-Winters
node scripts/generate-demo-sessions.mjs --seed-historical-days 21
```
