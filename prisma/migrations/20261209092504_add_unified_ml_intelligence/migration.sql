-- AlterTable
ALTER TABLE "session_anomaly" ADD COLUMN "details" JSONB;

-- CreateTable
CREATE TABLE "ml_model_state" (
    "model_state_id" TEXT NOT NULL PRIMARY KEY,
    "website_id" TEXT NOT NULL,
    "model_type" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "model_version" TEXT,
    "sample_count" INTEGER NOT NULL DEFAULT 0,
    "training_duration_ms" REAL,
    "inference_latency_ms" REAL,
    "metrics" JSONB,
    "config" JSONB,
    "last_trained_at" DATETIME,
    "last_error" TEXT,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ml_job" (
    "job_id" TEXT NOT NULL PRIMARY KEY,
    "website_id" TEXT NOT NULL,
    "model_type" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "params" JSONB,
    "result" JSONB,
    "error" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" DATETIME,
    "completed_at" DATETIME
);

-- CreateTable
CREATE TABLE "ml_prediction_snapshot" (
    "snapshot_id" TEXT NOT NULL PRIMARY KEY,
    "website_id" TEXT NOT NULL,
    "model_type" TEXT NOT NULL,
    "scope_key" TEXT NOT NULL DEFAULT 'default',
    "model_version" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "metrics" JSONB,
    "computed_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "ml_session_profile" (
    "profile_id" TEXT NOT NULL PRIMARY KEY,
    "website_id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "cluster_id" INTEGER,
    "cluster_label" TEXT,
    "pca_x" REAL,
    "pca_y" REAL,
    "friction_score" REAL,
    "friction_indicators" JSONB,
    "conversion_probability" REAL,
    "predicted_next" JSONB,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ml_conversion_goal" (
    "goal_id" TEXT NOT NULL PRIMARY KEY,
    "website_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "goal_type" TEXT NOT NULL,
    "target_value" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateIndex
CREATE INDEX "ml_model_state_website_id_idx" ON "ml_model_state"("website_id");

-- CreateIndex
CREATE UNIQUE INDEX "ml_model_state_website_id_model_type_key" ON "ml_model_state"("website_id", "model_type");

-- CreateIndex
CREATE INDEX "ml_job_website_id_model_type_created_at_idx" ON "ml_job"("website_id", "model_type", "created_at");

-- CreateIndex
CREATE INDEX "ml_job_website_id_status_idx" ON "ml_job"("website_id", "status");

-- CreateIndex
CREATE INDEX "ml_prediction_snapshot_website_id_model_type_idx" ON "ml_prediction_snapshot"("website_id", "model_type");

-- CreateIndex
CREATE UNIQUE INDEX "ml_prediction_snapshot_website_id_model_type_scope_key_key" ON "ml_prediction_snapshot"("website_id", "model_type", "scope_key");

-- CreateIndex
CREATE INDEX "ml_session_profile_website_id_cluster_id_idx" ON "ml_session_profile"("website_id", "cluster_id");

-- CreateIndex
CREATE INDEX "ml_session_profile_website_id_friction_score_idx" ON "ml_session_profile"("website_id", "friction_score");

-- CreateIndex
CREATE UNIQUE INDEX "ml_session_profile_website_id_session_id_key" ON "ml_session_profile"("website_id", "session_id");

-- CreateIndex
CREATE INDEX "ml_conversion_goal_website_id_is_active_idx" ON "ml_conversion_goal"("website_id", "is_active");
