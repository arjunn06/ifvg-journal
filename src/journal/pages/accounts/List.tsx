// The accounts table: search, filters, sort, and multi-select with bulk activate, deactivate and delete.
// It lists one tab's accounts (active or inactive). The page above decides which tab, and remounts this on a switch,
// so a search, a filter or a selection never carries over to the other list.

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowUp, Power, Search, Trash2 } from 'lucide-react';
import { useJournal } from '../../JournalProvider';
import { int, money } from '../../format';
import { Avatar, ConfirmDialog, Empty, Panel, Pill, PnL, hueFor } from '../../ui/kit';
import { MiniTrack } from './bits';
import { removeAccounts, setAccountsActive } from './api';
import { DemoReadOnly, kindLabel, type AccountRow } from './model';

type SortKey = 'created' | 'name' | 'equity' | 'result' | 'trades';
type Dir = 'asc' | 'desc';
interface Sort { key: SortKey; dir: Dir }
type ResultFilter = '' | 'profit' | 'loss' | 'breached';

/** Every key in both directions: the Sort menu lists them all, and the column headers walk the same states. */
const SORTS: { key: SortKey; dir: Dir; label: string }[] = [
  { key: 'created', dir: 'asc', label: 'Oldest first' },
  { key: 'created', dir: 'desc', label: 'Newest first' },
  { key: 'name', dir: 'asc', label: 'Name A–Z' },
  { key: 'name', dir: 'desc', label: 'Name Z–A' },
  { key: 'equity', dir: 'desc', label: 'Equity, high to low' },
  { key: 'equity', dir: 'asc', label: 'Equity, low to high' },
  { key: 'result', dir: 'desc', label: 'Result, best first' },
  { key: 'result', dir: 'asc', label: 'Result, worst first' },
  { key: 'trades', dir: 'desc', label: 'Most trades' },
  { key: 'trades', dir: 'asc', label: 'Fewest trades' },
];
const FIRST_DIR: Record<SortKey, Dir> = { created: 'asc', name: 'asc', equity: 'desc', result: 'desc', trades: 'desc' };
const KIND_ORDER = ['Prop', 'Live', 'Demo', 'Paper'];
const NO_BROKER = '__none';

const byName = (a: AccountRow, b: AccountRow) => a.account.name.localeCompare(b.account.name, undefined, { numeric: true, sensitivity: 'base' });
const byCreated = (a: AccountRow, b: AccountRow) => +new Date(a.account.created_at) - +new Date(b.account.created_at);

function compare(sort: Sort) {
  const sign = sort.dir === 'asc' ? 1 : -1;
  return (a: AccountRow, b: AccountRow) => {
    const d = sort.key === 'name' ? byName(a, b)
      : sort.key === 'created' ? byCreated(a, b)
      : sort.key === 'equity' ? a.equity - b.equity
      : sort.key === 'result' ? a.result - b.result
      : a.trades - b.trades;
    return d * sign || byCreated(a, b) || byName(a, b);
  };
}

export function Progress({ r }: { r: AccountRow }) {
  const a = r.account;
  if (r.prop) {
    const p = r.prop;
    const targetPct = p.targetPct ?? 0;
    const room = p.bufferToFloor;
    return (
      <div className="ac-prog">
        {p.target != null && (
          <div><MiniTrack pct={targetPct} label={`${Math.round(targetPct)}% of the profit target`} /><span className="j-num">{Math.round(targetPct)}%</span><span className="j-dim"> to target</span></div>
        )}
        {room != null && a.max_loss_limit != null && (
          <div>
            <MiniTrack pct={r.roomPct ?? 0} tone={room <= 0 ? 'neg' : (r.roomPct ?? 0) < 25 ? 'warn' : 'sig'} label={`${Math.round(r.roomPct ?? 0)}% of the loss limit left`} />
            <span className={`j-num ${room <= 0 ? 'j-neg' : ''}`}>{money(Math.max(0, room), a.currency, { decimals: 0, base: a.initial_balance })}</span><span className="j-dim">{room <= 0 ? ' floor breached' : ' room to floor'}</span>
          </div>
        )}
        {p.target == null && room == null && <span className="j-dim">No limits set</span>}
      </div>
    );
  }
  if (r.goalPct != null && a.equity_goal != null) {
    return (
      <div className="ac-prog">
        <div><MiniTrack pct={r.goalPct} label={`${Math.round(r.goalPct)}% of the equity goal`} /><span className="j-num">{Math.round(r.goalPct)}%</span><span className="j-dim"> to goal</span></div>
        <div><span className="j-dim">Goal </span><span className="j-num">{money(a.equity_goal, a.currency, { decimals: 0, base: a.initial_balance })}</span></div>
      </div>
    );
  }
  return <span className="j-dim">—</span>;
}

