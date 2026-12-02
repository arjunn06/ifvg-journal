// Accounts. The question: "How is each account doing against its own limits, and what has it cost me?"
// Routes: /accounts (list), /accounts/:id (one account), /accounts?tab=funding (money movements).

import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Copy, Plus } from 'lucide-react';
import { useJournal } from '../JournalProvider';
import { int, money } from '../format';
import { ErrorBlock, Kpis, PageHeader, Panel, Skel, Tabs } from '../ui/kit';
import { currencyOf, mixedCurrency } from './accounts/bits';
import { AccountDetail } from './accounts/Detail';
import { AccountDialog } from './accounts/AccountDialog';
import { Funding, fundingSummary } from './accounts/Funding';
import { CopyTradesDialog } from './accounts/CopyTrades';
import { AccountsList } from './accounts/List';
import { accountRow, cashTotals, type AccountRow } from './accounts/model';
import './Accounts.css';

type Tab = 'active' | 'inactive' | 'funding';

function Loading() {
  return (
    <>
      <PageHeader title="Accounts" sub={<Skel w={380} />} />
      <div className="j-kpis" style={{ '--cols': 'minmax(0,1.5fr) repeat(4, minmax(0,1fr))' } as React.CSSProperties}>
        {Array.from({ length: 5 }).map((_, i) => <div key={i} className={`j-kpi ${i ? '' : 'lead'}`}><Skel w={70} h={12} /><div style={{ marginTop: 10 }}><Skel w={i ? 80 : 150} h={i ? 22 : 30} /></div></div>)}
      </div>
      <div className="j-panel" style={{ height: 300 }} />
    </>
  );
}

