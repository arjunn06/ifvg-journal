-- Copy trades: a leader account and the follower accounts that copy its journalled trades.
--
-- When a trade is logged on the leader, the journal adds a copy to each follower with the size, result, risk and costs
-- multiplied by that follower's multiplier. It copies journal entries only; it never places an order.
-- `followers` is a list of {"account_id": uuid, "multiplier": number}.
--
-- Until this migration is applied the app keeps setups in the browser instead, and copies them up the first time this
-- table answers. Safe to run more than once.

CREATE TABLE IF NOT EXISTS public.copy_trade_setups (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name              text        NOT NULL DEFAULT '',
  leader_account_id uuid        NOT NULL REFERENCES public.trading_accounts(id) ON DELETE CASCADE,
  followers         jsonb       NOT NULL DEFAULT '[]'::jsonb,
  enabled           boolean     NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS copy_trade_setups_one_per_leader ON public.copy_trade_setups (leader_account_id);

ALTER TABLE public.copy_trade_setups ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own copy setups" ON public.copy_trade_setups;
CREATE POLICY "Users can view their own copy setups"
  ON public.copy_trade_setups FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can create their own copy setups" ON public.copy_trade_setups;
CREATE POLICY "Users can create their own copy setups"
  ON public.copy_trade_setups FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own copy setups" ON public.copy_trade_setups;
CREATE POLICY "Users can update their own copy setups"
  ON public.copy_trade_setups FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own copy setups" ON public.copy_trade_setups;
CREATE POLICY "Users can delete their own copy setups"
  ON public.copy_trade_setups FOR DELETE USING (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.copy_trade_setups TO authenticated;
