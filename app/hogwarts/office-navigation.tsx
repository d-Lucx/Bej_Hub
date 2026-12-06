const paths = {
  spark: 'M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z',
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  book: 'M12 6c-3-3-6-3-9-2v15c3-1 6-1 9 2 3-3 6-3 9-2V4c-3-1-6-1-9 2Z M12 6v15',
  people: 'M9 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z M2 21v-2a7 7 0 0 1 14 0v2 M17 5a4 4 0 0 1 0 7 M22 21v-2a6 6 0 0 0-3-5',
  link: 'M9 15l6-6 M7 10l-2 2a4 4 0 0 0 6 6l2-2 M11 8l2-2a4 4 0 0 1 6 6l-2 2',
  arrow: 'M5 12h14 M13 6l6 6-6 6',
  shield: 'M12 3l8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z M8 12l3 3 5-6',
};

export function Glyph({ kind }: { kind: keyof typeof paths }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    <path d={paths[kind]} />
  </svg>;
}

const officeLinks = [
  { label: 'Today', href: '#hw-main', icon: 'grid' },
  { label: 'Castle & rooms', href: '#hall', icon: 'spark' },
  { label: 'Tasks & plan', href: '#plan', icon: 'book' },
  { label: 'Your team', href: '#team', icon: 'people' },
  { label: 'Projects', href: '#projects', icon: 'grid' },
  { label: 'Agents & operator', href: '/hogwarts/operator', icon: 'shield' },
  { label: 'Approvals & launches', href: '/hogwarts/research', icon: 'arrow' },
  { label: 'Connections', href: '#connections', icon: 'link' },
] as const;

export function OfficeNavigation({ office = '', panelId, hidden }: {
  office?: string;
  panelId?: string;
  hidden?: boolean;
}) {
  return <aside id={panelId} className="hw-sidebar" hidden={hidden}>
    <a className="hw-logo" href="/hogwarts">
      <span className="hw-emblem"><Glyph kind="spark" /></span>
      <span>BEJ HUB<small>HOGWARTS OFFICE</small></span>
    </a>
    <div className="hw-nav-label">YOUR WORKSPACE</div>
    <nav aria-label="Office navigation">
      {officeLinks.map(({ label, href, icon }) => {
        const active = !office && href === '#hw-main';
        return <a key={href} href={href.startsWith('#') ? office + href : href}
          className={active ? 'hw-nav-active' : undefined}>
          <Glyph kind={icon} /> {label} {active && <span className="hw-nav-dot" />}
        </a>;
      })}
    </nav>
    <a href="/#needs-review" className="hw-studio-link"><Glyph kind="shield" /> Studio approvals <Glyph kind="arrow" /></a>
    <div className="hw-sidebar-bottom">
      <div className="hw-private"><Glyph kind="shield" /><span>Private office<small>One owner. Your decisions.</small></span></div>
      <a href="/">Return to original studio <span>↗</span></a>
    </div>
  </aside>;
}
