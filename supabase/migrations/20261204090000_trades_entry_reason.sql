-- Why a trade was taken: the answer to "I took this trade because…" in the quick log. Empty for trades logged
-- any other way. The four values are the keys of ENTRY_REASONS in src/journal/types.ts.
ALTER TABLE public.trades ADD COLUMN IF NOT EXISTS entry_reason text;
ALTER TABLE public.trades DROP CONSTRAINT IF EXISTS trades_entry_reason_check;
ALTER TABLE public.trades ADD CONSTRAINT trades_entry_reason_check
  CHECK (entry_reason IS NULL OR entry_reason IN ('setup', 'target', 'recover', 'impatient'));
