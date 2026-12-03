-- Kiorly Pay WS2 (mandate sections 15 and 23): durable PSP webhook inbox with dead-letter state and authorised replay. Additive; used only when KX_PAY_WEBHOOK_INBOX=true.
CREATE TABLE "PayWebhookInbox" (
    "id" TEXT NOT NULL,
    "psp" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "paymentRef" TEXT,
    "state" TEXT NOT NULL,
    "result" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "failureClass" TEXT,
    "lastError" TEXT,
    "eventEnc" TEXT NOT NULL,
    "rawEnc" TEXT,
    "replays" INTEGER NOT NULL DEFAULT 0,
    "lastReplayBy" TEXT,
    "lastReplayAt" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PayWebhookInbox_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PayWebhookInbox_psp_eventId_key" ON "PayWebhookInbox"("psp", "eventId");
CREATE INDEX "PayWebhookInbox_state_nextAttemptAt_idx" ON "PayWebhookInbox"("state", "nextAttemptAt");
CREATE INDEX "PayWebhookInbox_paymentRef_idx" ON "PayWebhookInbox"("paymentRef");
