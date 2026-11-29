// The phone's way of reviewing: one day at a time, Tinder-style.
// Swipe the top card right if you followed your rules that day, left if you broke them. The two round buttons and
// the arrow keys do the same, and the middle button takes the last answer back.
//
// The deck is the days still waiting (`cards`, oldest first). A swipe flies the card off, then reports the answer
// through `onPlace`, which removes it from `cards` and brings the next one up.

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { Check, Undo2, X } from 'lucide-react';
import { days, weekday, type DayCard, type Zone } from './model';
import { CardFace } from './parts';
import { shortDate } from '../../format';

const FLY_MS = 230;
const STACK = 3;

type Dir = 1 | -1;
const verdictOf = (d: Dir): Zone => (d === 1 ? 'followed' : 'broke');

export function SwipeDeck({ cards, sortedCount, lastSorted, isSorted, currency, onPlace, finishLabel, onFinish }: {
  /** Days still to review, oldest first. */
  cards: DayCard[];
  sortedCount: number;
  /** The most recently dated day that has an answer: what Undo reaches for when this visit has none of its own. */
  lastSorted: string | null;
  /** Whether a day currently has an answer (it may have been moved since the swipe). */
  isSorted: (key: string) => boolean;
  currency: string;
  onPlace: (key: string, to: Zone) => void;
  /** Shown once every day is answered: saves the review and opens the replay. */
  finishLabel: string;
  onFinish: () => void;
}) {
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const [fly, setFly] = useState<{ key: string; dir: Dir; dy: number } | null>(null);
  const press = useRef<{ id: number; x: number; y: number; lastX: number; lastT: number; vx: number; w: number } | null>(null);
  const history = useRef<string[]>([]);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const top = cards[0] ?? null;
  const flying = fly != null;

  const commit = useCallback((dir: Dir, dy = 0) => {
    if (!top || flying) return;
    const day = top.key;
    setFly({ key: day, dir, dy });
    if ('vibrate' in navigator) navigator.vibrate?.(8);
    timer.current = window.setTimeout(() => {
      history.current.push(day);
      onPlace(day, verdictOf(dir));
      setFly(null);
      setDrag(null);
    }, FLY_MS);
  }, [top, flying, onPlace]);

  const undo = useCallback(() => {
    if (flying) return;
    let back: string | null | undefined = history.current.pop();
    while (back && !isSorted(back)) back = history.current.pop();
    back ??= lastSorted;
    if (back) onPlace(back, 'tray');
  }, [flying, lastSorted, isSorted, onPlace]);

  const down = (e: ReactPointerEvent<HTMLElement>) => {
    if (flying || (e.pointerType === 'mouse' && e.button !== 0)) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the pointer ended already */ }
    press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, lastT: e.timeStamp, vx: 0, w: e.currentTarget.getBoundingClientRect().width };
    setDrag({ dx: 0, dy: 0 });
  };
  const move = (e: ReactPointerEvent<HTMLElement>) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    const dt = Math.max(1, e.timeStamp - p.lastT);
    p.vx = 0.8 * p.vx + 0.2 * ((e.clientX - p.lastX) / dt); // smoothed px per ms
    p.lastX = e.clientX; p.lastT = e.timeStamp;
    setDrag({ dx: e.clientX - p.x, dy: e.clientY - p.y });
  };
  const up = (e: ReactPointerEvent<HTMLElement>) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    press.current = null;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    // Far enough, or a quick flick.
    if (Math.abs(dx) > p.w * 0.28 || (Math.abs(p.vx) > 0.55 && Math.abs(dx) > 36)) commit(dx > 0 ? 1 : -1, dy);
    else setDrag(null);
  };
  const cancel = (e: ReactPointerEvent<HTMLElement>) => {
    if (press.current?.id !== e.pointerId) return;
    press.current = null;
    setDrag(null);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); commit(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); commit(-1); }
    else if (e.key === 'Backspace' || e.key === 'z') { e.preventDefault(); undo(); }
  };

  // How far along the swipe is (0 to 1), and which way. A card in flight counts as all the way.
  const dx = fly ? fly.dir * 999 : drag?.dx ?? 0;
  const progress = Math.min(1, Math.abs(dx) / 110);
  const dir: Dir | 0 = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  const stack = cards.slice(0, STACK);
  const name = top ? `${weekday(top.date)}, ${shortDate(top.date)}` : '';

  const topStyle = (): React.CSSProperties => {
    if (fly) return { transform: `translate(${fly.dir * 520}px, ${fly.dy * 0.4}px) rotate(${fly.dir * 28}deg)`, opacity: 0, transition: `transform ${FLY_MS}ms cubic-bezier(0.3, 0, 0.9, 0.6), opacity ${FLY_MS}ms ease-in` };
    if (drag) return { transform: `translate(${drag.dx}px, ${drag.dy * 0.35}px) rotate(${drag.dx / 16}deg)`, transition: 'none' };
    return { transform: 'translate(0, 0) rotate(0deg)', transition: 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1)' };
  };

  return (
    <section className="rv-deck" aria-label="Swipe through your days">
      <p className="j-meta rv-deck-count" aria-hidden={!top}>{top ? `${days(cards.length)} to go` : sortedCount ? 'All sorted' : ''}</p>

      <div className="rv-deck-focus" tabIndex={0} role="group" onKeyDown={onKey}
        aria-label={top ? `${name}. Press the right arrow if you followed your rules, the left arrow if you broke them.` : 'No days left to review.'}>
        <div className={`rv-stack ${top ? '' : 'is-done'}`}>
          {top ? [...stack].reverse().map((c) => {
            const i = stack.indexOf(c);
            if (i === 0) {
              return (
                <div key={c.key} className={`rv-card rv-swipe ${c.cover ? 'has-img' : ''} ${drag ? 'is-held' : ''}`} style={topStyle()}
                  onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onContextMenu={(e) => e.preventDefault()} onDragStart={(e) => e.preventDefault()}>
                  <CardFace card={c} zone="tray" currency={currency} ghost />
                  <span className="rv-wash followed" style={{ opacity: dir === 1 ? progress * 0.55 : 0 }} aria-hidden="true" />
                  <span className="rv-wash broke" style={{ opacity: dir === -1 ? progress * 0.55 : 0 }} aria-hidden="true" />
                  <span className="rv-stamp followed" style={{ opacity: dir === 1 ? progress : 0 }} aria-hidden="true">Followed</span>
                  <span className="rv-stamp broke" style={{ opacity: dir === -1 ? progress : 0 }} aria-hidden="true">Broke</span>
                </div>
              );
            }
            // The cards behind sit lower and smaller; the next one grows toward the front as the top one leaves.
            const lift = i === 1 ? progress : 0;
            return (
              <div key={c.key} className={`rv-card rv-behind ${c.cover ? 'has-img' : ''}`} aria-hidden="true"
                style={{ transform: `translateY(${(i - lift) * 16}px) scale(${1 - (i - lift) * 0.06})`, filter: `brightness(${1 - (i - lift) * 0.14})`, transition: drag ? 'none' : 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1), filter 300ms ease' }}>
                <CardFace card={c} zone="tray" currency={currency} ghost />
              </div>
            );
          }) : (
            <div className="rv-deck-done">
              <b>{sortedCount ? 'Every day is sorted' : 'Nothing to review'}</b>
              {sortedCount > 0 && (
                <>
                  <span className="j-meta">Your answers are listed below. Change any of them there.</span>
                  <button className="j-btn primary" onClick={onFinish}>{finishLabel}</button>
                  <button className="j-btn ghost" onClick={undo} disabled={flying || !lastSorted}><Undo2 /> Undo last answer</button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {top && (
        <>
          <div className="rv-hints" aria-hidden="true">
            <span className={`broke ${dir === -1 ? 'on' : ''}`}>← Broke the rules</span>
            <span className={`followed ${dir === 1 ? 'on' : ''}`}>Followed the rules →</span>
          </div>

          <div className="rv-deck-btns">
            <button className="no" onClick={() => commit(-1)} disabled={flying} aria-label={`${name}: broke the rules`}><X /></button>
            <button className="undo" onClick={undo} disabled={flying || !lastSorted} aria-label="Undo the last answer"><Undo2 /></button>
            <button className="ok" onClick={() => commit(1)} disabled={flying} aria-label={`${name}: followed the rules`}><Check /></button>
          </div>
        </>
      )}
    </section>
  );
}
