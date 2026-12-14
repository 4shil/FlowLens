-- CreateTable
CREATE TABLE "ai_conversation" (
    "conversation_id" TEXT NOT NULL PRIMARY KEY,
    "website_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ai_message" (
    "message_id" TEXT NOT NULL PRIMARY KEY,
    "conversation_id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "tool_calls" JSONB,
    "visualizations" JSONB,
    "citations" JSONB,
    "token_usage" JSONB,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "ai_briefing_cache" (
    "briefing_id" TEXT NOT NULL PRIMARY KEY,
    "website_id" TEXT NOT NULL,
    "scope_key" TEXT NOT NULL,
    "summary_md" TEXT NOT NULL,
    "cross_model_insights" JSONB NOT NULL,
    "recommended_actions" JSONB NOT NULL,
    "model_id" TEXT NOT NULL,
    "token_usage" JSONB,
    "expires_at" DATETIME NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "ai_insight_state" (
    "insight_state_id" TEXT NOT NULL PRIMARY KEY,
    "website_id" TEXT NOT NULL,
    "finding_key" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "note" TEXT,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ai_usage_ledger" (
    "usage_id" TEXT NOT NULL PRIMARY KEY,
    "website_id" TEXT,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "prompt_tokens" INTEGER NOT NULL DEFAULT 0,
    "completion_tokens" INTEGER NOT NULL DEFAULT 0,
    "total_tokens" INTEGER NOT NULL DEFAULT 0,
    "estimated_cost_usd" REAL,
    "latency_ms" REAL NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "ai_conversation_website_id_user_id_updated_at_idx" ON "ai_conversation"("website_id", "user_id", "updated_at");

-- CreateIndex
CREATE INDEX "ai_message_conversation_id_created_at_idx" ON "ai_message"("conversation_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_briefing_cache_website_id_expires_at_idx" ON "ai_briefing_cache"("website_id", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "ai_briefing_cache_website_id_scope_key_key" ON "ai_briefing_cache"("website_id", "scope_key");

-- CreateIndex
CREATE INDEX "ai_insight_state_website_id_status_idx" ON "ai_insight_state"("website_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ai_insight_state_website_id_finding_key_key" ON "ai_insight_state"("website_id", "finding_key");

-- CreateIndex
CREATE INDEX "ai_usage_ledger_created_at_idx" ON "ai_usage_ledger"("created_at");

-- CreateIndex
CREATE INDEX "ai_usage_ledger_website_id_created_at_idx" ON "ai_usage_ledger"("website_id", "created_at");
