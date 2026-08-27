-- AlterTable
ALTER TABLE "tasks" ADD COLUMN "external_key" TEXT;

-- CreateTable
CREATE TABLE "wbs_versions" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "label" TEXT,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "data" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wbs_versions_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "projects" ADD COLUMN "actual_version_id" TEXT;

-- CreateIndex
CREATE INDEX "tasks_project_id_external_key_idx" ON "tasks"("project_id", "external_key");

-- CreateIndex
CREATE UNIQUE INDEX "wbs_versions_project_id_version_key" ON "wbs_versions"("project_id", "version");

-- CreateIndex
CREATE INDEX "wbs_versions_project_id_idx" ON "wbs_versions"("project_id");

-- AddForeignKey
ALTER TABLE "wbs_versions" ADD CONSTRAINT "wbs_versions_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_actual_version_id_fkey" FOREIGN KEY ("actual_version_id") REFERENCES "wbs_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
