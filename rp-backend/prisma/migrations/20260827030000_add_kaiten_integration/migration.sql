-- Kaiten integration: task link, employee mapping and time-logs cache

-- AlterTable
ALTER TABLE "employees" ADD COLUMN "kaiten_user_id" INTEGER;

-- AlterTable
ALTER TABLE "tasks" ADD COLUMN "kaiten_card_id" INTEGER;
ALTER TABLE "tasks" ADD COLUMN "kaiten_url" TEXT;
ALTER TABLE "tasks" ADD COLUMN "kaiten_synced_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "task_time_logs" (
    "id" TEXT NOT NULL,
    "task_id" TEXT NOT NULL,
    "kaiten_card_id" INTEGER NOT NULL,
    "kaiten_log_id" INTEGER NOT NULL,
    "employee_id" TEXT,
    "minutes" INTEGER NOT NULL,
    "logged_date" DATE NOT NULL,
    "synced_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_time_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tasks_kaiten_card_id_idx" ON "tasks"("kaiten_card_id");

-- CreateIndex
CREATE INDEX "task_time_logs_employee_id_logged_date_idx" ON "task_time_logs"("employee_id", "logged_date");

-- CreateIndex
CREATE INDEX "task_time_logs_task_id_idx" ON "task_time_logs"("task_id");

-- CreateIndex
CREATE UNIQUE INDEX "task_time_logs_kaiten_card_id_kaiten_log_id_key" ON "task_time_logs"("kaiten_card_id", "kaiten_log_id");

-- AddForeignKey
ALTER TABLE "task_time_logs" ADD CONSTRAINT "task_time_logs_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_time_logs" ADD CONSTRAINT "task_time_logs_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Fix one-to-one relation: actual WBS version per project
CREATE UNIQUE INDEX "projects_actual_version_id_key" ON "projects"("actual_version_id");
