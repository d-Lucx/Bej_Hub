'use client';

import React, { useState } from 'react';
import { SCHEMATIC_EDGES, SCHEMATIC_ROOMS } from '../../scene/floorMapLayout.ts';
import { castleRooms, type RoomId } from '../../lib/hogwarts/floor-map-layout.ts';
import { OfficeModal } from './OfficeModal.tsx';

const floors = { main: 'Main floor', upper: 'Upper floor', dungeon: 'Dungeon' } as const;
type Floor = keyof typeof floors;

export function FloorMapModal({ activeRoom, chamberOpen, select, onClose }: { activeRoom: RoomId | 'overview'; chamberOpen: boolean; select: (room: RoomId | 'overview') => void; onClose: () => void }) {
  const [floor, setFloor] = useState<Floor>(castleRooms.find(room => room.id === activeRoom)?.floor ?? 'main');
  const rooms = SCHEMATIC_ROOMS.filter(room => room.floor === floor);
  const minX = Math.min(...rooms.map(room => room.centerX - room.width / 2)) - 2;
  const minZ = Math.min(...rooms.map(room => room.centerZ - room.depth / 2)) - 2;
  const maxX = Math.max(...rooms.map(room => room.centerX + room.width / 2)) + 2;
  const maxZ = Math.max(...rooms.map(room => room.centerZ + room.depth / 2)) + 2;
  return <OfficeModal title="Castle floor map" onClose={onClose}>
    <div className="h4-toolbar"><label>Floor <select aria-label="Floor" value={floor} onChange={event => setFloor(event.target.value as Floor)}>
      {Object.entries(floors).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
    </select></label><button type="button" onClick={() => select('overview')}>Castle overview</button></div>
    <svg className="h4-floor-map" viewBox={`${minX} ${minZ} ${maxX - minX} ${maxZ - minZ}`} aria-hidden="true">
      {SCHEMATIC_EDGES.filter(edge => edge.floors.includes(floor)).map(edge =>
        <line key={edge.id} x1={edge.fromX} y1={edge.fromZ} x2={edge.toX} y2={edge.toZ} data-stair={edge.isStair} />)}
      {rooms.map(room => <g key={room.id} data-current={activeRoom === room.id}>
        <rect x={room.centerX - room.width / 2} y={room.centerZ - room.depth / 2} width={room.width} height={room.depth} rx={.55} />
        <text x={room.centerX} y={room.centerZ} textAnchor="middle" dominantBaseline="middle">{room.shortName}</text>
      </g>)}
    </svg>
    <div className="h4-room-grid">{castleRooms.filter(room => room.floor === floor).map(room => <button key={room.id} type="button" aria-pressed={activeRoom === room.id}
      disabled={room.id === 'chamber_of_secrets' && !chamberOpen} onClick={() => select(room.id)}>
      {room.title}{room.id === 'chamber_of_secrets' && !chamberOpen ? ' · Locked' : ''}
    </button>)}</div>
  </OfficeModal>;
}
