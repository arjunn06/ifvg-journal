// Loading states shaped like what is loading, so the real thing lands where its outline already was.
//   AppSkeleton   the whole signed-in shell (rail, top bar, a page): while sign-in, membership and onboarding resolve
//   PageSkeleton  one page's worth of content: the fallback inside the shell while a page's code loads, so the rail
//                 and top bar stay put
//   SiteSkeleton  a neutral page for everything outside the shell (landing, sign-in, onboarding)
// All of it is aria-hidden except one polite "Loading…" for screen readers. The pulse lives on `.j-skel`.

import { Skel } from './kit';
import './skeletons.css';

const RAIL_ITEMS = 6;   // the rail's six destinations
const TAB_ITEMS = 5;    // the phone bar's five slots
const ROWS = 8;

/** Row widths vary a little so the block reads as content, but stay fixed so it does not shuffle between renders. */
const rowWidths = (i: number) => [84, 90 + ((i * 17) % 46), 120 + ((i * 29) % 70), 60 + ((i * 11) % 24)] as const;

export function PageSkeleton() {
  return (
    <div className="sp-page" role="status" aria-busy="true">
      <span className="sp-sr">Loading…</span>
      <div className="j-title-row" aria-hidden="true">
        <div>
          <div className="sp-title"><Skel w={168} h={26} /></div>
          <div className="sp-sub"><Skel w={300} h={14} /></div>
        </div>
      </div>
      <section className="j-panel" aria-hidden="true">
        <div className="sp-head"><Skel w={120} h={16} /></div>
        {Array.from({ length: ROWS }).map((_, i) => {
          const [a, b, c, d] = rowWidths(i);
          return (
            <div key={i} className="sp-row"><Skel w={a} h={24} /><Skel w={b} /><Skel w={c} /><span className="sp-grow" /><Skel w={d} /></div>
          );
        })}
      </section>
    </div>
  );
}

export function AppSkeleton() {
  return (
    <div className="j-app">
      <aside className="j-rail" aria-hidden="true">
        <span className="j-mark"><Skel w={24} h={24} r={6} /></span>
        <div className="sp-rail">
          {Array.from({ length: RAIL_ITEMS }).map((_, i) => <span key={i} className="sp-nav"><Skel w={18} h={18} r={5} /></span>)}
        </div>
      </aside>
      <div className="j-main">
        <header className="j-topbar" aria-hidden="true">
          <Skel w={150} h={30} r={6} />
          <span className="j-spacer" />
          <Skel w={66} h={16} />
          <span className="sp-search"><Skel w="100%" h={32} r={999} /></span>
          <Skel w={34} h={34} r="50%" />
          <Skel w={34} h={34} r="50%" />
        </header>
        <main className="j-canvas"><PageSkeleton /></main>
      </div>
      <nav className="j-bottom-bar" aria-hidden="true">
        {Array.from({ length: TAB_ITEMS }).map((_, i) => <span key={i} className="sp-tab"><Skel w={18} h={18} r={5} /><Skel w={34} h={8} /></span>)}
      </nav>
    </div>
  );
}

export function SiteSkeleton() {
  return (
    <div className="sp-site" role="status" aria-busy="true">
      <span className="sp-sr">Loading…</span>
      <div className="sp-site-bar" aria-hidden="true">
        <Skel w={28} h={28} r={6} />
        <span className="sp-grow" />
        <span className="sp-site-links"><Skel w={56} h={12} /><Skel w={56} h={12} /></span>
        <Skel w={96} h={34} r={999} />
      </div>
      <div className="sp-site-body" aria-hidden="true">
        <Skel w="min(440px, 76%)" h={38} />
        <Skel w="min(560px, 92%)" h={14} />
        <Skel w="min(500px, 84%)" h={14} />
        <Skel w={148} h={40} r={999} />
      </div>
    </div>
  );
}
