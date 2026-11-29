// "Your week in trading": the review played back as a short story, Spotify-Wrapped style.
// Tap the right side (or press →) for the next slide, the left side (←) for the previous one; hold to pause.
// Slides advance on their own every few seconds. The last slide is a card you can save as an image.
//
// Every figure comes from `followStats` over the days on screen, so the story agrees with the review and with the
// dashboard. Amounts follow the header's $ / % / hidden switch, so a saved image never shows more than the app does.

import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, Download, RotateCcw, X } from 'lucide-react';
import { closeTime, pnlOf } from '../../analytics';
import { isoDate, money, pct, shortDate, tone } from '../../format';
import { useViewMode } from '../../view';
import { Mark } from '../../ui/kit';
import { TradeCover } from '../../ui/TradeCover';
import { weekday, type DayCard, type Reviews, type Span } from './model';
import { followStats, longestStreak } from './stats';
import type { ReviewStorage } from './useDayReviews';
import { useMedia } from './useMedia';
import './Wrapped.css';

const SLIDE_MS = 6200;
type Tone = 'blue' | 'green' | 'red' | 'amber' | 'mix';
interface Slide { id: string; tone: Tone; node: ReactNode }

const delay = (ms: number): CSSProperties => ({ ['--d' as string]: `${ms}ms` });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A whole number that climbs to its value. Screen readers get the final value, not the count. */
function CountUp({ to, suffix = '', ms = 1100 }: { to: number; suffix?: string; ms?: number }) {
  const still = useMedia('(prefers-reduced-motion: reduce)');
  const [v, setV] = useState(still ? to : 0);
  useEffect(() => {
    if (still) { setV(to); return; }
    let raf = 0, t0 = 0;
    const tick = (t: number) => {
      t0 ||= t;
      const p = Math.min(1, (t - t0) / ms);
      setV(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms, still]);
  return <><span aria-hidden="true">{v}{suffix}</span><span className="wr-sr">{to}{suffix}</span></>;
}

function Amount({ v, currency }: { v: number; currency: string }) {
  const mode = useViewMode();
  const t = tone(v);
  return <span className={`wr-amt ${t}`}>{money(v, currency, { sign: true, decimals: 0, mode })}</span>;
}

const verdictLine = (rate: number) =>
  rate >= 100 ? 'Perfect. Not one off-plan trade.'
  : rate >= 80 ? 'Locked in.'
  : rate >= 60 ? 'Solid, with room to tighten.'
  : rate >= 40 ? 'Half on plan. The other half is the work.'
  : 'The plan stayed in the drawer.';

export function Wrapped({ span, from, to, cards, reviews, currency, storage, onClose }: {
  span: Span;
  from: Date;
  to: Date;
  cards: DayCard[];
  reviews: Reviews;
  currency: string;
  storage: ReviewStorage;
  onClose: () => void;
}) {
  const noun = span === 'week' ? 'week' : 'month';
  const mode = useViewMode();
  const still = useMedia('(prefers-reduced-motion: reduce)');

  const trades = useMemo(() => cards.flatMap((c) => c.trades).sort((a, b) => closeTime(a) - closeTime(b)), [cards]);
  const st = useMemo(() => followStats(trades, reviews), [trades, reviews]);
  const streak = useMemo(() => longestStreak(cards.map((c) => c.key), reviews), [cards, reviews]);
  const best = cards.length ? cards.reduce((a, b) => (b.pnl > a.pnl ? b : a)) : null;
  const worst = cards.length ? cards.reduce((a, b) => (b.pnl < a.pnl ? b : a)) : null;
  const rate = st.rate;
  const range = span === 'week' ? `${shortDate(from)} – ${shortDate(to)}` : new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(from);
  const all = st.all;
  const rateTone: Tone = rate == null ? 'blue' : rate >= 70 ? 'green' : rate >= 40 ? 'amber' : 'red';
  const small = trades.length > 36;

  const cardRef = useRef<HTMLDivElement>(null);
  const [save, setSave] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');

  const saveImage = async () => {
    const node = cardRef.current;
    if (!node || save === 'busy') return;
    setSave('busy');
    try {
      const { toBlob } = await import('html-to-image');
      const blob = await toBlob(node, { pixelRatio: 3, cacheBust: true, backgroundColor: '#0d0c11' });
      if (!blob) throw new Error('empty image');
      const name = `ifvg-${noun}-${isoDate(from)}.png`;
      const file = new File([blob], name, { type: 'image/png' });
      // On a phone the share sheet is where a picture is wanted (Photos, Instagram); elsewhere it is a download.
      if (window.matchMedia?.('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: `My ${noun} in trading` }); setSave('done'); return; }
        catch (e) { if ((e as Error).name === 'AbortError') { setSave('idle'); return; } }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setSave('done');
    } catch { setSave('error'); }
  };

  const slides: Slide[] = useMemo(() => {
    const out: Slide[] = [];
    const f = st.followed, b = st.broke;

    out.push({ id: 'intro', tone: 'blue', node: (
      <>
        <p className="wr-kick wr-in" style={delay(0)}>{range}</p>
        <h2 className="wr-h wr-in" style={delay(150)}>Your {noun}<br />in trading…</h2>
        <p className="wr-sub wr-in" style={delay(600)}>Tap to go through it.</p>
      </>
    ) });

    out.push({ id: 'trades', tone: 'blue', node: (
      <>
        <p className="wr-kick wr-in" style={delay(0)}>You took</p>
        <p className="wr-big wr-in" style={delay(120)}><CountUp to={all.count} /></p>
        <p className="wr-h2 wr-in" style={delay(300)}>{all.count === 1 ? 'trade' : 'trades'} this {noun}</p>
        <div className={`wr-dots ${small ? 'small' : ''}`} aria-hidden="true">
          {trades.map((t, i) => <i key={t.id} className={tone(pnlOf(t))} style={delay(500 + Math.min(i, 40) * 45)} />)}
        </div>
        <p className="wr-line wr-in" style={delay(700)}>
          <b className="pos">{plural(all.wins, 'win')}</b> · <b className="neg">{plural(all.losses, 'loss', 'losses')}</b>{all.flat > 0 && <> · {all.flat} flat</>}
        </p>
        {all.winRate != null && <p className="wr-sub wr-in" style={delay(850)}>{pct(all.winRate, 0)} win rate</p>}
      </>
    ) });

    if (rate != null) {
      out.push({ id: 'followed', tone: 'green', node: (
        <>
          <p className="wr-kick wr-in" style={delay(0)}>You followed your rules on</p>
          <p className="wr-big pos wr-in" style={delay(120)}><CountUp to={f.trades} /></p>
          <p className="wr-h2 wr-in" style={delay(300)}>{f.trades === 1 ? 'trade' : 'trades'}</p>
          <p className="wr-sub wr-in" style={delay(600)}>
            {streak >= 2 ? `Longest streak: ${streak} days in a row.` : `That's ${f.days} of ${plural(st.reviewedDays, 'trading day')}.`}
          </p>
        </>
      ) });

      out.push({ id: 'rate', tone: rateTone, node: (
        <>
          <p className="wr-kick wr-in" style={delay(0)}>That's…</p>
          <div className="wr-ring wr-in" style={{ ...delay(150), ['--to' as string]: `${(1 - rate / 100) * 553}` }}>
            <svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="88" className="track" /><circle cx="100" cy="100" r="88" className="arc" /></svg>
            <p className="wr-big"><CountUp to={Math.round(rate)} suffix="%" ms={1300} /></p>
          </div>
          <p className="wr-h2 wr-in" style={delay(500)}>Follow rate</p>
          <p className="wr-sub wr-in" style={delay(800)}>{verdictLine(rate)}</p>
        </>
      ) });

      out.push({ id: 'payoff', tone: 'mix', node: (
        <>
          <h2 className="wr-h sm wr-in" style={delay(0)}>
            {f.trades && b.trades
              ? (f.s.net >= b.s.net ? 'Rules paid.' : 'Off-plan paid more.')
              : f.trades ? 'Not one rule broken.' : 'No day on plan.'}
          </h2>
          <div className="wr-pair">
            <div className="wr-in" style={delay(250)}>
              <p className="wr-kick">When you followed the rules</p>
              {f.trades ? <p className="wr-fig"><Amount v={f.s.net} currency={currency} /></p> : <p className="wr-fig none">—</p>}
              <p className="wr-sub">{f.trades ? `${plural(f.trades, 'trade')} · ${f.s.winRate != null ? pct(f.s.winRate, 0) : '—'} win rate` : 'No trades'}</p>
            </div>
            <div className="wr-in" style={delay(450)}>
              <p className="wr-kick">When you broke them</p>
              {b.trades ? <p className="wr-fig"><Amount v={b.s.net} currency={currency} /></p> : <p className="wr-fig none">—</p>}
              <p className="wr-sub">{b.trades ? `${plural(b.trades, 'trade')} · ${b.s.winRate != null ? pct(b.s.winRate, 0) : '—'} win rate` : 'No trades'}</p>
            </div>
          </div>
          {f.trades > 0 && b.trades > 0 && f.s.net < b.s.net && <p className="wr-sub wr-in" style={delay(800)}>One {noun} of it is not an edge.</p>}
        </>
      ) });
    }

    if (best && worst && best.key !== worst.key) {
      const day = (c: DayCard, label: string, d: number) => (
        <div className={`wr-day wr-in ${c.cover ? 'has-img' : ''}`} style={delay(d)}>
          <TradeCover image={c.cover} pnl={c.pnl} currency={currency} alt={`Chart from ${weekday(c.date)}`} />
          <div className="top"><b>{label}</b><span>{new Intl.DateTimeFormat('en-US', { weekday: 'long', day: 'numeric', month: 'short' }).format(c.date)}</span></div>
          {c.cover && <span className={`fig ${tone(c.pnl)}`}>{money(c.pnl, currency, { sign: true, decimals: 0, mode })}</span>}
        </div>
      );
      out.push({ id: 'days', tone: 'blue', node: (
        <>
          <h2 className="wr-h sm wr-in" style={delay(0)}>Your best and toughest days</h2>
          <div className="wr-days">{day(best, 'Best day', 200)}{day(worst, 'Toughest day', 420)}</div>
        </>
      ) });
    }

    out.push({ id: 'card', tone: rateTone, node: (
      <>
        <div className="wr-card wr-in" ref={cardRef} style={delay(0)}>
          <div className="head"><Mark size={26} /><span>IFVG Journal</span></div>
          <p className="wr-kick">My {noun} in trading</p>
          <p className="range">{range}</p>
          <dl>
            <div><dt>Trades</dt><dd>{all.count}</dd></div>
            <div><dt>{all.flat > 0 ? 'Wins · losses · flat' : 'Wins · losses'}</dt><dd><span className="pos">{all.wins}</span> · <span className="neg">{all.losses}</span>{all.flat > 0 && <> · {all.flat}</>}</dd></div>
            <div><dt>Net</dt><dd><Amount v={all.net} currency={currency} /></dd></div>
          </dl>
          {rate != null && (
            <div className="rate">
              <span className="v">{Math.round(rate)}%</span>
              <span className="l">follow rate<small>{onPlanLine(st.followed.trades, st.reviewedTrades)}</small></span>
            </div>
          )}
          <div className={`chips ${span}`} aria-hidden="true">
            {cards.map((c) => (
              <span key={c.key} className={reviews[c.key] ?? 'open'} title={c.key}>
                {span === 'week' && <em>{weekday(c.date).slice(0, 3)}</em>}
                {reviews[c.key] === 'followed' ? <Check /> : reviews[c.key] === 'broke' ? <X /> : null}
              </span>
            ))}
          </div>
        </div>
        <div className="wr-actions wr-in" style={delay(300)}>
          <button className="wr-btn primary" onClick={saveImage} disabled={save === 'busy'}>
            <Download />{save === 'busy' ? 'Saving…' : save === 'done' ? 'Saved' : save === 'error' ? 'Try again' : 'Save image'}
          </button>
          <button className="wr-btn" onClick={() => goTo(0)}><RotateCcw />Replay</button>
        </div>
        {storage !== 'sample' && <p className="wr-saved wr-in" style={delay(500)}><Check />{storage === 'cloud' ? 'Saved to your journal' : 'Saved on this device'}</p>}
        {save === 'error' && <p className="wr-saved err" role="alert">Couldn't make the image. Try again, or take a screenshot.</p>}
      </>
    ) });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `goTo` is stable below; `mode` is here so amounts rebuild when the header switch changes
  }, [st, trades, cards, reviews, best, worst, rate, rateTone, streak, noun, range, currency, small, span, storage, save, mode]);

  const [idx, setIdx] = useState(0);
  const [held, setHeld] = useState(false);
  const last = slides.length - 1;
  const goTo = (i: number) => setIdx(Math.max(0, Math.min(last, i)));

  const frame = useRef<HTMLDivElement>(null);
  const press = useRef<{ t: number } | null>(null);
  const onDown = (e: ReactPointerEvent) => {
    if ((e.target as HTMLElement).closest('button, a')) return;
    press.current = { t: e.timeStamp };
    setHeld(true);
  };
  const release = (e: ReactPointerEvent | null) => {
    const p = press.current;
    press.current = null;
    setHeld(false);
    if (!p || !e) return;
    if (e.timeStamp - p.t < 280) {
      const r = frame.current!.getBoundingClientRect();
      goTo(e.clientX - r.left < r.width * 0.33 ? idx - 1 : idx + 1);
    }
  };

  // Keys, scroll lock, and focus: the story is a modal.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    frame.current?.focus();
    return () => { document.body.style.overflow = prev; opener?.focus?.(); };
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') { e.preventDefault(); setIdx((i) => Math.min(last, i + 1)); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
      else if (e.key === 'Tab') {
        const els = [...(frame.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? [])];
        if (!els.length) { e.preventDefault(); return; }
        const i = els.indexOf(document.activeElement as HTMLElement);
        e.preventDefault();
        els[(i + (e.shiftKey ? -1 : 1) + els.length) % els.length].focus();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [last, onClose]);

  const slide = slides[idx];
  return createPortal(
    <div className="wr-root" role="dialog" aria-modal="true" aria-label={`Your ${noun} in trading`}>
      <div className="wr-scrim" onClick={onClose} />
      <div ref={frame} tabIndex={-1} className={`wr-frame ${held ? 'is-held' : ''}`}
        onPointerDown={onDown} onPointerUp={release} onPointerCancel={() => release(null)} onPointerLeave={() => { if (press.current) release(null); }}>
        <div className="wr-bars" aria-hidden="true">
          {slides.map((s, i) => (
            <i key={s.id} className={i < idx ? 'done' : i === idx ? 'now' : ''}>
              {i === idx && <b key={idx} className={still || i === last ? 'full' : ''} style={{ animationDuration: `${SLIDE_MS}ms` }} onAnimationEnd={() => { if (i < last) setIdx(i + 1); }} />}
            </i>
          ))}
        </div>
        <button className="wr-close" onClick={onClose} aria-label="Close"><X /></button>
        <section className="wr-slide" key={slide.id} data-tone={slide.tone} aria-live="polite">{slide.node}</section>
      </div>
    </div>,
    document.body,
  );
}

const onPlanLine = (followed: number, of: number) => `${followed} of ${plural(of, 'trade')} on plan`;
