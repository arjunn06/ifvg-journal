// Copy trades: choose a leader account, choose the followers, set a multiplier for each. From then on a trade logged
// on the leader is copied onto every follower, scaled by its multiplier. Journal entries only: nothing is ever traded.

import { useMemo, useState } from 'react';
import { ArrowRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useJournal } from '../../JournalProvider';
import { Avatar, Dialog, Empty, hueFor } from '../../ui/kit';
import type { CopySetup } from './copy';
import { useCopySetups } from './useCopySetups';
import '../Accounts.css';

interface Draft { id: string; name: string; leader: string; picked: Record<string, string>; enabled: boolean }

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const mult = (v: string) => { const n = Number(v); return v.trim() !== '' && Number.isFinite(n) && n > 0 && n <= 100 ? n : null; };
const times = (m: number) => `×${Number.isInteger(m) ? m : m.toFixed(2).replace(/0+$/, '')}`;

export function CopyTradesDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const J = useJournal();
  const { setups, storage, loading, error, save, remove } = useCopySetups();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const active = useMemo(() => J.accounts.filter((a) => a.is_active), [J.accounts]);
  const idx = (id: string) => J.accounts.findIndex((a) => a.id === id);
  const acc = (id: string) => J.accounts.find((a) => a.id === id);

  const close = () => { setDraft(null); setFailure(null); onClose(); };
  const startNew = () => {
    const taken = new Set(setups.map((s) => s.leader_id));
    setFailure(null);
    setDraft({ id: newId(), name: '', leader: active.find((a) => !taken.has(a.id))?.id ?? '', picked: {}, enabled: true });
  };
  const edit = (s: CopySetup) => {
    setFailure(null);
    setDraft({ id: s.id, name: s.name, leader: s.leader_id, picked: Object.fromEntries(s.followers.map((f) => [f.account_id, String(f.multiplier)])), enabled: s.enabled });
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setFailure(null);
    try { await fn(); return true; }
    catch (e) { setFailure(e instanceof Error ? e.message : 'Could not save.'); return false; }
    finally { setBusy(false); }
  };

  // ----- editor -----
  if (draft) {
    const followers = active.filter((a) => a.id !== draft.leader);
    const chosen = followers.filter((a) => a.id in draft.picked);
    const bad = chosen.some((a) => mult(draft.picked[a.id]) == null);
    const ok = !!draft.leader && chosen.length > 0 && !bad;
    const taken = new Set(setups.filter((s) => s.id !== draft.id).map((s) => s.leader_id));
    const setPick = (id: string, v: string | null) => setDraft((d) => {
      if (!d) return d;
      const picked = { ...d.picked };
      if (v == null) delete picked[id]; else picked[id] = v;
      return { ...d, picked };
    });
    const submit = async (ev: React.FormEvent) => {
      ev.preventDefault();
      if (!ok || busy) return;
      const setup: CopySetup = {
        id: draft.id, enabled: draft.enabled, leader_id: draft.leader,
        name: draft.name.trim() || `${acc(draft.leader)?.name ?? 'Leader'} copy`,
        followers: chosen.map((a) => ({ account_id: a.id, multiplier: mult(draft.picked[a.id])! })),
      };
      if (await run(() => save(setup))) setDraft(null);
    };

    return (
      <Dialog open={open} onClose={close} wide title={setups.some((s) => s.id === draft.id) ? 'Edit copy setup' : 'New copy setup'}
        footer={<>
          <button type="button" className="j-btn" onClick={() => setDraft(null)}>Back</button>
          <button type="submit" form="copy-form" className="j-btn primary" disabled={!ok || busy}>{busy ? 'Saving' : 'Save setup'}</button>
        </>}>
        <form id="copy-form" onSubmit={submit} noValidate className="ac-form">
          <div className="ac-fields">
            <label className="j-field">
              <span className="j-label">Leader account</span>
              <select className="j-select" value={draft.leader} onChange={(e) => setDraft({ ...draft, leader: e.target.value, picked: Object.fromEntries(Object.entries(draft.picked).filter(([k]) => k !== e.target.value)) })}>
                {active.map((a) => <option key={a.id} value={a.id} disabled={taken.has(a.id)}>{a.name}{taken.has(a.id) ? ' (already a leader)' : ''}</option>)}
              </select>
              <span className="j-hint">Trades you log on this account get copied.</span>
            </label>
            <label className="j-field">
              <span className="j-label">Name <span className="j-dim">(optional)</span></span>
              <input className="j-input" value={draft.name} maxLength={60} placeholder="e.g. Funded accounts" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </label>
          </div>

          <div>
            <div className="ac-cp-head">
              <span className="j-label">Follower accounts</span>
              {followers.length > 0 && (
                <span className="ac-cp-links">
                  <button type="button" className="j-link" onClick={() => setDraft({ ...draft, picked: Object.fromEntries(followers.map((a) => [a.id, draft.picked[a.id] ?? '1'])) })}>Select all</button>
                  <button type="button" className="j-link" onClick={() => setDraft({ ...draft, picked: {} })}>Clear</button>
                </span>
              )}
            </div>
            {followers.length ? (
              <div className="ac-cp-list">
                {followers.map((a) => {
                  const on = a.id in draft.picked;
                  const invalid = on && mult(draft.picked[a.id]) == null;
                  return (
                    <div key={a.id} className={`ac-cp-row ${on ? 'on' : ''}`}>
                      <label className="j-check ac-pick">
                        <input type="checkbox" checked={on} onChange={() => setPick(a.id, on ? null : '1')} aria-label={`Copy to ${a.name}`} />
                        <Avatar name={a.name} hue={hueFor(idx(a.id))} />
                        <span className="ac-cp-name">{a.name}<span className="j-sub">{a.broker || 'No broker'}</span></span>
                      </label>
                      <label className="ac-cp-mult">
                        <span className="j-dim">Multiplier</span>
                        <span className="ac-cp-x" aria-hidden="true">×</span>
                        <input className={`j-input sm j-num ${invalid ? 'bad' : ''}`} inputMode="decimal" disabled={!on} value={on ? draft.picked[a.id] : ''} placeholder="1"
                          aria-label={`Multiplier for ${a.name}`} aria-invalid={invalid} onChange={(e) => setPick(a.id, e.target.value)} />
                      </label>
                    </div>
                  );
                })}
              </div>
            ) : <Empty>Add another active account to copy to.</Empty>}
            {bad && <p className="j-err" role="alert" style={{ marginTop: 8 }}>A multiplier is a number above 0, up to 100.</p>}
          </div>

          <p className="j-hint ac-cp-note">
            Size, result, risk and costs are multiplied: at ×2, a 2-contract trade that made $100 becomes 4 contracts and $200. Prices, dates, notes, setup and tags are copied as they are.
          </p>
          {failure && <div className="j-error" role="alert" style={{ margin: 0 }}>{failure}</div>}
        </form>
      </Dialog>
    );
  }

  // ----- list -----
  return (
    <Dialog open={open} onClose={close} wide title="Copy trades"
      footer={<>
        <button type="button" className="j-btn" onClick={close}>Done</button>
        <button type="button" className="j-btn primary" onClick={startNew} disabled={active.length < 2 || setups.length >= active.length}><Plus /> New setup</button>
      </>}>
      <div className="ac-form">
        <p className="j-hint ac-cp-note">
          Pick a leader and the accounts that follow it. When you log a trade on the leader, the journal adds a scaled copy to each follower. It copies journal entries only and never places an order.
          It applies to trades logged from now on; edits and deletes on the leader are not copied.
        </p>
        {storage === 'device' && <div className="j-notice" role="status" style={{ margin: 0 }}>Copy setups are saved on this device for now. They move to your account once the database is updated.</div>}
        {error && <div className="j-error" role="alert" style={{ margin: 0 }}>{error}</div>}
        {failure && <div className="j-error" role="alert" style={{ margin: 0 }}>{failure}</div>}
        {loading ? null : setups.length ? (
          <div className="ac-cp-list">
            {setups.map((s) => {
              const lead = acc(s.leader_id);
              return (
                <div key={s.id} className={`ac-cp-card ${s.enabled ? '' : 'off'}`}>
                  <div className="ac-cp-main">
                    <b>{s.name}</b>
                    <span className="ac-cp-flow">
                      {lead ? <><Avatar name={lead.name} hue={hueFor(idx(lead.id))} />{lead.name}</> : <span className="j-dim">Deleted account</span>}
                      <ArrowRight aria-hidden="true" />
                      {s.followers.map((f) => <span key={f.account_id} className="j-chip">{acc(f.account_id)?.name ?? 'Deleted account'} <span className="j-num">{times(f.multiplier)}</span></span>)}
                    </span>
                  </div>
                  <label className="ac-cp-on" title={s.enabled ? 'Copying is on' : 'Copying is paused'}>
                    <input type="checkbox" className="j-switch" role="switch" checked={s.enabled} disabled={busy} aria-label={`Copy from ${lead?.name ?? 'leader'}`}
                      onChange={() => run(() => save({ ...s, enabled: !s.enabled }))} />
                  </label>
                  <button className="j-icon-btn" aria-label={`Edit ${s.name}`} onClick={() => edit(s)}><Pencil /></button>
                  <button className="j-icon-btn" aria-label={`Delete ${s.name}`} disabled={busy} onClick={() => run(() => remove(s.id))}><Trash2 /></button>
                </div>
              );
            })}
          </div>
        ) : <Empty>No copy setups yet. Create one to mirror a leader account onto others.</Empty>}
        {active.length < 2 && <p className="j-hint">You need at least two active accounts to copy between.</p>}
      </div>
    </Dialog>
  );
}
