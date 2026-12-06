'use client';

import React, { useRef } from 'react';
import { BookOpen, CalendarDays, Castle, ChartNoAxesCombined, ChevronsDown, ChevronsUp, ClipboardList, Link2, ShieldCheck, UsersRound } from 'lucide-react';

export const officeTabs = [
  { id: 'castle', label: 'Castle', icon: Castle }, { id: 'today', label: 'Today', icon: CalendarDays },
  { id: 'tasks', label: 'Tasks', icon: ClipboardList }, { id: 'agents', label: 'Agents', icon: UsersRound },
  { id: 'sentiment', label: 'Sentiment', icon: ChartNoAxesCombined }, { id: 'memory', label: 'Memory', icon: BookOpen },
  { id: 'approvals', label: 'Approvals', icon: ShieldCheck }, { id: 'connections', label: 'Connections', icon: Link2 },
] as const;
export type OfficeTab = (typeof officeTabs)[number]['id'];

export function BottomDock({ current, collapsed, select, toggle }: { current: OfficeTab; collapsed: boolean; select: (id: OfficeTab) => void; toggle: () => void }) {
  const tabs = useRef<HTMLDivElement>(null);
  const handleKey = (event: React.KeyboardEvent, index: number) => {
    let next: number;
    switch (event.key) {
      case 'ArrowLeft': next = (index + officeTabs.length - 1) % officeTabs.length; break;
      case 'ArrowRight': next = (index + 1) % officeTabs.length; break;
      case 'Home': next = 0; break;
      case 'End': next = officeTabs.length - 1; break;
      default: return;
    }
    event.preventDefault();
    select(officeTabs[next].id);
    tabs.current?.querySelectorAll('button')[next]?.focus();
  };
  return <div className="h4-dock">
    <button type="button" aria-expanded={!collapsed} aria-controls="h4-office-hud" aria-keyshortcuts="H" onClick={toggle}>
      {collapsed ? <ChevronsUp size={18} aria-hidden="true" /> : <ChevronsDown size={18} aria-hidden="true" />}
      {collapsed ? 'Show office HUD' : 'Hide office HUD'} <kbd>H</kbd>
    </button>
    <div className="h4-tabs" role="tablist" aria-label="Office workspaces" hidden={collapsed} ref={tabs}>
      {officeTabs.map(({ id, label, icon: Icon }, index) => <button key={id} id={`h4-tab-${id}`}
        type="button" role="tab" aria-controls={`h4-panel-${id}`} aria-selected={current === id}
        tabIndex={current === id ? 0 : -1} onKeyDown={event => handleKey(event, index)} onClick={() => select(id)}>
        <Icon size={18} aria-hidden="true" />{label}
      </button>)}
    </div>
  </div>;
}
