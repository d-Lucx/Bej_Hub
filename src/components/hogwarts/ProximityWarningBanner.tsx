'use client';

import React from 'react';
import { TriangleAlert } from 'lucide-react';
import type { detectRoomProximityConflicts } from '../../lib/hogwarts/proximityConflicts.ts';
import { castleRooms, type RoomId } from '../../lib/hogwarts/floor-map-layout.ts';

export function ProximityWarningBanner({ conflicts, select }: { conflicts: ReturnType<typeof detectRoomProximityConflicts>; select: (id: RoomId) => void }) {
  if (!conflicts.length) return null;
  const room = conflicts[0].room;
  return <aside className="h4-warning" aria-label="Planned room overlaps">
    <TriangleAlert size={19} aria-hidden="true" />
    <p>{conflicts.length} planned {conflicts.length === 1 ? 'overlap' : 'overlaps'} based on saved Secretary time slots and castle work areas.</p>
    <button type="button" onClick={() => select(room)}>View {castleRooms.find(item => item.id === room)?.title ?? 'room'}</button>
  </aside>;
}
