// Review. The question this screen answers: "Which days did I trade by my rules, and which did I break them on?"
// Every trading day of the week (or month) is a card. Drag a card into "Followed the rules" or "Broke the rules";
// the buttons on each card do the same for keyboard and touch. The result of each lane is the finding.

import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, CircleCheck, CircleX } from 'lucide-react';
import { useJournal } from '../JournalProvider';
import { shortDate } from '../format';
import { Empty, ErrorBlock, PageHeader, Panel, PnL, Skel, Tabs } from '../ui/kit';
import {
  LANE_TITLE, dayCards, days, endOfSpan, laneStat, shiftSpan, spanLabel, startOfSpan, weekday,
  type DayCard, type Span, type Verdict, type Zone,
} from './review/model';
import { CardFace, type FaceProps } from './review/parts';
import { SortedList } from './review/SortedList';
import { SwipeDeck } from './review/SwipeDeck';
import { Wrapped } from './review/Wrapped';
import { useDayReviews } from './review/useDayReviews';
import { useMedia } from './review/useMedia';
import { useCardDrag, type ActiveDrag } from './review/useCardDrag';
import './Review.css';

const LANES: { verdict: Verdict; title: string; Icon: typeof CircleCheck }[] = [
  { verdict: 'followed', title: 'Followed the rules', Icon: CircleCheck },
  { verdict: 'broke', title: 'Broke the rules', Icon: CircleX },
];
function Card({ card, zone, currency, lifted, grab, onPlace }: FaceProps & { lifted: boolean; grab: ReturnType<typeof useCardDrag>['grab'] }) {
  return (
    <li className={`rv-card ${card.cover ? 'has-img' : ''} ${lifted ? 'is-lifted' : ''}`} data-key={card.key} {...grab(card.key)}>
      <CardFace card={card} zone={zone} currency={currency} onPlace={onPlace} />
    </li>
  );
}

function Grid({ cards, zone, currency, active, grab, onPlace }: {
  cards: DayCard[]; zone: Zone; currency: string; active: ActiveDrag | null; grab: ReturnType<typeof useCardDrag>['grab']; onPlace: (key: string, to: Zone) => void;
}) {
  return (
    <ul className="rv-grid" role="list">
      {cards.map((c) => <Card key={c.key} card={c} zone={zone} currency={currency} lifted={active?.key === c.key} grab={grab} onPlace={onPlace} />)}
    </ul>
  );
}

function Loading({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} sub={<Skel w={320} />} />
      <Panel title="To review">
        <div className="rv-grid">{Array.from({ length: 5 }).map((_, i) => <span key={i} className="j-skel rv-skel" />)}</div>
      </Panel>
    </>
  );
}

