-- Additive: per-product opt-in for forwarding patient replies (XP: replies to products without a /replies endpoint went DEAD). Default OFF.
ALTER TABLE "CommsProductConfig" ADD COLUMN "replyRouting" BOOLEAN NOT NULL DEFAULT false;
