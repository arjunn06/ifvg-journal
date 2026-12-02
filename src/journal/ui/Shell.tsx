import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BookOpen, CalendarCheck, CalendarDays, ChartNoAxesColumn, ChevronDown, Crosshair, EyeOff, LayoutGrid, LogOut, NotebookPen, Plus, Search, Wallet, MoreHorizontal, Sparkles, X } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useJournal, exitDemo } from '../JournalProvider';
import { BLUEPILL } from '../access/bluepill';
import { accountEquity } from '../analytics';
import { money, isoDate, initials, currencySign } from '../format';
import { VIEW_MODES, setViewMode, useStoredViewMode, type ViewMode } from '../view';
import { useTheme } from '@/providers/ThemeProvider';
import { Avatar, Mark, hueFor, usePopover } from './kit';
import { THEMES } from './ThemeToggle';
import { QuickLogProvider, useQuickLog } from '../quicklog/QuickLog';
import { AccountDialog } from '../pages/accounts/AccountDialog';
import { PageSkeleton } from './Skeletons';

const NAV = [
  { to: '/dashboard', label: 'Overview', icon: LayoutGrid, match: ['/dashboard'] },
  { to: '/trades', label: 'Journal', icon: BookOpen, match: ['/trades'] },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays, match: ['/calendar'] },
  { to: '/reports', label: 'Reports', icon: ChartNoAxesColumn, match: ['/reports'] },
  { to: '/playbook', label: 'Playbook', icon: Crosshair, match: ['/playbook'] },
  { to: '/accounts', label: 'Accounts', icon: Wallet, match: ['/accounts'] },
];

const isActive = (path: string, match: string[]) => match.some((m) => path === m || path.startsWith(m + '/'));

function ScopeSwitcher() {
  const { accounts, trades, transactions, scope, setScope, scopeAccounts } = useJournal();
  const { open, setOpen, ref } = usePopover();
  const [adding, setAdding] = useState(false);
  const active = accounts.filter((a) => a.is_active);
  const label = scope === 'all' ? `All accounts (${active.length})` : scopeAccounts[0]?.name ?? 'Account';
  const idx = scope === 'all' ? 0 : Math.max(0, accounts.findIndex((a) => a.id === scope));
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button className="j-scope" onClick={() => setOpen(!open)} aria-haspopup="listbox" aria-expanded={open} aria-label="Switch account">
        <Avatar name={scope === 'all' ? 'All' : label} hue={scope === 'all' ? 220 : hueFor(idx)} />
        <span className="j-scope-name">{label}</span>
        <ChevronDown />
      </button>
      {open && (
        <div className="j-pop j-pop-scroll" style={{ top: 36, left: 0, minWidth: 300 }} role="listbox">
          <div className="j-grp">Scope</div>
          <button role="option" aria-checked={scope === 'all'} onClick={() => { setScope('all'); setOpen(false); }}>
            <Avatar name="All" hue={220} /> <span style={{ flex: 1 }}>All active accounts</span>
          </button>
          <div className="j-sep" />
          <div className="j-pop-list">
            {accounts.map((a, i) => (
              <button key={a.id} role="option" aria-checked={scope === a.id} onClick={() => { setScope(a.id); setOpen(false); }} style={{ opacity: a.is_active ? 1 : 0.55 }}>
                <Avatar name={a.name} hue={hueFor(i)} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</span>
                  <span className="j-meta">{a.is_prop_firm ? 'Prop' : a.account_type === 'paper' ? 'Paper' : 'Live'} · {money(accountEquity(a, trades, transactions), a.currency, { decimals: 0, base: a.initial_balance })}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="j-sep" />
          <button onClick={() => { setOpen(false); setAdding(true); }}><Plus size={15} /> Add account</button>
        </div>
      )}
      <AccountDialog open={adding} onClose={() => setAdding(false)} onSaved={(id) => { setAdding(false); setScope(id); }} onDemo={() => undefined} />
    </div>
  );
}

/**
 * The "+" in the top bar (and the Add button in the phone's bottom bar): the two things you journal.
 * A trade opens the quick-log sheet (which offers the full form); a week opens the review, where each day is sorted
 * into "followed the rules" or "broke the rules".
 */
function AddMenu({ placement }: { placement: 'top' | 'bar' }) {
  const { open, setOpen, ref } = usePopover();
  const { open: openLog } = useQuickLog();
  const nav = useNavigate();
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (open) menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus(); }, [open]);
  const pick = (go: () => void) => () => { setOpen(false); go(); };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    const to = e.key === 'ArrowDown' ? (i + 1) % items.length : e.key === 'ArrowUp' ? (i - 1 + items.length) % items.length : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : -1;
    if (to >= 0) { e.preventDefault(); items[to]?.focus(); }
    else if (e.key === 'Escape') trigger.current?.focus(); // usePopover closes it; focus goes back to the button
    else if (e.key === 'Tab') setOpen(false);
  };
  const bar = placement === 'bar';
  return (
    <div ref={ref} style={{ position: 'relative', display: bar ? 'contents' : undefined }}>
      <button ref={trigger} className={bar ? undefined : 'j-add'} onClick={() => setOpen(!open)} aria-label="Add" aria-haspopup="menu" aria-expanded={open}>
        <Plus />{bar && <span>Add</span>}
      </button>
      {open && (
        <div ref={menu} className={`j-pop j-add-menu ${placement}`} role="menu" aria-label="Add" onKeyDown={onKeyDown}>
          <button role="menuitem" onClick={pick(openLog)}>
            <NotebookPen aria-hidden="true" />
            <span><b>Journal trade</b><span className="j-meta">Quick log or the full entry</span></span>
          </button>
          <button role="menuitem" onClick={pick(() => nav('/review'))}>
            <CalendarCheck aria-hidden="true" />
            <span><b>Journal week</b><span className="j-meta">Sort each day: rules followed or broken</span></span>
          </button>
        </div>
      )}
    </div>
  );
}

