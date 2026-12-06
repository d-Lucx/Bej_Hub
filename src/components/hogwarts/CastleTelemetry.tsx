'use client';

import React, { useEffect, useState } from 'react';
import type { OfficeDialogue } from '../../lib/hogwarts/office-types.ts';
import type { RoomOccupancySample } from '../../lib/hogwarts/roomOccupancy.ts';
import { RoomOccupancySparkline } from './RoomOccupancySparkline.tsx';
import { SentimentDashboard } from './SentimentDashboard.tsx';

export function CastleTelemetry({ dialogues, occupancy, agents }: {
  dialogues: readonly OfficeDialogue[]; occupancy: readonly RoomOccupancySample[]; agents: readonly { id: string; house: string }[];
}) {
  const [now, setNow] = useState<Date>();
  useEffect(() => setNow(new Date()), [dialogues, occupancy]);
  if (!now) return null;
  return <div className="hwv-analytics-grid">
    <RoomOccupancySparkline room="library" samples={occupancy} now={now} />
    <SentimentDashboard dialogues={dialogues} agents={agents} now={now} sessionOnly />
  </div>;
}
