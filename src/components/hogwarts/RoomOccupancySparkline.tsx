'use client';

import React, { useMemo } from 'react';
import { getRoom24hOccupancy, type RoomOccupancySample } from '../../lib/hogwarts/roomOccupancy.ts';
import { castleRooms, type RoomId } from '../../lib/hogwarts/floor-map-layout.ts';
import { TelemetrySparkline } from './TelemetrySparkline.tsx';

export function RoomOccupancySparkline({ room, samples, now }: { room: RoomId; samples: readonly RoomOccupancySample[]; now: Date }) {
  const points = useMemo(() => getRoom24hOccupancy(room, samples, now), [room, samples, now]);
  const current = points.at(-1)?.value.value;
  const values = samples.filter(item=>item.room===room && Date.parse(item.at)<=now.getTime() &&
    Date.parse(item.at)>now.getTime()-86400000 && Number.isSafeInteger(item.value) && item.value>=0);
  const peak = values.reduce((max,item)=>Math.max(max,item.value),0);
  return <div className="h4-occupancy">
    <div><strong>24h Occupancy</strong><span>Now {current ?? '—'} · Peak {values.length ? peak : '—'}</span></div>
    <TelemetrySparkline title={`${castleRooms.find(item => item.id === room)?.title ?? room} · 24-hour occupancy`} points={points} />
  </div>;
}
