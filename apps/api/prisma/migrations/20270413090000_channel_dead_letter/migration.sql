-- CHANNEL-CFG: retry and dead-letter ledger of outbound messages (additive; no recipient, no body).
CREATE TABLE "ChannelDeadLetter" (
    "id" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'RETRY_SCHEDULED',
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "lastError" TEXT NOT NULL,
    "provider" TEXT,
    "nextAttemptAt" TIMESTAMP(3),
    "deadReason" TEXT,
    "decidedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ChannelDeadLetter_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ChannelDeadLetter_messageId_channel_key" ON "ChannelDeadLetter"("messageId", "channel");
CREATE INDEX "ChannelDeadLetter_status_nextAttemptAt_idx" ON "ChannelDeadLetter"("status", "nextAttemptAt");
