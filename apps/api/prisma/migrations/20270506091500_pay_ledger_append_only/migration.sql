-- Kiorly Pay WS2 (mandate section 19, gap G16, P0): the Kiorex Pay ledger is append-only at the database.
-- UPDATE and DELETE of "LedgerTx" and "LedgerEntry" are refused; corrections are reversal transactions.
-- The only exception is the demo reset: rows whose transaction key starts with 'demo:' may be deleted inside a transaction
-- that set `SET LOCAL kiorex.ledger_demo_purge = 'on'` (prisma/demo/seed-demo.ts). Real postings never carry that prefix.
-- TRUNCATE is a table-owner privilege; the application role must not own these tables (WS4 least-privilege item).
-- Additive: no table, column or row is changed.

CREATE OR REPLACE FUNCTION pay_ledger_append_only() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('kiorex.ledger_demo_purge', true) = 'on' THEN
    IF TG_TABLE_NAME = 'LedgerTx' THEN
      IF EXISTS (SELECT 1 FROM "LedgerTx" t WHERE t.id = OLD.id AND t."idempotencyKey" LIKE 'demo:%') THEN RETURN OLD; END IF;
    ELSE
      IF EXISTS (SELECT 1 FROM "LedgerTx" t WHERE t.id = OLD."txId" AND t."idempotencyKey" LIKE 'demo:%') THEN RETURN OLD; END IF;
    END IF;
  END IF;
  RAISE EXCEPTION 'LEDGER_APPEND_ONLY: % on % is refused; post a reversal transaction instead', TG_OP, TG_TABLE_NAME;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER ledger_tx_append_only BEFORE UPDATE OR DELETE ON "LedgerTx" FOR EACH ROW EXECUTE FUNCTION pay_ledger_append_only();
CREATE TRIGGER ledger_entry_append_only BEFORE UPDATE OR DELETE ON "LedgerEntry" FOR EACH ROW EXECUTE FUNCTION pay_ledger_append_only();

-- Balance per currency (mandate section 9 and 19): a transaction must balance in EACH currency it touches, not only in total
-- (before this, debit 100 EGP against credit 100 SAR passed). Same trigger name and message prefix as the init migration.
CREATE OR REPLACE FUNCTION ledger_tx_balanced() RETURNS trigger AS $$
DECLARE r record;
BEGIN
  FOR r IN SELECT "currency" AS cur, COALESCE(SUM("debitMinor"),0) AS d, COALESCE(SUM("creditMinor"),0) AS c FROM "LedgerEntry" WHERE "txId" = NEW."txId" GROUP BY "currency" LOOP
    IF r.d <> r.c THEN RAISE EXCEPTION 'ledger transaction % unbalanced in %: debit % credit %', NEW."txId", r.cur, r.d, r.c; END IF;
  END LOOP;
  RETURN NULL;
END
$$ LANGUAGE plpgsql;
