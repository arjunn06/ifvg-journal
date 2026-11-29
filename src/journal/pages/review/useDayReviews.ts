// The verdict on each day: did the trader follow their rules, or break them.
// One row per user per day (not per account: rules are about the trader). Live sessions keep them in
// `public.day_reviews` (supabase/migrations/20261129090000_day_reviews.sql). Until that migration is applied the
// table does not exist, so verdicts are kept on this device instead and `storage` says so; they move to the
// database the first time it answers. Sample data keeps them in memory and never touches the network.

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useJournal } from '../../JournalProvider';
import { dailyMap, dayKey } from '../../analytics';
import type { Trade, TradeMistake } from '../../types';
import { startOfWeek, type Reviews, type Verdict } from './model';

export type { Reviews };
export type ReviewStorage = 'cloud' | 'device' | 'sample';

const sample: Reviews = {}; // outlives the page inside one visit, gone on reload
let sampleSeeded = false;

/**
 * Sample data starts with the weeks before this one already reviewed, so the dashboard has a follow rate to show and
 * this week is left to try. A day counts as off-plan when it shows a spiral in the sample's own mistake data: two
 * high-severity mistakes (revenge trades, oversizing) or three tagged trades. That makes the evaluation account's
 * rough patch show up as a dip in its follow rate.
 */
function seedSample(trades: Trade[], mistakes: TradeMistake[]) {
  if (sampleSeeded || !trades.length) return;
  sampleSeeded = true;
  const thisWeek = dayKey(startOfWeek(new Date()));
  const tagged = new Set(mistakes.map((m) => m.trade_id));
  const high = new Set(mistakes.filter((m) => m.severity === 'high').map((m) => m.trade_id));
  for (const d of dailyMap(trades).values()) {
    if (d.date >= thisWeek) continue;
    const off = d.trades.filter((t) => high.has(t.id)).length >= 2 || d.trades.filter((t) => tagged.has(t.id)).length >= 3;
    sample[d.date] = off ? 'broke' : 'followed';
  }
}

const deviceKey = (userId: string | null) => `ifvg-day-reviews:${userId ?? 'anon'}`;
const readDevice = (userId: string | null): Reviews => {
  try { return JSON.parse(localStorage.getItem(deviceKey(userId)) ?? '{}') as Reviews; } catch { return {}; }
};
const writeDevice = (userId: string | null, r: Reviews) => {
  try {
    if (Object.keys(r).length) localStorage.setItem(deviceKey(userId), JSON.stringify(r));
    else localStorage.removeItem(deviceKey(userId));
  } catch { /* storage blocked */ }
};

/** The table is not there yet (migration not applied): PostgREST says PGRST205, Postgres says 42P01. */
const tableMissing = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === 'PGRST205' || e.code === '42P01' || (/day_reviews/.test(e.message ?? '') && /schema cache|does not exist/i.test(e.message ?? '')));

export function useDayReviews() {
  const { isDemo, userId, trades, mistakes } = useJournal();
  const [reviews, setReviews] = useState<Reviews>(() => { if (isDemo) seedSample(trades, mistakes); return isDemo ? { ...sample } : {}; });
  const [loading, setLoading] = useState(!isDemo);
  const [storage, setStorage] = useState<ReviewStorage>(isDemo ? 'sample' : 'cloud');
  const [error, setError] = useState<string | null>(null);
  const live = useRef(reviews);
  live.current = reviews;
  // Only sample data reads these (to seed itself); kept in a ref so a trades refresh never re-runs the load.
  const feed = useRef({ trades, mistakes });
  feed.current = { trades, mistakes };

  const load = useCallback(async () => {
    if (isDemo) { seedSample(feed.current.trades, feed.current.mistakes); setStorage('sample'); setReviews({ ...sample }); setLoading(false); return; }
    if (!userId) return;
    const { data, error: e } = await supabase.from('day_reviews').select('review_date, followed_rules').eq('user_id', userId);
    if (e) {
      if (tableMissing(e)) { setStorage('device'); setReviews(readDevice(userId)); setError(null); }
      else setError(e.message);
      setLoading(false);
      return;
    }
    const cloud: Reviews = {};
    for (const r of (data ?? []) as { review_date: string; followed_rules: boolean }[]) cloud[r.review_date] = r.followed_rules ? 'followed' : 'broke';
    // Verdicts kept on this device before the table existed move up now, without overwriting what the database already has.
    const local = readDevice(userId);
    const moving = Object.entries(local).filter(([k]) => !(k in cloud));
    if (moving.length) {
      const { error: up } = await supabase.from('day_reviews').upsert(
        moving.map(([k, v]) => ({ user_id: userId, review_date: k, followed_rules: v === 'followed' })), { onConflict: 'user_id,review_date' });
      if (!up) { writeDevice(userId, {}); for (const [k, v] of moving) cloud[k] = v; }
    }
    setStorage('cloud'); setReviews(cloud); setError(null); setLoading(false);
  }, [isDemo, userId]);

  useEffect(() => { load(); }, [load]);

  /** Put a day in a lane, or take it back out (`null`). Shown at once; if the save fails the day goes back where it was. */
  const set = useCallback(async (day: string, verdict: Verdict | null) => {
    const before = live.current;
    const next = { ...before };
    if (verdict) next[day] = verdict; else delete next[day];
    setReviews(next);
    setError(null);

    if (isDemo) { for (const k of Object.keys(sample)) delete sample[k]; Object.assign(sample, next); return; }
    if (!userId) return;
    if (storage === 'device') { writeDevice(userId, next); return; }

    const { error: e } = verdict
      ? await supabase.from('day_reviews').upsert({ user_id: userId, review_date: day, followed_rules: verdict === 'followed' }, { onConflict: 'user_id,review_date' })
      : await supabase.from('day_reviews').delete().eq('user_id', userId).eq('review_date', day);
    if (!e) return;
    if (tableMissing(e)) { setStorage('device'); writeDevice(userId, next); return; }
    setReviews(before);
    setError(`Could not save that: ${e.message}`);
  }, [isDemo, userId, storage]);

  return { reviews, set, loading, storage, error, reload: load };
}
