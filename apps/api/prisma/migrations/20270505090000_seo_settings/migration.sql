-- Marketing-editable SEO settings (additive: one new table, nothing else changes)
CREATE TABLE "SeoSettingVersion" (
    "id" TEXT NOT NULL,
    "surface" TEXT NOT NULL,
    "section" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "checksum" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reason" TEXT,
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNote" TEXT,
    CONSTRAINT "SeoSettingVersion_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SeoSettingVersion_surface_section_version_key" ON "SeoSettingVersion"("surface", "section", "version");
CREATE INDEX "SeoSettingVersion_surface_section_status_idx" ON "SeoSettingVersion"("surface", "section", "status");
