import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { money, signed, tone } from '../format';
import { useViewMode } from '../view';
import { PERIODS, type Period } from '../analytics';

/** The IFVG mark: the logo artwork in the text colour (white on the dark ground, ink on the light one), with a little air around it. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="36 32 120 120" fill="none" aria-hidden="true">
      <path d="M53 135L74.5 113.5L96 92L117.5 70.5H139V135H117.5V102.75L85.25 135H53ZM139 70.5H117.5L139 49V70.5Z" fill="var(--text)" />
    </svg>
  );
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="j-title-row">
      <div style={{ minWidth: 0 }}>
        <h1>{title}</h1>
        {sub && <p className="j-sub">{sub}</p>}
      </div>
      {actions && <div className="j-actions">{actions}</div>}
    </div>
  );
}

export function Panel({
  title, meta, action, children, className = '', style,
}: { title?: ReactNode; meta?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <section className={`j-panel ${className}`} style={style}>
      {(title || meta || action) && (
        <header>
          {title && <h2>{title}</h2>}
          <span style={{ display: 'flex', gap: 14, alignItems: 'baseline' }}>
            {meta && <span className="j-meta">{meta}</span>}
            {action}
          </span>
        </header>
      )}
      {children}
    </section>
  );
}

/** `result` is the signed amount a money figure shows: with figures hidden it is all that colours the mask green or red. */
export interface KpiDef { label: string; value: ReactNode; unit?: string; note?: ReactNode; lead?: boolean; tone?: 'pos' | 'neg' | 'flat'; result?: number | null }
export function Kpis({ items }: { items: KpiDef[] }) {
  const mode = useViewMode();
  return (
    <div className={`j-kpis ${items[0]?.lead ? 'has-lead' : ''}`} role="group" aria-label="Key figures"
      style={items[0]?.lead ? ({ '--cols': `minmax(0, 1.5fr) repeat(${items.length - 1}, minmax(0, 1fr))` } as React.CSSProperties) : undefined}>
      {items.map((k) => {
        // A gain stays in ink, except with figures hidden: then green is the only sign it was a gain.
        const t = mode === 'hidden' && k.result != null ? tone(k.result) : k.tone;
        return (
          <div key={k.label} className={`j-kpi ${k.lead ? 'lead' : ''}`}>
            <div className="j-kpi-label">{k.label}</div>
            <div className={`j-kpi-value ${t === 'neg' ? 'j-neg' : t === 'pos' && mode === 'hidden' ? 'j-pos' : ''}`}>{k.value}{k.unit && <small>{k.unit}</small>}</div>
            {k.note && <div className="j-kpi-note">{k.note}</div>}
          </div>
        );
      })}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items, label, inline }: { value: T; onChange: (v: T) => void; items: { key: T; label: string; count?: number }[]; label: string; inline?: boolean }) {
  return (
    <div className={`j-tabs ${inline ? 'tight' : ''}`} role="tablist" aria-label={label}>
      {items.map((i) => (
        <button key={i.key} role="tab" className="j-tab" aria-selected={value === i.key} onClick={() => onChange(i.key)}>
          {i.label}{i.count != null && <span className="j-count">{i.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Range({ value, onChange, options = PERIODS }: { value: Period; onChange: (p: Period) => void; options?: { key: Period; label: string }[] }) {
  return (
    <div className="j-range" role="group" aria-label="Period">
      {options.map((o) => (
        <button key={o.key} aria-pressed={value === o.key} onClick={() => onChange(o.key)}>{o.label}</button>
      ))}
    </div>
  );
}

/**
 * A signed result in the header's chosen view ($, % of starting balance, or a mask). Results take the profit and
 * loss colours; with figures hidden the colour is all that is left, so it is always on then. `base` is the
 * starting balance to divide by in percent view when the amount belongs to one account rather than the scope.
 */
export function PnL({ v, currency = 'USD', decimals = 2, colour = true, base }: { v: number | null | undefined; currency?: string; decimals?: 0 | 2; colour?: boolean; base?: number }) {
  const mode = useViewMode();
  if (v == null) return <span className="j-dim">—</span>;
  const t = tone(v);
  const tinted = colour || mode === 'hidden';
  return <span className={`j-num ${tinted ? (t === 'neg' ? 'j-neg' : t === 'pos' ? 'j-pos' : '') : ''}`}>{money(v, currency, { sign: true, decimals, base, mode })}</span>;
}

export function Signed({ v, digits = 2, suffix = '' }: { v: number | null | undefined; digits?: number; suffix?: string }) {
  if (v == null) return <span className="j-dim">—</span>;
  const t = tone(v);
  return <span className={`j-num ${t === 'neg' ? 'j-neg' : t === 'pos' ? 'j-pos' : ''}`}>{signed(v, digits, suffix)}</span>;
}

export function Pill({ kind, children }: { kind?: 'pos' | 'neg' | 'warn'; children: ReactNode }) {
  return <span className={`j-pill ${kind ?? ''}`}>{children}</span>;
}

const HUES = [205, 155, 38, 350, 95, 185];
export function hueFor(i: number) { return HUES[i % HUES.length]; }
export function Avatar({ name, hue }: { name: string; hue: number }) {
  const ini = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
  // Saturation and lightness come from the theme (--av-bg / --av-fg); only the hue is per account.
  return <span className="j-avatar" style={{ '--h': hue } as CSSProperties} aria-hidden="true">{ini}</span>;
}

export function Empty({ children }: { children: ReactNode }) { return <div className="j-empty">{children}</div>; }

export function Skel({ w = 80, h = 14, r }: { w?: number | string; h?: number; r?: number | string }) {
  return <span className="j-skel" style={{ width: w, height: h, borderRadius: r }} aria-hidden="true" />;
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="j-error" role="alert">
      <span>{message}</span>
      {onRetry && <button className="j-link" style={{ marginLeft: 'auto', color: 'inherit', textDecoration: 'underline' }} onClick={onRetry}>Retry</button>}
    </div>
  );
}

/** Closes on Escape and outside press. */
export function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [open]);
  return { open, setOpen, ref };
}

export function Dialog({
  open, onClose, title, children, footer, wide,
}: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="j-app" style={{ display: 'block', minHeight: 0, background: 'none' }}>
      <div className="j-scrim" onClick={onClose} />
      <div className="j-dialog" role="dialog" aria-modal="true" aria-labelledby={id} style={wide ? { width: 'min(760px, calc(100vw - 32px))' } : undefined}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 id={id}>{title}</h2>
          <button className="j-icon-btn" onClick={onClose} aria-label="Close"><X /></button>
        </header>
        <div className="body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  open, onClose, onConfirm, title, body, confirmLabel = 'Delete',
}: { open: boolean; onClose: () => void; onConfirm: () => void; title: string; body: ReactNode; confirmLabel?: string }) {
  return (
    <Dialog open={open} onClose={onClose} title={title}
      footer={<><button className="j-btn" onClick={onClose}>Cancel</button><button className="j-btn danger" onClick={onConfirm}>{confirmLabel}</button></>}>
      <p style={{ color: 'var(--text-2)' }}>{body}</p>
    </Dialog>
  );
}

/** A thin ranked bar list: label, figures at the right, a 2px proportional bar underneath. */
export function RankList({
  rows,
}: { rows: { key: string; label: ReactNode; value: ReactNode; sub?: ReactNode; share: number }[] }) {
  if (!rows.length) return <Empty>Nothing to rank in this view.</Empty>;
  return (
    <div className="j-rank">
      {rows.map((r, i) => (
        <div key={r.key} className={`j-rank-row ${i === 0 ? 'top' : ''}`}>
          <span className="nm">{r.label}</span>
          <span className="sm j-num">{r.sub}</span>
          <span className="j-num" style={{ minWidth: 72, textAlign: 'right' }}>{r.value}</span>
          <span className="bar"><i style={{ width: `${Math.max(2, Math.min(100, r.share * 100))}%` }} /></span>
        </div>
      ))}
    </div>
  );
}
