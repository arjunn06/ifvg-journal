// Pieces of a day card shared by the desktop board (Review.tsx) and the phone's swipe deck (SwipeDeck.tsx).

import { Check, X } from 'lucide-react';
import { money, shortDate, tone } from '../../format';
import { useViewMode } from '../../view';
import { Pill } from '../../ui/kit';
import { TradeCover } from '../../ui/TradeCover';
import { weekday, LANE_TITLE, type DayCard, type Zone } from './model';

export interface FaceProps {
  card: DayCard;
  zone: Zone;
  currency: string;
  /** A lifted copy under the pointer: no buttons, nothing to tab to. */
  ghost?: boolean;
  onPlace?: (key: string, to: Zone) => void;
}

export function CardFace({ card, zone, currency, ghost, onPlace }: FaceProps) {
  const mode = useViewMode();
  const dow = weekday(card.date);
  const name = `${dow}, ${shortDate(card.date)}`;
  const n = card.trades.length;
  const t = tone(card.pnl);
  return (
    <>
      <TradeCover image={card.cover} pnl={card.pnl} currency={currency} alt={`Chart from your trade on ${name}`} />
      <div className="rv-top">
        <div className="rv-day"><b>{dow}</b><span className="j-mono">{shortDate(card.date)}</span></div>
        {!ghost && zone === 'tray' && (
          <div className="rv-acts">
            <button className="ok" onClick={() => onPlace?.(card.key, 'followed')} aria-label={`${name}: followed the rules`} title="Followed the rules"><Check /></button>
            <button className="no" onClick={() => onPlace?.(card.key, 'broke')} aria-label={`${name}: broke the rules`} title="Broke the rules"><X /></button>
          </div>
        )}
        {!ghost && zone !== 'tray' && (
          <button className={`rv-badge ${zone}`} onClick={() => onPlace?.(card.key, 'tray')} aria-label={`${name} is in ${LANE_TITLE[zone]}. Move it back to review.`} title="Move back to review">
            {zone === 'followed' ? <Check /> : <X />}
          </button>
        )}
        {ghost && <span className={`rv-badge ${zone === 'tray' ? 'idle' : zone}`} aria-hidden="true">{zone === 'followed' ? <Check /> : zone === 'broke' ? <X /> : null}</span>}
      </div>
      <div className="rv-foot">
        {card.result === 'win' ? <Pill kind="pos">Win</Pill> : card.result === 'loss' ? <Pill kind="neg">Loss</Pill> : <Pill>Flat</Pill>}
        {card.cover
          ? <span className={`rv-fig ${t}`}>{money(card.pnl, currency, { sign: true, decimals: 0, mode })}</span>
          : <span className="rv-count">{n} {n === 1 ? 'trade' : 'trades'}</span>}
      </div>
    </>
  );
}