export default function Review() {
  const [params, setParams] = useSearchParams();
  const span: Span = params.get('view') === 'month' ? 'month' : 'week';
  const { scopeTrades, scopeAccounts, loading, error, refresh } = useJournal();
  const { reviews, set, loading: reviewsLoading, storage, error: saveError } = useDayReviews();
  const [anchor, setAnchor] = useState(() => new Date());
  const [said, setSaid] = useState('');
  const [replay, setReplay] = useState(false);

  const now = new Date();
  const from = startOfSpan(span, anchor);
  const to = endOfSpan(span, from);
  const current = startOfSpan(span, now).getTime() === from.getTime();
  const currency = scopeAccounts[0]?.currency ?? 'USD';
  const noun = span === 'week' ? 'week' : 'month';

  const cards = useMemo(() => dayCards(scopeTrades, from, to), [scopeTrades, from.getTime(), to.getTime()]); // eslint-disable-line react-hooks/exhaustive-deps
  const byKey = useMemo(() => new Map(cards.map((c) => [c.key, c])), [cards]);
  const lane = (z: Zone) => cards.filter((c) => (reviews[c.key] ?? 'tray') === z);
  const tray = lane('tray'), followed = lane('followed'), broke = lane('broke');

  const place = useCallback((key: string, to: Zone) => {
    const card = byKey.get(key);
    if (!card || (reviews[key] ?? 'tray') === to) return;
    set(key, to === 'tray' ? null : to);
    setSaid(`${weekday(card.date)}, ${shortDate(card.date)} ${to === 'tray' ? 'is back in review' : `moved to ${LANE_TITLE[to]}`}.`);
  }, [byKey, reviews, set]);

  // On a phone the days come one at a time to swipe; everywhere else they are cards to drag between lanes.
  const deck = useMedia('(max-width: 860px)');
  const isSorted = useCallback((k: string) => k in reviews, [reviews]);
  const lastSorted = [...followed, ...broke].map((c) => c.key).sort().pop() ?? null;

  const { active, grab } = useCardDrag(place);
  const over = active?.over ?? null;
  const lifted = active ? byKey.get(active.key) ?? null : null;

  const setSpan = (s: Span) => setParams(s === 'week' ? {} : { view: s }, { replace: true });
  const step = (n: number) => setAnchor(shiftSpan(span, from, n));

  const title = span === 'week' ? 'Review your week' : 'Review your month';
  if (loading || reviewsLoading) return <Loading title={title} />;

  const fs = laneStat(followed), bs = laneStat(broke);
  const sorted = followed.length + broke.length;
  const total = laneStat(cards);

  let sub: ReactNode;
  if (!cards.length) sub = `No closed trades ${current ? `this ${noun}` : `in this ${noun}`}.`;
  else if (!sorted) sub = <>{days(cards.length)} traded, net <PnL v={total.net} currency={currency} decimals={0} />. {deck ? 'Swipe right if you followed your rules that day, left if you broke them.' : 'Drag each day into the lane it belongs in.'}</>;
  else if (sorted < cards.length) sub = <>{sorted} of {cards.length} days sorted. {tray.length === 1 ? 'One day is' : `${tray.length} days are`} still to review.</>;
  else {
    sub = (
      <>
        {fs.days > 0 && <>Followed the rules on {fs.days} of {days(cards.length)}: net <PnL v={fs.net} currency={currency} decimals={0} />. </>}
        {bs.days > 0 && <>{fs.days > 0 ? `Broke them on ${bs.days}` : `Broke the rules on all ${days(cards.length)}`}: net <PnL v={bs.net} currency={currency} decimals={0} />.</>}
      </>
    );
  }

  const controls = (
    <>
      <Tabs inline label="Review period" value={span} onChange={setSpan} items={[{ key: 'week', label: 'Week' }, { key: 'month', label: 'Month' }]} />
      <span className="rv-nav">
        <button className="j-icon-btn" onClick={() => step(-1)} aria-label={`Previous ${noun}`}><ChevronLeft /></button>
        <span className="rv-range" aria-live="polite">{spanLabel(span, from, now)}</span>
        <button className="j-icon-btn" onClick={() => step(1)} aria-label={`Next ${noun}`} disabled={current} style={current ? { opacity: 0.35 } : undefined}><ChevronRight /></button>
      </span>
      {/* On the phone the deck wants the room: Today only shows once you have left the current period. */}
      {!(deck && current) && <button className="j-btn" onClick={() => setAnchor(new Date())} disabled={current}>Today</button>}
    </>
  );

  return (
    <div className={`rv ${deck ? 'is-deck' : span === 'month' ? 'month' : ''}`}>
      <PageHeader title={title} sub={sub} actions={controls} />
      {error && <ErrorBlock message={`Couldn't load your journal: ${error}`} onRetry={refresh} />}
      {saveError && <ErrorBlock message={saveError} />}

      {!cards.length ? (
        <Panel>
          <Empty>{scopeTrades.length ? `No closed trades ${current ? `this ${noun}` : `in this ${noun}`}.` : 'Log a trade and its day shows up here as a card.'}</Empty>
          <div className="rv-after">
            {scopeTrades.length > 0 && <button className="j-link" onClick={() => step(-1)}>Go to the previous {noun}</button>}
            <Link className="j-link" to="/trades">Open the journal</Link>
          </div>
        </Panel>
      ) : deck ? (
        <>
          <SwipeDeck cards={tray} sortedCount={sorted} lastSorted={lastSorted} isSorted={isSorted} currency={currency} onPlace={place} finishLabel={`Save and see your ${noun}`} onFinish={() => setReplay(true)} />
          <SortedList followed={followed} broke={broke} currency={currency} onPlace={place} />
          {storage === 'device' && <p className="j-meta rv-note">Your answers are saved on this device only.</p>}
        </>
      ) : (
        <>
          <section className="j-panel rv-tray" data-zone="tray" data-over={over === 'tray'} aria-label="Days to review">
            <header>
              <h2>To review</h2>
              <span className="j-meta">{days(tray.length)}</span>
            </header>
            {tray.length
              ? <Grid cards={tray} zone="tray" currency={currency} active={active} grab={grab} onPlace={place} />
              : (
                <div className="rv-empty rv-finish">
                  <span>Every day is sorted. Drag a card back here to change one.</span>
                  <button className="j-btn primary" onClick={() => setReplay(true)}>Save and see your {noun}</button>
                </div>
              )}
          </section>

          <div className="rv-lanes">
            {LANES.map(({ verdict, title: laneTitle, Icon }) => {
              const list = verdict === 'followed' ? followed : broke;
              const st = verdict === 'followed' ? fs : bs;
              return (
                <section key={verdict} className={`rv-lane ${verdict}`} data-zone={verdict} data-over={over === verdict} aria-labelledby={`rv-${verdict}`}>
                  <header>
                    <h2 id={`rv-${verdict}`}><Icon aria-hidden="true" />{laneTitle}</h2>
                    <span className="j-meta">{days(st.days)}{st.days > 0 && <> · <PnL v={st.net} currency={currency} decimals={0} /></>}</span>
                  </header>
                  {list.length
                    ? <Grid cards={list} zone={verdict} currency={currency} active={active} grab={grab} onPlace={place} />
                    : <p className="rv-empty">{verdict === 'followed' ? 'Drag the days you traded by your rules here.' : 'Drag the days you broke your rules here.'}</p>}
                </section>
              );
            })}
          </div>
          {storage === 'device' && <p className="j-meta rv-note">Your sorting is saved on this device only.</p>}
        </>
      )}

      <p className="rv-live" role="status" aria-live="polite">{said}</p>
      {replay && <Wrapped span={span} from={from} to={to} cards={cards} reviews={reviews} currency={currency} storage={storage} onClose={() => setReplay(false)} />}
      {active && lifted && createPortal(
        <div className={`rv-card is-ghost ${span === 'month' ? 'm' : ''} ${lifted.cover ? 'has-img' : ''}`} aria-hidden="true"
          style={{ width: active.w, height: active.h, transform: `translate3d(${active.x - active.ox}px, ${active.y - active.oy}px, 0) rotate(-2deg) scale(1.04)` }}>
          <CardFace card={lifted} zone={(over ?? (reviews[lifted.key] ?? 'tray')) as Zone} currency={currency} ghost />
        </div>,
        document.body,
      )}
    </div>
  );
}
