// Under the swipe deck: the days already answered, in the two groups. Each row can be flipped to the other group
// or sent back to the deck, so a swipe made by mistake is never final.

import { ArrowLeftRight, CircleCheck, CircleX, Undo2 } from 'lucide-react';
import { shortDate } from '../../format';
import { Pill, PnL } from '../../ui/kit';
import { TradeCover } from '../../ui/TradeCover';
import { LANE_TITLE, days, laneStat, weekday, type DayCard, type Verdict, type Zone } from './model';

const GROUPS: { verdict: Verdict; other: Verdict; Icon: typeof CircleCheck }[] = [
  { verdict: 'followed', other: 'broke', Icon: CircleCheck },
  { verdict: 'broke', other: 'followed', Icon: CircleX },
];

export function SortedList({ followed, broke, currency, onPlace }: {
  followed: DayCard[];
  broke: DayCard[];
  currency: string;
  onPlace: (key: string, to: Zone) => void;
}) {
  if (!followed.length && !broke.length) return null;
  return (
    <div className="rv-sorted">
      {GROUPS.map(({ verdict, other, Icon }) => {
        const list = verdict === 'followed' ? followed : broke;
        if (!list.length) return null;
        const st = laneStat(list);
        return (
          <section key={verdict} className={`rv-lane rv-sum ${verdict}`} aria-labelledby={`rv-sum-${verdict}`}>
            <header>
              <h2 id={`rv-sum-${verdict}`}><Icon aria-hidden="true" />{LANE_TITLE[verdict]}</h2>
              <span className="j-meta">{days(st.days)} · <PnL v={st.net} currency={currency} decimals={0} /></span>
            </header>
            <ul role="list">
              {list.map((c) => {
                const name = `${weekday(c.date)}, ${shortDate(c.date)}`;
                return (
                  <li key={c.key}>
                    <span className="rv-thumb"><TradeCover image={c.cover} pnl={c.pnl} currency={currency} alt="" /></span>
                    <span className="d"><b>{weekday(c.date)}</b><span className="j-mono">{shortDate(c.date)}</span></span>
                    {c.result === 'win' ? <Pill kind="pos">Win</Pill> : c.result === 'loss' ? <Pill kind="neg">Loss</Pill> : <Pill>Flat</Pill>}
                    <span className="v"><PnL v={c.pnl} currency={currency} decimals={0} /></span>
                    <button onClick={() => onPlace(c.key, other)} aria-label={`${name}: move to ${LANE_TITLE[other]}`} title={`Move to ${LANE_TITLE[other]}`}><ArrowLeftRight /></button>
                    <button onClick={() => onPlace(c.key, 'tray')} aria-label={`${name}: review again`} title="Review again"><Undo2 /></button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
