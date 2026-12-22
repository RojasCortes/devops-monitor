-- CreateEnum
CREATE TYPE "role" AS ENUM ('ADMIN', 'VIEWER');

-- CreateEnum
CREATE TYPE "service_status" AS ENUM ('UNKNOWN', 'UP', 'DOWN');

-- CreateEnum
CREATE TYPE "check_error" AS ENUM ('TIMEOUT', 'DNS', 'CONNECTION', 'TLS', 'STATUS', 'BLOCKED');

-- CreateEnum
CREATE TYPE "run_status" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELED');

-- CreateEnum
CREATE TYPE "channel_type" AS ENUM ('SLACK', 'DISCORD', 'WEBHOOK');

-- CreateEnum
CREATE TYPE "alert_event" AS ENUM ('DOWN', 'RECOVERED', 'TEST');

-- CreateEnum
CREATE TYPE "delivery_status" AS ENUM ('PENDING', 'SENT', 'FAILED');

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "role" NOT NULL DEFAULT 'VIEWER',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "services" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "description" VARCHAR(300) NOT NULL DEFAULT '',
    "url" VARCHAR(500) NOT NULL,
    "environment" VARCHAR(40) NOT NULL DEFAULT 'Production',
    "repository" VARCHAR(140),
    "interval_seconds" INTEGER NOT NULL DEFAULT 60,
    "timeout_seconds" INTEGER NOT NULL DEFAULT 10,
    "failure_threshold" INTEGER NOT NULL DEFAULT 2,
    "expected_status" INTEGER,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "status" "service_status" NOT NULL DEFAULT 'UNKNOWN',
    "failures" INTEGER NOT NULL DEFAULT 0,
    "failing_since" TIMESTAMPTZ(3),
    "last_check_at" TIMESTAMPTZ(3),
    "last_response_ms" INTEGER,
    "next_check_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "checks" (
    "id" SERIAL NOT NULL,
    "service_id" INTEGER NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL,
    "ok" BOOLEAN NOT NULL,
    "response_ms" INTEGER NOT NULL,
    "status_code" INTEGER,
    "error" "check_error",

    CONSTRAINT "checks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_days" (
    "service_id" INTEGER NOT NULL,
    "day" DATE NOT NULL,
    "checks" INTEGER NOT NULL,
    "failures" INTEGER NOT NULL,
    "total_response_ms" BIGINT NOT NULL,

    CONSTRAINT "service_days_pkey" PRIMARY KEY ("service_id","day")
);

-- CreateTable
CREATE TABLE "incidents" (
    "id" SERIAL NOT NULL,
    "service_id" INTEGER NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL,
    "resolved_at" TIMESTAMPTZ(3),
    "error" "check_error" NOT NULL,
    "status_code" INTEGER,
    "note" VARCHAR(1000) NOT NULL DEFAULT '',

    CONSTRAINT "incidents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deployments" (
    "id" SERIAL NOT NULL,
    "service_id" INTEGER NOT NULL,
    "external_id" VARCHAR(40),
    "version" VARCHAR(80) NOT NULL,
    "status" "run_status" NOT NULL,
    "author" VARCHAR(80) NOT NULL,
    "url" VARCHAR(500),
    "started_at" TIMESTAMPTZ(3) NOT NULL,
    "finished_at" TIMESTAMPTZ(3),

    CONSTRAINT "deployments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pipelines" (
    "id" SERIAL NOT NULL,
    "external_id" VARCHAR(40) NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "repository" VARCHAR(140) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "branch" VARCHAR(255) NOT NULL,
    "commit" VARCHAR(40) NOT NULL,
    "title" VARCHAR(200) NOT NULL DEFAULT '',
    "author" VARCHAR(80) NOT NULL DEFAULT '',
    "url" VARCHAR(500),
    "status" "run_status" NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL,
    "finished_at" TIMESTAMPTZ(3),

    CONSTRAINT "pipelines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pipeline_stages" (
    "pipeline_id" INTEGER NOT NULL,
    "external_id" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "status" "run_status" NOT NULL,
    "started_at" TIMESTAMPTZ(3),
    "finished_at" TIMESTAMPTZ(3),

    CONSTRAINT "pipeline_stages_pkey" PRIMARY KEY ("pipeline_id","external_id")
);

-- CreateTable
CREATE TABLE "channels" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "type" "channel_type" NOT NULL,
    "url" VARCHAR(500) NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "channels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" SERIAL NOT NULL,
    "channel_id" INTEGER,
    "channel_name" VARCHAR(80) NOT NULL,
    "incident_id" INTEGER,
    "event" "alert_event" NOT NULL,
    "status" "delivery_status" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "error" VARCHAR(200),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMPTZ(3),

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "demo_data" (
    "seeded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "demo_data_pkey" PRIMARY KEY ("seeded_at")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "services_name_key" ON "services"("name");

-- CreateIndex
CREATE INDEX "services_enabled_next_check_at_idx" ON "services"("enabled", "next_check_at");

-- CreateIndex
CREATE INDEX "services_repository_idx" ON "services"("repository");

-- CreateIndex
CREATE INDEX "checks_service_id_at_idx" ON "checks"("service_id", "at");

-- CreateIndex
CREATE INDEX "checks_at_idx" ON "checks"("at");

-- CreateIndex
CREATE INDEX "incidents_service_id_started_at_idx" ON "incidents"("service_id", "started_at");

-- CreateIndex
CREATE INDEX "incidents_started_at_idx" ON "incidents"("started_at");

-- CreateIndex
CREATE INDEX "deployments_service_id_started_at_idx" ON "deployments"("service_id", "started_at");

-- CreateIndex
CREATE INDEX "deployments_started_at_idx" ON "deployments"("started_at");

-- CreateIndex
CREATE UNIQUE INDEX "deployments_external_id_service_id_key" ON "deployments"("external_id", "service_id");

-- CreateIndex
CREATE UNIQUE INDEX "pipelines_external_id_key" ON "pipelines"("external_id");

-- CreateIndex
CREATE INDEX "pipelines_repository_started_at_idx" ON "pipelines"("repository", "started_at");

-- CreateIndex
CREATE INDEX "pipelines_started_at_idx" ON "pipelines"("started_at");

-- CreateIndex
CREATE INDEX "notifications_status_next_attempt_at_idx" ON "notifications"("status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "notifications_created_at_idx" ON "notifications"("created_at");

-- AddForeignKey
ALTER TABLE "checks" ADD CONSTRAINT "checks_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_days" ADD CONSTRAINT "service_days_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deployments" ADD CONSTRAINT "deployments_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pipeline_stages" ADD CONSTRAINT "pipeline_stages_pipeline_id_fkey" FOREIGN KEY ("pipeline_id") REFERENCES "pipelines"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_channel_id_fkey" FOREIGN KEY ("channel_id") REFERENCES "channels"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_incident_id_fkey" FOREIGN KEY ("incident_id") REFERENCES "incidents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A service has at most one open incident, whatever the application does.
CREATE UNIQUE INDEX "incidents_one_open_per_service" ON "incidents"("service_id") WHERE "resolved_at" IS NULL;
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_resolved_after_start" CHECK ("resolved_at" >= "started_at");
ALTER TABLE "services" ADD CONSTRAINT "services_timeout_within_interval" CHECK ("timeout_seconds" > 0 AND "timeout_seconds" < "interval_seconds");
ALTER TABLE "service_days" ADD CONSTRAINT "service_days_failures_within_checks" CHECK ("failures" BETWEEN 0 AND "checks");
