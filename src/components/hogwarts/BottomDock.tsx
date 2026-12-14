'use client';

import React, { useRef } from 'react';
import { BookOpen, CalendarDays, Castle, ChartNoAxesCombined, ClipboardList, Link2, ShieldCheck, UsersRound } from 'lucide-react';

export const officeTabs = [
  { id: 'castle', label: 'Castle', icon: Castle }, { id: 'today', label: 'Today', icon: CalendarDays },
  { id: 'tasks', label: 'Tasks', icon: ClipboardList }, { id: 'agents', label: 'Agents', icon: UsersRound },
  { id: 'sentiment', label: 'Sentiment', icon: ChartNoAxesCombined }, { id: 'memory', label: 'Memory', icon: BookOpen },
  { id: 'approvals', label: 'Approvals', icon: ShieldCheck }, { id: 'connections', label: 'Connections', icon: Link2 },
] as const;
export type OfficeTab = (typeof officeTabs)[number]['id'];

export function OfficeTabs({ current, select, reviewCount }: { current: OfficeTab; select: (id: OfficeTab) => void; reviewCount?: number }) {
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
  return <nav aria-label="Hogwarts office views">
    <div className="h4-tabs">
    <div className="h4-views" role="tablist" aria-label="Office workspaces" ref={tabs}>
      {officeTabs.map(({ id, label }, index) => <button key={id} id={`h4-tab-${id}`}
        type="button" role="tab" aria-controls={`h4-panel-${id}`} aria-selected={current === id}
        tabIndex={current === id ? 0 : -1} onKeyDown={event => handleKey(event, index)} onClick={() => select(id)}>
        {label}{id === 'approvals' && reviewCount !== undefined ? ` (${reviewCount})` : ''}
      </button>)}
    </div>
    <button type="button" popoverTarget="rooms-menu">Rooms</button>
    <button type="button" popoverTarget="operator-menu">Operator</button>
    </div>
  </nav>;
}
