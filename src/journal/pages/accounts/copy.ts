// Copy trading between the journal's own accounts: a trade logged on a leader account is copied onto each follower,
// scaled by that follower's multiplier. It copies the journal entry; it never places an order anywhere.
//
// Setups live in `public.copy_trade_setups` (supabase/migrations/20261202090000_copy_trade_setups.sql). Until that
// migration is applied the table does not exist, so setups are kept on this device instead and `storage` says so;
// they move up the first time the table answers. Sample data keeps them in memory and never touches the network.

import { supabase } from '@/integrations/supabase/client';
import type { Account, Trade } from '../../types';

export interface CopyFollower { account_id: string; multiplier: number }
export interface CopySetup { id: string; name: string; leader_id: string; followers: CopyFollower[]; enabled: boolean }
export type CopyStorage = 'cloud' | 'device' | 'sample';
type Ctx = { isDemo: boolean; userId: string | null };

const sample: CopySetup[] = []; // outlives the page inside one visit, gone on reload
const deviceKey = (u: string | null) => `ifvg-copy-setups:${u ?? 'anon'}`;
const readDevice = (u: string | null): CopySetup[] => { try { return JSON.parse(localStorage.getItem(deviceKey(u)) ?? '[]') as CopySetup[]; } catch { return []; } };
const writeDevice = (u: string | null, s: CopySetup[]) => {
  try { if (s.length) localStorage.setItem(deviceKey(u), JSON.stringify(s)); else localStorage.removeItem(deviceKey(u)); } catch { /* storage blocked */ }
};
const tableMissing = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === 'PGRST205' || e.code === '42P01' || (/copy_trade_setups/.test(e.message ?? '') && /schema cache|does not exist/i.test(e.message ?? '')));

type Row = { id: string; name: string; leader_account_id: string; followers: CopyFollower[] | null; enabled: boolean };
const fromRow = (r: Row): CopySetup => ({
  id: r.id, name: r.name, leader_id: r.leader_account_id, enabled: r.enabled,
  followers: (r.followers ?? []).map((f) => ({ account_id: f.account_id, multiplier: Number(f.multiplier) })),
});
const toRow = (s: CopySetup, userId: string) => ({ id: s.id, user_id: userId, name: s.name, leader_account_id: s.leader_id, followers: s.followers, enabled: s.enabled });

export async function listSetups(ctx: Ctx): Promise<{ setups: CopySetup[]; storage: CopyStorage }> {
  if (ctx.isDemo) return { setups: [...sample], storage: 'sample' };
  if (!ctx.userId) return { setups: [], storage: 'cloud' };
  const { data, error } = await supabase.from('copy_trade_setups' as never).select('id, name, leader_account_id, followers, enabled').eq('user_id', ctx.userId);
  if (error) {
    if (tableMissing(error)) return { setups: readDevice(ctx.userId), storage: 'device' };
    throw new Error(error.message);
  }
  const cloud = ((data ?? []) as unknown as Row[]).map(fromRow);
  // Setups kept on this device before the table existed move up now, without overwriting what the database already has.
  const moving = readDevice(ctx.userId).filter((s) => !cloud.some((c) => c.id === s.id));
  if (moving.length) {
    const { error: up } = await supabase.from('copy_trade_setups' as never).insert(moving.map((s) => toRow(s, ctx.userId!)) as never);
    if (!up) { writeDevice(ctx.userId, []); cloud.push(...moving); }
  }
  return { setups: cloud, storage: 'cloud' };
}

/** Writes the whole list: returns the storage that took it (the table may turn out to be missing). */
export async function persist(ctx: Ctx, next: CopySetup[], changed: CopySetup | null, removedId: string | null, storage: CopyStorage): Promise<CopyStorage> {
  if (ctx.isDemo) { sample.splice(0, sample.length, ...next); return 'sample'; }
  if (!ctx.userId) throw new Error('You are signed out. Sign in again to save.');
  if (storage === 'device') { writeDevice(ctx.userId, next); return 'device'; }
  const { error } = changed
    ? await supabase.from('copy_trade_setups' as never).upsert(toRow(changed, ctx.userId) as never, { onConflict: 'id' })
    : await supabase.from('copy_trade_setups' as never).delete().eq('id', removedId!).eq('user_id', ctx.userId);
  if (!error) return 'cloud';
  if (tableMissing(error)) { writeDevice(ctx.userId, next); return 'device'; }
  throw new Error(error.message);
}

const money2 = (v: number | null | undefined, m: number) => (v == null ? v : Math.round(v * m * 100) / 100);

/** One follower's copy of a trade: same prices, dates, notes; size, result, risk and costs scaled by the multiplier. */
export function scaleTrade(t: Partial<Trade>, f: CopyFollower): Partial<Trade> {
  const m = f.multiplier;
  const copy: Partial<Trade> = {
    ...t,
    trading_account_id: f.account_id,
    quantity: t.quantity == null ? t.quantity : Math.max(0.01, Math.round(t.quantity * m * 100) / 100),
    pnl: money2(t.pnl, m) ?? null,
    risk_amount: money2(t.risk_amount, m) ?? null,
    commission: money2(t.commission, m) ?? null,
    swap: money2(t.swap, m) ?? null,
    source: 'copy',
  };
  delete copy.id;
  return copy;
}

/**
 * The follower copies a freshly logged trade should produce. Only a new trade on a leader copies: an edit does not,
 * and a copy never copies again. A follower that was deleted or deactivated is skipped.
 */
export function copiesOf(trade: Partial<Trade>, setups: CopySetup[], accounts: Account[]): Partial<Trade>[] {
  if (trade.id || trade.source === 'copy' || !trade.trading_account_id) return [];
  const usable = new Set(accounts.filter((a) => a.is_active).map((a) => a.id));
  const seen = new Set<string>([trade.trading_account_id]);
  const out: Partial<Trade>[] = [];
  for (const s of setups) {
    if (!s.enabled || s.leader_id !== trade.trading_account_id) continue;
    for (const f of s.followers) {
      if (!usable.has(f.account_id) || seen.has(f.account_id) || !(f.multiplier > 0)) continue;
      seen.add(f.account_id);
      out.push(scaleTrade(trade, f));
    }
  }
  return out;
}