/** A checkbox that can show "some". Clicks stay inside it, so a row's own click (open the account) never fires. */
function Pick({ checked, mixed, onChange, label, children }: { checked: boolean; mixed?: boolean; onChange: () => void; label: string; children?: ReactNode }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = !!mixed; }, [mixed]);
  return (
    <label className="j-check ac-pick">
      <input ref={ref} type="checkbox" checked={checked} onChange={onChange} aria-label={label} />
      {children}
    </label>
  );
}

const plural = (n: number, w: string) => `${int(n)} ${w}${n === 1 ? '' : 's'}`;
const stop = (e: React.SyntheticEvent) => e.stopPropagation();

export function AccountsList({ status, rows, otherCount, onOtherTab, onDemo }: {
  status: 'active' | 'inactive';
  rows: AccountRow[]; // this tab's accounts, in the scope the header chose
  otherCount: number; // accounts on the other tab
  onOtherTab: () => void;
  onDemo: () => void;
}) {
  const nav = useNavigate();
  const J = useJournal();
  const other = status === 'active' ? 'inactive' : 'active';

  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const [broker, setBroker] = useState('');
  const [result, setResult] = useState<ResultFilter>('');
  const [sort, setSort] = useState<Sort>({ key: 'created', dir: 'asc' });
  const [sel, setSel] = useState<Set<string>>(() => new Set());
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [flash, setFlash] = useState<{ text: string; toOther: boolean } | null>(null);

  useEffect(() => {
    if (!flash) return;
    const t = window.setTimeout(() => setFlash(null), 7000);
    return () => window.clearTimeout(t);
  }, [flash]);

  const kinds = useMemo(() => KIND_ORDER.filter((k) => rows.some((r) => kindLabel(r.account) === k)), [rows]);
  const brokers = useMemo(
    () => [...new Set(rows.map((r) => r.account.broker?.trim()).filter((b): b is string => !!b))].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })),
    [rows],
  );
  const noBroker = rows.some((r) => !r.account.broker?.trim());
  const anyBreached = rows.some((r) => r.breached);

  const filtersOn = !!(q.trim() || kind || broker || result);
  const clear = () => { setQ(''); setKind(''); setBroker(''); setResult(''); };

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows
      .filter((r) => {
        const a = r.account;
        return (!needle || a.name.toLowerCase().includes(needle) || (a.broker ?? '').toLowerCase().includes(needle) || kindLabel(a).toLowerCase().includes(needle))
          && (!kind || kindLabel(a) === kind)
          && (!broker || (broker === NO_BROKER ? !a.broker?.trim() : a.broker?.trim() === broker))
          && (!result || (result === 'profit' ? r.result > 0 : result === 'loss' ? r.result < 0 : r.breached));
      })
      .sort(compare(sort));
  }, [rows, q, kind, broker, result, sort]);

  // Only what is on screen can stay selected: a bulk action never reaches an account the person cannot see.
  useEffect(() => {
    setSel((s) => {
      if (!s.size) return s;
      const on = new Set(visible.map((r) => r.account.id));
      const keep = new Set([...s].filter((id) => on.has(id)));
      return keep.size === s.size ? s : keep;
    });
  }, [visible]);

  const chosen = useMemo(() => visible.filter((r) => sel.has(r.account.id)), [visible, sel]);
  const allOn = visible.length > 0 && chosen.length === visible.length;
  const someOn = chosen.length > 0 && !allOn;
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleAll = () => setSel(allOn ? new Set() : new Set(visible.map((r) => r.account.id)));

  const clickSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: FIRST_DIR[key] }));
  const head = (key: SortKey, label: string, o: { n?: boolean; id?: boolean } = {}) => {
    const on = sort.key === key;
    const Glyph = sort.dir === 'desc' ? ArrowDown : ArrowUp;
    return (
      <th className={`j-sort ${o.n ? 'n' : ''} ${o.id ? 'id' : ''}`} aria-sort={on ? (sort.dir === 'desc' ? 'descending' : 'ascending') : 'none'}>
        <button onClick={() => clickSort(key)} title={`Sort by ${label.toLowerCase()}`}>
          {o.n && on && <Glyph aria-hidden="true" />}{label}{!o.n && on && <Glyph aria-hidden="true" />}
        </button>
      </th>
    );
  };

  const run = async (what: 'activate' | 'deactivate' | 'delete') => {
    if (busy || !chosen.length) return;
    if (J.isDemo) { setConfirm(false); onDemo(); return; }
    const ids = chosen.map((r) => r.account.id);
    const n = ids.length;
    setBusy(true); setFailure(null);
    try {
      if (what === 'delete') await removeAccounts(J, ids);
      else await setAccountsActive(J, ids, what === 'activate');
      await J.refresh();
      setSel(new Set());
      setConfirm(false);
      setFlash({ text: `${what === 'delete' ? 'Deleted' : what === 'activate' ? 'Activated' : 'Deactivated'} ${plural(n, 'account')}.`, toOther: what !== 'delete' });
    } catch (e) {
      if (e instanceof DemoReadOnly) { setConfirm(false); onDemo(); }
      else setFailure(e instanceof Error ? e.message : 'Could not update the accounts.');
    } finally { setBusy(false); }
  };

  const doomed = useMemo(() => {
    const ids = new Set(chosen.map((r) => r.account.id));
    const names = chosen.map((r) => r.account.name);
    const list = names.length > 3 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? '';
    return {
      list,
      trades: chosen.reduce((s, r) => s + r.trades, 0),
      funding: J.transactions.filter((x) => x.trading_account_id && ids.has(x.trading_account_id)).length,
    };
  }, [chosen, J.transactions]);

  const scoped = J.scope !== 'all' && J.scopeAccounts.length === 1;
  const title = status === 'active' ? 'Active accounts' : 'Inactive accounts';
  const meta = scoped ? `${rows.length} of ${J.accounts.length} shown` : filtersOn ? `${int(visible.length)} of ${int(rows.length)} shown` : plural(rows.length, 'account');

  const goOther = () => { setFlash(null); onOtherTab(); };

  return (
    <Panel title={title} meta={meta} action={scoped ? <button className="j-link" onClick={() => J.setScope('all')}>Show all</button> : undefined}>
      {status === 'inactive' && rows.length > 0 && (
        <p className="j-meta ac-note">Inactive accounts keep their trades and funding, but are left out of the account switcher and of totals across the journal.</p>
      )}

      {flash && (
        <div className="ac-flash" role="status">
          <span>{flash.text}</span>
          {flash.toOther && <button className="j-link" onClick={goOther}>View {other}</button>}
        </div>
      )}

      {rows.length > 0 && chosen.length === 0 && (
        <div className="j-filters ac-toolbar" role="search">
          <label className="ac-search">
            <Search aria-hidden="true" />
            <input className="j-input sm" type="search" placeholder="Search accounts" aria-label="Search accounts by name, broker or type" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          {kinds.length > 1 && (
            <select className="j-select sm" aria-label="Type" value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">All types</option>
              {kinds.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          )}
          {brokers.length + (noBroker ? 1 : 0) > 1 && (
            <select className="j-select sm" aria-label="Broker" value={broker} onChange={(e) => setBroker(e.target.value)}>
              <option value="">All brokers</option>
              {brokers.map((b) => <option key={b} value={b}>{b}</option>)}
              {noBroker && <option value={NO_BROKER}>No broker</option>}
            </select>
          )}
          <select className="j-select sm" aria-label="Result" value={result} onChange={(e) => setResult(e.target.value as ResultFilter)}>
            <option value="">Any result</option>
            <option value="profit">In profit</option>
            <option value="loss">In loss</option>
            {anyBreached && <option value="breached">Breached a limit</option>}
          </select>
          {filtersOn && <button className="j-link" onClick={clear}>Clear filters</button>}
          <span className="j-spacer" />
          <label className="ac-filter">
            <span className="j-label">Sort</span>
            <select className="j-select sm" aria-label="Sort accounts" value={`${sort.key}:${sort.dir}`}
              onChange={(e) => { const [key, dir] = e.target.value.split(':') as [SortKey, Dir]; setSort({ key, dir }); }}>
              {SORTS.map((s) => <option key={`${s.key}:${s.dir}`} value={`${s.key}:${s.dir}`}>{s.label}</option>)}
            </select>
          </label>
        </div>
      )}

      {chosen.length > 0 && (
        // Takes the toolbar's place rather than pushing the table down, so the next checkbox stays under the pointer.
        <div className="ac-bulk" role="toolbar" aria-label="Actions for the selected accounts">
          <span className="n"><b className="j-num">{int(chosen.length)}</b> selected</span>
          <button className="j-btn sm" disabled={busy} onClick={() => run(status === 'active' ? 'deactivate' : 'activate')}>
            <Power /> {status === 'active' ? 'Deactivate' : 'Activate'}
          </button>
          <button className="j-btn sm danger" disabled={busy} onClick={() => { setFailure(null); setConfirm(true); }}><Trash2 /> Delete</button>
          <span className="j-spacer" />
          {!allOn && <button className="j-link ac-all" onClick={toggleAll}>Select all {int(visible.length)}</button>}
          <button className="j-link" onClick={() => setSel(new Set())}>Clear selection</button>
        </div>
      )}
      {failure && !confirm && <div className="j-error" role="alert" style={{ marginBottom: 12 }}><span>{failure}</span></div>}

      {!rows.length ? (
        <div className="ac-empty">
          <Empty>{status === 'active' ? 'No active accounts in this view.' : 'No inactive accounts in this view. Deactivate an account and it moves here, history kept.'}</Empty>
          {otherCount > 0 && <button className="j-link" onClick={goOther}>View {int(otherCount)} {other}</button>}
        </div>
      ) : !visible.length ? (
        <div className="ac-empty"><Empty>No accounts match these filters.</Empty><button className="j-link" onClick={clear}>Clear filters</button></div>
      ) : (
        <>
          <div className="j-table-wrap j-table-m">
            <table className="ac-table">
              <thead>
                <tr>
                  <th className="ac-sel"><Pick checked={allOn} mixed={someOn} onChange={toggleAll} label={allOn ? 'Clear selection' : `Select all ${plural(visible.length, 'account')}`} /></th>
                  {head('name', 'Account', { id: true })}<th>Type</th>{head('equity', 'Equity', { n: true })}{head('result', 'Result since start', { n: true })}
                  <th>Progress and limits</th>{head('trades', 'Trades', { n: true })}
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => {
                  const picked = sel.has(r.account.id);
                  const open = () => nav(`/accounts/${r.account.id}`);
                  return (
                    <tr key={r.account.id} className={`j-click ac-acc ${picked ? 'is-picked' : ''}`} tabIndex={0} onClick={open} onKeyDown={(e) => e.key === 'Enter' && open()}>
                      <td className="ac-sel" onClick={stop} onKeyDown={stop}><Pick checked={picked} onChange={() => toggle(r.account.id)} label={`Select ${r.account.name}`} /></td>
                      <td className="id two">
                        <span className="ac-ident">
                          <Avatar name={r.account.name} hue={hueFor(r.index)} />
                          <span className="ac-name">
                            <span className="ac-nrow"><span className="ac-n">{r.account.name}</span>{r.breached && <Pill kind="neg">Breached</Pill>}</span>
                            <span className="j-sub">{r.account.broker || 'No broker'}</span>
                          </span>
                        </span>
                      </td>
                      <td><span className="j-pill">{kindLabel(r.account)}</span></td>
                      <td className="n j-num">{money(r.equity, r.account.currency, { base: r.account.initial_balance })}</td>
                      <td className="n"><PnL v={r.result} currency={r.account.currency} base={r.account.initial_balance} /></td>
                      <td className="ac-cell"><Progress r={r} /></td>
                      <td className="n j-num">{int(r.trades)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="j-list-m">
            <Pick checked={allOn} mixed={someOn} onChange={toggleAll} label={allOn ? 'Clear selection' : `Select all ${plural(visible.length, 'account')}`}>
              <span>{allOn ? 'Clear selection' : `Select all ${int(visible.length)}`}</span>
            </Pick>
            {visible.map((r) => {
              const picked = sel.has(r.account.id);
              return (
                <div key={r.account.id} className={`ac-msel ${picked ? 'is-picked' : ''}`}>
                  <Pick checked={picked} onChange={() => toggle(r.account.id)} label={`Select ${r.account.name}`} />
                  <button className="ac-mrow acc" onClick={() => nav(`/accounts/${r.account.id}`)}>
                    <Avatar name={r.account.name} hue={hueFor(r.index)} />
                    <span className="grow">
                      <span className="t">{r.account.name}</span>
                      <span className="s">{kindLabel(r.account)} · {r.account.broker || 'No broker'}{r.breached ? ' · Breached' : ''}</span>
                    </span>
                    <span className="ac-right">
                      <span className="j-num">{money(r.equity, r.account.currency, { decimals: 0, base: r.account.initial_balance })}</span>
                      <span className="s"><PnL v={r.result} currency={r.account.currency} decimals={0} base={r.account.initial_balance} /> since start</span>
                    </span>
                    {(r.prop || r.goalPct != null) && <span className="ac-mprog"><Progress r={r} /></span>}
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}

      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={() => run('delete')}
        confirmLabel={busy ? 'Deleting' : `Delete ${plural(chosen.length, 'account')}`}
        title={`Delete ${plural(chosen.length, 'account')}?`}
        body={<>
          <span>This deletes {doomed.list}, all {int(doomed.trades)} {doomed.trades === 1 ? 'trade' : 'trades'} logged on {chosen.length === 1 ? 'it' : 'them'}, and {chosen.length === 1 ? 'its' : 'their'} {int(doomed.funding)} funding {doomed.funding === 1 ? 'entry' : 'entries'}. It cannot be undone. </span>
          {status === 'active' && <span>To keep the history and only hide {chosen.length === 1 ? 'it' : 'them'}, deactivate instead.</span>}
          {failure && <span className="j-err" role="alert" style={{ display: 'block', marginTop: 8 }}>{failure}</span>}
        </>} />
    </Panel>
  );
}
