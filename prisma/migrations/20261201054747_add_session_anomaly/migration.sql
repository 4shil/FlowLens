-- DropForeignKey
ALTER TABLE "api_key" DROP CONSTRAINT "api_key_user_id_fkey";

-- DropIndex
DROP INDEX "annotation_annotation_id_key";

-- CreateTable
CREATE TABLE "session_anomaly" (
    "anomaly_id" UUID NOT NULL,
    "website_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "model_version" VARCHAR(50) NOT NULL,
    "anomaly_score" DOUBLE PRECISION NOT NULL,
    "classification" VARCHAR(20) NOT NULL,
    "observations" JSONB NOT NULL,
    "features" JSONB,
    "analyzed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "session_anomaly_pkey" PRIMARY KEY ("anomaly_id")
);

-- CreateIndex
CREATE INDEX "session_anomaly_website_id_analyzed_at_idx" ON "session_anomaly"("website_id", "analyzed_at");

-- CreateIndex
CREATE INDEX "session_anomaly_website_id_classification_idx" ON "session_anomaly"("website_id", "classification");

-- CreateIndex
CREATE UNIQUE INDEX "session_anomaly_website_id_session_id_key" ON "session_anomaly"("website_id", "session_id");