const VIEW_COPY: Record<ViewMode, { label: string; action: string }> = {
  money: { label: 'Show amounts in money', action: 'Show amounts in money' },
  percent: { label: 'Show amounts as a percentage of the starting balance', action: 'Show amounts as % of starting balance' },
  hidden: { label: 'Hide amounts: results show as green or red only', action: 'Hide amounts (green and red only)' },
};

/** $ / % / hidden: how every amount in the app is printed. Hidden keeps each result's green or red and drops the figure. */
function ViewSwitcher() {
  const view = useStoredViewMode();
  const { scopeAccounts } = useJournal();
  const sign = currencySign(scopeAccounts[0]?.currency).trim();
  return (
    <div className="j-view" role="group" aria-label="Show amounts as">
      {VIEW_MODES.map((m) => (
        <button key={m} aria-pressed={view === m} aria-label={VIEW_COPY[m].label} title={VIEW_COPY[m].label} onClick={() => setViewMode(m)}>
          {m === 'money' ? sign : m === 'percent' ? '%' : <EyeOff />}
        </button>
      ))}
    </div>
  );
}

function UserMenu() {
  const { user, signOut } = useAuth();
  const { isDemo } = useJournal();
  const { theme, setTheme } = useTheme();
  const nav = useNavigate();
  const { open, setOpen, ref } = usePopover();
  const name = (user?.user_metadata?.display_name as string) || user?.email?.split('@')[0] || (isDemo ? 'Sample trader' : 'Account');
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button className="j-icon-btn" onClick={() => setOpen(!open)} aria-label="Account menu" aria-expanded={open} style={{ color: 'var(--text)', fontSize: 11, fontWeight: 600, background: 'var(--raised)' }}>
        {initials(name)}
      </button>
      {open && (
        <div className="j-pop" style={{ top: 40, right: 0 }}>
          <div className="j-grp" style={{ textTransform: 'none' }}>{isDemo ? 'Sample data' : user?.email}</div>
          {isDemo
            ? <a href={BLUEPILL.url} target="_blank" rel="noopener noreferrer"><Sparkles size={15} /> Get the Blue Pill</a>
            : <button onClick={() => { setOpen(false); nav('/upgrade'); }}><Sparkles size={15} /> Membership</button>}
          <div className="j-grp">Theme</div>
          {THEMES.map(({ value, label, icon: Icon }) => (
            <button key={value} role="menuitemradio" aria-checked={theme === value} onClick={() => setTheme(value)}><Icon size={15} /> {label}</button>
          ))}
          <div className="j-sep" />
          {isDemo ? (
            <button onClick={exitDemo}><X size={15} /> Exit sample data</button>
          ) : (
            <button onClick={async () => { await signOut(); nav('/auth'); }}><LogOut size={15} /> Sign out</button>
          )}
        </div>
      )}
    </div>
  );
}

type PaletteItem = { key: string; label: string; hint: string; to?: string; run?: () => void };

