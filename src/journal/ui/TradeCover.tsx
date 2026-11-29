// The picture on a card: the chart the trader attached, or, when there is none, the result itself set large on a
// faint green (profit) or red (loss) wash. The figure follows the header's $ / % / hidden switch like every other amount.

import { useEffect, useState } from 'react';
import { money, tone } from '../format';
import { useViewMode } from '../view';
import './cover.css';

export function TradeCover({ image, pnl, currency = 'USD', base, alt = '' }: {
  image?: string | null;
  pnl: number | null;
  currency?: string;
  /** Starting balance of the account, for percent view when the amount belongs to one account. */
  base?: number;
  alt?: string;
}) {
  const mode = useViewMode();
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [image]); // a new image gets its own chance to load

  if (image && !broken) {
    return <img className="j-cover-img" src={image} alt={alt} loading="lazy" draggable={false} onError={() => setBroken(true)} />;
  }
  const t = tone(pnl);
  return (
    <div className={`j-cover ${t}`} aria-hidden="true">
      <span className="fig">{pnl == null ? '—' : money(pnl, currency, { sign: true, decimals: 0, base, mode })}</span>
    </div>
  );
}