export default function Accounts() {
  const nav = useNavigate();
  const { id } = useParams();
  const [sp, setSp] = useSearchParams();
  const J = useJournal();
  const [dialog, setDialog] = useState<'add' | 'edit' | null>(null);
  const [txOpen, setTxOpen] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  const [demoNote, setDemoNote] = useState(false);

  // Active is the default and keeps a bare /accounts URL.
  const param = sp.get('tab');
  const tab: Tab = param === 'funding' ? 'funding' : param === 'inactive' ? 'inactive' : 'active';
  const setTab = (t: Tab) => { const n = new URLSearchParams(); if (t !== 'active') n.set('tab', t); setSp(n, { replace: true }); };

  const rows = useMemo<AccountRow[]>(() => {
    const list = J.scope === 'all' ? J.accounts : J.scopeAccounts;
    return list.map((a) => accountRow(a, J.accounts.findIndex((x) => x.id === a.id), J.trades, J.transactions));
  }, [J.scope, J.accounts, J.scopeAccounts, J.trades, J.transactions]);

  const activeRows = useMemo(() => rows.filter((r) => r.account.is_active), [rows]);
  const inactiveRows = useMemo(() => rows.filter((r) => !r.account.is_active), [rows]);
  // The figures above the table follow the tab: totals for active accounts never include the retired ones.
  const listRows = tab === 'inactive' ? inactiveRows : activeRows;

  const shownIds = useMemo(() => new Set(listRows.map((r) => r.account.id)), [listRows]);
  const shownTx = useMemo(() => J.transactions.filter((x) => x.trading_account_id && shownIds.has(x.trading_account_id)), [J.transactions, shownIds]);

  if (J.loading) return <Loading />;

  const demoBanner = demoNote && (
    <div className="j-notice" role="status">
      <span>Sample data is read-only for this action. Sign in to add, change or delete your own accounts and funding.</span>
      <button className="j-link" onClick={() => setDemoNote(false)}>Dismiss</button>
    </div>
  );
  const onDemo = () => { setDemoNote(true); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  // ----- one account -----
  if (id) {
    const account = J.accounts.find((a) => a.id === id);
    if (!account) {
      return (
        <div className="ac-page">
          <PageHeader title="Account not found" sub="It may have been deleted, or the link is out of date." actions={<button className="j-btn" onClick={() => nav('/accounts')}>All accounts</button>} />
          {J.error && <ErrorBlock message={`Couldn't load your journal: ${J.error}`} onRetry={J.refresh} />}
        </div>
      );
    }
    return (
      <div className="ac-page">
        {demoBanner}
        <AccountDetail account={account} onEdit={() => setDialog('edit')} onDemo={onDemo} />
        <AccountDialog open={dialog === 'edit'} onClose={() => setDialog(null)} account={account} onSaved={() => setDialog(null)} onDemo={onDemo} />
      </div>
    );
  }

  // ----- list and funding -----
  // Everything above the table is about the accounts on the open tab, not about both lists mixed together.
  const cur = currencyOf(listRows.map((r) => r.account));
  const mixed = mixedCurrency(listRows.map((r) => r.account));
  const equity = listRows.reduce((s, r) => s + r.equity, 0);
  const result = listRows.reduce((s, r) => s + r.result, 0);
  const rowsBase = listRows.reduce((s, r) => s + r.account.initial_balance, 0);
  const cash = cashTotals(shownTx);
  const paper = listRows.filter((r) => r.account.account_type !== 'live' && !r.account.is_prop_firm);
  const paperEquity = paper.reduce((s, r) => s + r.equity, 0);
  const paperResult = paper.reduce((s, r) => s + r.result, 0);
  const empty = !J.accounts.length;
  const showFunding = !empty && tab === 'funding';
  const kindWord = tab === 'inactive' ? 'inactive' : 'active';
  const n = listRows.length;

  const sub = showFunding
    ? fundingSummary(J.transactions, J.accounts[0]?.currency ?? 'USD', J.accounts.reduce((t, a) => t + a.initial_balance, 0))
    : empty
      ? 'Add the accounts you trade, then log what they cost and what they pay.'
      : !n
        ? `No ${kindWord} accounts${tab === 'active' && inactiveRows.length ? '. Activate one from the Inactive tab, or add a new account.' : '.'}`
        : `${n === 1 ? `This ${kindWord} account holds` : `${n} ${kindWord} accounts hold`} ${money(equity, cur, { base: rowsBase, decimals: 0 })}. Trading has ${result >= 0 ? 'made' : 'lost'} ${money(Math.abs(result), cur, { decimals: 0, base: rowsBase })} since the start; fees have cost ${money(cash.fees, cur, { base: rowsBase, decimals: 0 })}.`;

  const action = empty ? null : showFunding
    ? (J.transactions.length ? <button className="j-btn primary" onClick={() => setTxOpen(true)}><Plus /> Add transaction</button> : null)
    : <>
        <button className="j-btn" onClick={() => setCopyOpen(true)}><Copy /> <span className="lbl">Copy trades</span></button>
        <button className="j-btn primary" onClick={() => setDialog('add')}><Plus /> Add account</button>
      </>;

  return (
    <div className="ac-page">
      <PageHeader title="Accounts" sub={sub} actions={action} />
      {demoBanner}
      {J.error && <ErrorBlock message={`Couldn't load your journal: ${J.error}`} onRetry={J.refresh} />}

      {!empty && (
        <Tabs<Tab> label="Accounts sections" value={tab} onChange={setTab}
          items={[
            { key: 'active', label: 'Active', count: activeRows.length },
            { key: 'inactive', label: 'Inactive', count: inactiveRows.length },
            { key: 'funding', label: 'Funding', count: J.transactions.length },
          ]} />
      )}

      {empty && (
        <Panel title="No accounts yet">
          <p style={{ color: 'var(--text-2)', maxWidth: '56ch', marginBottom: 16 }}>
            An account holds your trades and its own limits: a starting balance, and for a prop firm the profit target, the loss floor and the daily limit.
            Add the first one and every screen starts measuring against it.
          </p>
          <div className="j-actions"><button className="j-btn primary" onClick={() => setDialog('add')}><Plus /> Add your first account</button></div>
        </Panel>
      )}

      {!empty && tab === 'funding' && (
        <Funding initialAccount={sp.get('account')} addOpen={txOpen} onAdd={() => setTxOpen(true)} onAddClose={() => setTxOpen(false)} onDemo={() => { setTxOpen(false); onDemo(); }} />
      )}

      {!empty && tab !== 'funding' && (
        <>
          {n > 0 && (
            <Kpis items={[
              { label: 'Total equity', lead: true, value: money(equity, cur, { base: rowsBase }), note: mixed ? 'Mixed currencies, not converted' : `across ${n} ${n === 1 ? 'account' : 'accounts'}${paper.length ? `, ${money(paperEquity, cur, { base: rowsBase, decimals: 0 })} of it on paper` : ''}` },
              { label: 'Net result since start', tone: result < 0 ? 'neg' : 'flat', result, value: money(result, cur, { base: rowsBase, sign: true, decimals: 0 }), note: paper.length && paper.length < n ? `${money(paperResult, cur, { base: rowsBase, sign: true, decimals: 0 })} of it on paper` : `${int(listRows.reduce((s, r) => s + r.closed, 0))} closed trades` },
              { label: 'Fees paid', value: money(cash.fees, cur, { base: rowsBase, decimals: 0 }), note: 'prop firm fees' },
              { label: 'Withdrawn', value: money(cash.withdrawals, cur, { base: rowsBase, decimals: 0 }), note: cash.payouts ? `plus ${money(cash.payouts, cur, { base: rowsBase, decimals: 0 })} in payouts` : 'no payouts yet' },
              { label: 'Net cash position', tone: cash.net < 0 ? 'neg' : 'flat', result: cash.net, value: money(cash.net, cur, { base: rowsBase, sign: true, decimals: 0 }), note: 'cash out less cash in' },
            ]} />
          )}

          <AccountsList key={tab} status={tab} rows={listRows} otherCount={tab === 'active' ? inactiveRows.length : activeRows.length}
            onOtherTab={() => setTab(tab === 'active' ? 'inactive' : 'active')} onDemo={onDemo} />
        </>
      )}

      <CopyTradesDialog open={copyOpen} onClose={() => setCopyOpen(false)} />
      <AccountDialog open={dialog === 'add'} onClose={() => setDialog(null)} onSaved={(newId) => { setDialog(null); nav(`/accounts/${newId}`); }} onDemo={onDemo} />
    </div>
  );
}
