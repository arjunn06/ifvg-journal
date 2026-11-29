// Pointer-based drag for the review cards. Native HTML5 drag-and-drop does not fire on touch screens, and this
// page is used on phones, so the drag is built from pointer events instead.
//
//   mouse / pen   press and move 4px: the card lifts
//   touch         press and hold 200ms: the card lifts (moving earlier means "scroll", and the drag never starts)
//
// The hook only tracks the gesture. It reports where the card is and which zone (`[data-zone]`) is under it, and
// calls `onDrop(key, zone)` on release over a zone. The caller draws the lifted card from `active`.
// Every card also has buttons that do the same move, so nothing depends on dragging.

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Zone } from './model';

export interface ActiveDrag {
  key: string;
  /** Pointer position. */
  x: number; y: number;
  /** Where inside the card the pointer took hold, and the card's size, so the lifted copy sits under the finger. */
  ox: number; oy: number; w: number; h: number;
  over: Zone | null;
}

interface Pending { key: string; id: number; sx: number; sy: number; ox: number; oy: number; w: number; h: number; touch: boolean; timer: number }

const MOUSE_SLOP = 4;
const TOUCH_SLOP = 8;
const HOLD_MS = 200;
const EDGE = 84;

const zoneAt = (x: number, y: number): Zone | null => {
  const z = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-zone]')?.dataset.zone;
  return z === 'tray' || z === 'followed' || z === 'broke' ? z : null;
};

export function useCardDrag(onDrop: (key: string, to: Zone) => void) {
  const [active, setActive] = useState<ActiveDrag | null>(null);
  const pending = useRef<Pending | null>(null);
  const drag = useRef<ActiveDrag | null>(null);
  const raf = useRef(0);
  const drop = useRef(onDrop);
  drop.current = onDrop;

  const noScroll = useCallback((e: TouchEvent) => { if (e.cancelable) e.preventDefault(); }, []);

  const finish = useCallback((commit: boolean) => {
    const p = pending.current;
    if (p) window.clearTimeout(p.timer);
    const d = drag.current;
    pending.current = null;
    drag.current = null;
    cancelAnimationFrame(raf.current);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('keydown', key);
    window.removeEventListener('touchmove', noScroll);
    document.documentElement.classList.remove('rv-dragging');
    setActive(null);
    if (commit && d?.over) drop.current(d.key, d.over);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The handlers refer to each other; `handlers` keeps one stable copy so add/removeEventListener see the same functions.
  const h = useRef({ move: (_e: PointerEvent) => {}, up: (_e: PointerEvent) => {}, cancel: () => {}, key: (_e: KeyboardEvent) => {} });
  const move = useCallback((e: PointerEvent) => h.current.move(e), []);
  const up = useCallback((e: PointerEvent) => h.current.up(e), []);
  const cancel = useCallback(() => h.current.cancel(), []);
  const key = useCallback((e: KeyboardEvent) => h.current.key(e), []);

  const lift = useCallback((p: Pending, x: number, y: number) => {
    if (drag.current) return;
    window.clearTimeout(p.timer);
    const d: ActiveDrag = { key: p.key, x, y, ox: p.ox, oy: p.oy, w: p.w, h: p.h, over: zoneAt(x, y) };
    drag.current = d;
    document.documentElement.classList.add('rv-dragging');
    window.addEventListener('touchmove', noScroll, { passive: false });
    setActive(d);
    if (p.touch && 'vibrate' in navigator) navigator.vibrate?.(8);
    const tick = () => {
      const cur = drag.current;
      if (!cur) return;
      // Near the top or bottom edge the page scrolls, so a day can be carried to a lane that is off screen.
      const vh = window.innerHeight;
      const speed = cur.y < EDGE ? -Math.ceil((EDGE - cur.y) / 6) : cur.y > vh - EDGE ? Math.ceil((cur.y - (vh - EDGE)) / 6) : 0;
      if (speed) {
        window.scrollBy(0, speed);
        const over = zoneAt(cur.x, cur.y);
        if (over !== cur.over) { drag.current = { ...cur, over }; setActive(drag.current); }
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [noScroll]);

  h.current.move = (e) => {
    const p = pending.current;
    if (!p || e.pointerId !== p.id) return;
    if (drag.current) {
      drag.current = { ...drag.current, x: e.clientX, y: e.clientY, over: zoneAt(e.clientX, e.clientY) };
      setActive(drag.current);
      return;
    }
    const dist = Math.hypot(e.clientX - p.sx, e.clientY - p.sy);
    if (p.touch) { if (dist > TOUCH_SLOP) finish(false); } // the finger moved before the hold: it is a scroll
    else if (dist > MOUSE_SLOP) lift(p, e.clientX, e.clientY);
  };
  h.current.up = (e) => {
    const p = pending.current;
    if (!p || e.pointerId !== p.id) return;
    if (drag.current) drag.current = { ...drag.current, over: zoneAt(e.clientX, e.clientY) };
    finish(true);
  };
  h.current.cancel = () => finish(false);
  h.current.key = (e) => { if (e.key === 'Escape' && drag.current) finish(false); };

  useEffect(() => () => finish(false), [finish]);

  /** Spread on a card. Presses on buttons and links are left alone so their own clicks work. */
  const grab = useCallback((cardKey: string) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      if (pending.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if ((e.target as HTMLElement).closest('button, a, input, textarea, select')) return;
      const r = e.currentTarget.getBoundingClientRect();
      const p: Pending = { key: cardKey, id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: e.clientX - r.left, oy: e.clientY - r.top, w: r.width, h: r.height, touch: e.pointerType === 'touch', timer: 0 };
      pending.current = p;
      if (p.touch) p.timer = window.setTimeout(() => lift(p, p.sx, p.sy), HOLD_MS);
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', cancel);
      window.addEventListener('keydown', key);
    },
    onDragStart: (e: React.DragEvent) => e.preventDefault(),
    onContextMenu: (e: React.MouseEvent) => { if (drag.current || pending.current?.touch) e.preventDefault(); },
  }), [lift, move, up, cancel, key]);

  return { active, grab };
}
