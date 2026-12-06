'use client';

import React, { useMemo } from 'react';
import { getRoom24hOccupancy, type RoomOccupancySample } from '../../lib/hogwarts/roomOccupancy.ts';
import { castleRooms, type RoomId } from '../../lib/hogwarts/floor-map-layout.ts';
import { TelemetrySparkline } from './TelemetrySparkline.tsx';

export function RoomOccupancySparkline({ room, samples, now }: { room: RoomId; samples: readonly RoomOccupancySample[]; now: Date }) {
  const points = useMemo(() => getRoom24hOccupancy(room, samples, now), [room, samples, now]);
  return <TelemetrySparkline title={`${castleRooms.find(item => item.id === room)?.title ?? room} · 24-hour occupancy`} points={points} />;
}
