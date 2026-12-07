-- Final Closure: per-tenant / per-feature / per-agent AI cost dimensions. Additive.
CREATE TABLE "AssistantCostDimDaily" (
    "day" DATE NOT NULL,
    "market" TEXT NOT NULL DEFAULT 'EG',
    "dim" TEXT NOT NULL,
    "dimKey" TEXT NOT NULL,
    "tokens" INTEGER NOT NULL DEFAULT 0,
    "costMinor" INTEGER NOT NULL DEFAULT 0,
    "breakerTripped" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssistantCostDimDaily_pkey" PRIMARY KEY ("day","market","dim","dimKey")
);

CREATE INDEX "AssistantCostDimDaily_market_dim_day_idx" ON "AssistantCostDimDaily"("market", "dim", "day");
