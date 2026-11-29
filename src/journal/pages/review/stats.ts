// Follow rate: how much of the trading was done by the rules, from the trader's own verdict on each day.
// A day marked "followed" counts every trade taken that day as followed (and the same for "broke"), so the rate is
// per trade, like the win rate it sits beside: 8 of 10 trades on days you kept your rules is 80%.
// Days that have not been sorted are left out of the rate, not counted against it.

import { dailyMap, summarize, type Summary } from '../../analytics';
import type { Trade } from '../../types';
import type { Reviews } from './model';

export interface Group {
  days: number;
  trades: number;
  /** Win/loss/net of the trades in this group. */
  s: Summary;
}

export interface FollowStats {
  /** Every closed trade in the window, sorted or not. */
  all: Summary;
  /** Trading days in the window, and how many have a verdict. */
  days: number;
  reviewedDays: number;
  followed: Group;
  broke: Group;
  /** Trades on days that have a verdict. */
  reviewedTrades: number;
  /** % of reviewed trades taken on days that followed the rules; null until a day is reviewed. */
  rate: number | null;
}

export function followStats(trades: Trade[], reviews: Reviews): FollowStats {
  const daily = [...dailyMap(trades).values()];
  const followed: Trade[] = [], broke: Trade[] = [];
  let fDays = 0, bDays = 0;
  for (const d of daily) {
    const v = reviews[d.date];
    if (v === 'followed') { followed.push(...d.trades); fDays++; }
    else if (v === 'broke') { broke.push(...d.trades); bDays++; }
  }
  const reviewedTrades = followed.length + broke.length;
  return {
    all: summarize(daily.flatMap((d) => d.trades)),
    days: daily.length,
    reviewedDays: fDays + bDays,
    followed: { days: fDays, trades: followed.length, s: summarize(followed) },
    broke: { days: bDays, trades: broke.length, s: summarize(broke) },
    reviewedTrades,
    rate: reviewedTrades ? (followed.length / reviewedTrades) * 100 : null,
  };
}

/** The longest run of consecutive trading days (in the order given) all marked followed. */
export function longestStreak(keys: string[], reviews: Reviews): number {
  let best = 0, run = 0;
  for (const k of keys) {
    run = reviews[k] === 'followed' ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}
