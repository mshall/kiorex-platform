-- Concurrent entries on one reward lot deadlocked: the foreign key takes FOR KEY SHARE on the lot at insert, and the
-- deferred balance guard then asked for FOR UPDATE, which conflicts with the other inserts' key locks. FOR NO KEY UPDATE
-- still serialises the guards against each other (so a lot can never be overspent) without that conflict.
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
