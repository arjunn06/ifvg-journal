// Review: the days of a week or a month as cards, and the pure maths around them.
// A card is one trading day (closed trades only, same rule as the calendar); the trader sorts each card into
// "followed the rules" or "broke the rules".

import { dailyMap, dayKey, pnlOf } from '../../analytics';
import { monthLabel, shortDate } from '../../format';
import type { Trade } from '../../types';

export type Span = 'week' | 'month';
export type Verdict = 'followed' | 'broke';
/** The trader's verdict per calendar day (yyyy-mm-dd); a day with no entry has not been sorted yet. */
export type Reviews = Record<string, Verdict>;
/** Where a card sits: waiting to be sorted, or in one of the two lanes. */
export type Zone = 'tray' | Verdict;
export type DayResult = 'win' | 'loss' | 'flat';

export interface DayCard {
  key: string;
  date: Date;
  pnl: number;
  trades: Trade[];
  result: DayResult;
  /** A chart the trader attached to the day's most decisive trade that has one; null means the card shows the P&L placeholder. */
  cover: string | null;
}

const at = (d: Date, days = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);

/** Weeks run Monday to Sunday, like the calendar. */
export const startOfWeek = (d: Date) => at(d, -((d.getDay() + 6) % 7));
export const startOfSpan = (span: Span, d: Date) => (span === 'week' ? startOfWeek(d) : new Date(d.getFullYear(), d.getMonth(), 1));
export const endOfSpan = (span: Span, start: Date) => (span === 'week' ? at(start, 6) : new Date(start.getFullYear(), start.getMonth() + 1, 0));
export const shiftSpan = (span: Span, start: Date, n: number) => (span === 'week' ? at(start, 7 * n) : new Date(start.getFullYear(), start.getMonth() + n, 1));

export function spanLabel(span: Span, start: Date, now = new Date()) {
  if (span === 'month') return monthLabel(start);
  const year = start.getFullYear() === now.getFullYear() ? '' : `, ${start.getFullYear()}`;
  return `${shortDate(start)} – ${shortDate(endOfSpan('week', start))}${year}`;
}

const parseKey = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };

/** The chart the card shows: the biggest-impact trade of the day that carries a screenshot. */
function coverOf(trades: Trade[]): string | null {
  const withShot = trades.filter((t) => t.screenshots?.some(Boolean));
  if (!withShot.length) return null;
  const best = withShot.reduce((a, b) => (Math.abs(pnlOf(b)) > Math.abs(pnlOf(a)) ? b : a));
  return best.screenshots!.find(Boolean) ?? null;
}

/** Trading days from `from` to `to` (inclusive), oldest first. Days without a closed trade have nothing to review. */
export function dayCards(trades: Trade[], from: Date, to: Date): DayCard[] {
  const a = dayKey(from), b = dayKey(to);
  return [...dailyMap(trades).values()]
    .filter((d) => d.date >= a && d.date <= b)
    .sort((x, y) => (x.date < y.date ? -1 : 1))
    .map((d) => ({
      key: d.date,
      date: parseKey(d.date),
      pnl: d.pnl,
      trades: d.trades,
      result: d.pnl > 0 ? 'win' : d.pnl < 0 ? 'loss' : 'flat',
      cover: coverOf(d.trades),
    }));
}

export interface LaneStat { days: number; net: number; green: number }
export const laneStat = (cards: DayCard[]): LaneStat => ({
  days: cards.length,
  net: cards.reduce((s, c) => s + c.pnl, 0),
  green: cards.filter((c) => c.pnl > 0).length,
});

// Words shared by the board, the swipe deck and the lists.
export const LANE_TITLE: Record<Zone, string> = { tray: 'To review', followed: 'Followed the rules', broke: 'Broke the rules' };
export const weekday = (d: Date) => new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(d);
export const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