function Palette({ onClose }: { onClose: () => void }) {
  const { trades, accounts } = useJournal();
  const { resolvedTheme, setTheme } = useTheme();
  const view = useStoredViewMode();
  const { open: openLog } = useQuickLog();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const items = useMemo(() => {
    const s = q.trim().toLowerCase();
    const pages: PaletteItem[] = NAV.map((n) => ({ key: n.to, label: n.label, hint: 'Go to', to: n.to }));
    pages.push({ key: '/trades/new', label: 'Journal trade', hint: 'Action', to: '/trades/new' });
    pages.push({ key: '/review', label: 'Journal week', hint: 'Action', to: '/review' });
    const light = resolvedTheme === 'light';
    pages.push({ key: 'theme', label: light ? 'Switch to dark theme' : 'Switch to light theme', hint: 'Action', run: () => setTheme(light ? 'dark' : 'light') });
    for (const m of VIEW_MODES) if (m !== view) pages.push({ key: `view-${m}`, label: VIEW_COPY[m].action, hint: 'Action', run: () => setViewMode(m) });
    if (!s) return pages;
    const tr = trades
      .filter((t) => t.symbol.toLowerCase().includes(s) || (t.notes ?? '').toLowerCase().includes(s) || isoDate(t.entry_date).includes(s))
      .slice(0, 8)
      .map((t) => ({ key: t.id, label: `${t.symbol} ${t.trade_type} · ${isoDate(t.entry_date)}`, hint: accounts.find((a) => a.id === t.trading_account_id)?.name ?? 'Trade', to: `/trades/${t.id}` }));
    return [...pages.filter((p) => p.label.toLowerCase().includes(s)), ...tr];
  }, [q, trades, accounts, resolvedTheme, setTheme, view]);
  useEffect(() => setI(0), [q]);
  const go = (it: PaletteItem) => { onClose(); if (it.run) it.run(); else if (it.to === '/trades/new') openLog(); else if (it.to) nav(it.to); };
  return (
    <div className="j-app" style={{ display: 'block', minHeight: 0, background: 'none' }}>
      <div className="j-scrim" onClick={onClose} />
      <div className="j-dialog j-palette" role="dialog" aria-modal="true" aria-label="Search" onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
        if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(items.length - 1, x + 1)); }
        if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
        if (e.key === 'Enter' && items[i]) go(items[i]);
      }}>
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search symbols, notes, dates, pages" aria-label="Search" />
        <div className="list j-pop" style={{ position: 'static', boxShadow: 'none', background: 'transparent' }}>
          {items.map((it, n) => (
            <button key={it.key} aria-selected={n === i} onMouseEnter={() => setI(n)} onClick={() => go(it)}>
              <span style={{ flex: 1, color: 'var(--text)' }}>{it.label}</span>
              <span className="j-meta">{it.hint}</span>
            </button>
          ))}
          {!items.length && <div className="j-meta" style={{ padding: 16 }}>No match for “{q}”.</div>}
        </div>
      </div>
    </div>
  );
}

export function Shell() {
  return <QuickLogProvider><ShellInner /></QuickLogProvider>;
}

function ShellInner() {
  const { pathname } = useLocation();
  const nav = useNavigate();
  const { isDemo } = useJournal();
  const [palette, setPalette] = useState(false);
  const more = usePopover();
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((p) => !p); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  return (
    <div className="j-app">
      <aside className="j-rail" aria-label="Primary">
        <NavLink to="/dashboard" className="j-mark" aria-label="IFVG Journal home"><Mark /></NavLink>
        <nav>
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} className="j-navlink" aria-label={n.label} aria-current={isActive(pathname, n.match) ? 'page' : undefined}>
              <n.icon /><span>{n.label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="j-main">
        <header className="j-topbar">
          <ScopeSwitcher />
          <span className="j-spacer" />
          <ViewSwitcher />
          <button className="j-search" onClick={() => setPalette(true)} aria-label="Search">
            <Search /> <span>Search trades and pages</span> <kbd>⌘K</kbd>
          </button>
          <AddMenu placement="top" />
          <UserMenu />
        </header>
        <main className="j-canvas">
          {isDemo && (
            <div className="j-notice" role="status">
              <span>Sample data. Nothing here is saved. The journal comes free with the Blue Pill.</span>
              <span style={{ marginLeft: 'auto', display: 'flex', gap: 16 }}>
                <a className="j-link" style={{ marginLeft: 0 }} href={BLUEPILL.url} target="_blank" rel="noopener noreferrer">Get the Blue Pill</a>
                <button className="j-link" style={{ marginLeft: 0 }} onClick={exitDemo}>Exit sample data</button>
              </span>
            </div>
          )}
          {/* pages load as separate chunks: keep the rail and top bar up and put the outline where the page will be */}
          <Suspense fallback={<PageSkeleton />}><Outlet /></Suspense>
        </main>
      </div>

      <nav className="j-bottom-bar" aria-label="Primary">
        {[NAV[0], NAV[1]].map((n) => (
          <NavLink key={n.to} to={n.to} aria-current={isActive(pathname, n.match) ? 'page' : undefined}><n.icon /><span>{n.label}</span></NavLink>
        ))}
        <AddMenu placement="bar" />
        <NavLink to="/calendar" aria-current={isActive(pathname, ['/calendar']) ? 'page' : undefined}><CalendarDays /><span>Calendar</span></NavLink>
        <div ref={more.ref} style={{ position: 'relative', display: 'contents' }}>
          <button onClick={() => more.setOpen(!more.open)} aria-label="More" aria-expanded={more.open}><MoreHorizontal /><span>More</span></button>
          {more.open && (
            <div className="j-pop" style={{ position: 'fixed', right: 8, bottom: 68 }}>
              {[NAV[3], NAV[4], NAV[5]].map((n) => <button key={n.to} onClick={() => { more.setOpen(false); nav(n.to); }}><n.icon size={16} /> {n.label}</button>)}
            </div>
          )}
        </div>
      </nav>
      {palette && <Palette onClose={() => setPalette(false)} />}
    </div>
  );
}
