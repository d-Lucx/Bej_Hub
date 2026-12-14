'use client';

import React, { useState } from 'react';
import { castleRooms, type RoomId } from '../../lib/hogwarts/floor-map-layout.ts';

const floors = [
  { id: 'all', name: 'All Floors' },
  { id: 'main', name: 'Main Floor' },
  { id: 'upper', name: 'Upper Towers' },
  { id: 'dungeon', name: 'Dungeons' },
] as const;

export function CastleControlDock({ room, selectRoom, chamberOpen, collapsed, toggle, children }: {
  room: RoomId | 'overview'; selectRoom: (room: RoomId | 'overview') => void; chamberOpen: boolean;
  collapsed: boolean; toggle: () => void; children: React.ReactNode;
}) {
  return <div className="h4-dock">
    <button className="h4-dock-toggle" type="button" aria-expanded={!collapsed}
      aria-controls="h4-dock-content" aria-keyshortcuts="H" onClick={toggle}>
      {collapsed ? 'Show Controls' : 'Hide Controls'} <kbd>H</kbd>
    </button>
    <section id="h4-dock-content" className="h4-float h4-dock-content" aria-label="Castle controls" hidden={collapsed}>
      <RoomPicker room={room} selectRoom={selectRoom} chamberOpen={chamberOpen} />
      <div className="h4-dock-actions">{children}</div>
    </section>
  </div>;
}

export function RoomPicker({room, selectRoom, chamberOpen}: Pick<React.ComponentProps<typeof CastleControlDock>, "room" | "selectRoom" | "chamberOpen">) {
  const [floor, setFloor] = useState<(typeof floors)[number]['id']>('all');
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const visible = castleRooms.filter(item => (floor === 'all' || floor === item.floor) && item.title.toLowerCase().includes(query));
  return <>
      <div className="h4-dock-filters">
        <div role="group" aria-label="Filter rooms by floor">
          {floors.map(item => <button key={item.id} type="button" aria-pressed={floor === item.id} onClick={() => setFloor(item.id)}>
            {item.name}{item.id === 'all' ? ` (${castleRooms.length})` : ''}
          </button>)}
        </div>
        <span className="h4-shortcut-hints">0 Overview · 1–8 Views · H Hide · ? Shortcuts</span>
        <input type="search" aria-label="Find room" placeholder="Find room…" value={search} onChange={event => setSearch(event.target.value)} />
      </div>
      <div className="h4-room-jumps" role="group" aria-label="Jump to room">
        <button type="button" aria-pressed={room === 'overview'} onClick={() => selectRoom('overview')}>Overview (0)</button>
        {visible.map(item => <button key={item.id} type="button" data-restricted={item.restricted || undefined}
          disabled={item.id === 'chamber_of_secrets' && !chamberOpen} aria-pressed={room === item.id}
          onClick={() => selectRoom(item.id)}>{item.title}</button>)}
        {visible.length === 0 && <span role="status">No matching rooms.</span>}
      </div>
  </>;
}
