-- The ledger insert already holds FOR KEY SHARE on the lot (foreign key). Asking for FOR UPDATE at commit conflicts with the other inserters' KEY SHARE,
-- so parallel reservations of one lot deadlocked and valid ones failed. FOR NO KEY UPDATE still serialises the balance check and does not conflict with KEY SHARE.
CREATE OR REPLACE FUNCTION reward_ledger_balance_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE b record;
BEGIN
  PERFORM 1 FROM "RewardLot" WHERE "id" = NEW."lotId" FOR NO KEY UPDATE;
  SELECT * INTO b FROM reward_lot_balance(NEW."lotId");
  IF b.available < 0 OR b.held < 0 OR b.reserved < 0 THEN
    RAISE EXCEPTION 'reward lot % would have a negative balance (available %, held %, reserved %)', NEW."lotId", b.available, b.held, b.reserved USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END $$;
