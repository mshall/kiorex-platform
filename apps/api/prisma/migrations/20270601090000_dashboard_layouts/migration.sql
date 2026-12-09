-- Additive: per-person dashboard arrangement (ADR-112).
CREATE TABLE "DashboardLayout" (
    "sub" TEXT NOT NULL,
    "dashboardId" TEXT NOT NULL,
    "context" TEXT NOT NULL,
    "layout" JSONB NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DashboardLayout_pkey" PRIMARY KEY ("sub","dashboardId","context")
);
