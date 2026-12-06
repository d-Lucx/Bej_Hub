'use client';

import React, { useMemo } from 'react';
import { getAgent24hStaminaSeries } from '../../lib/hogwarts/agentStamina.ts';
import type { TelemetrySample } from '../../lib/hogwarts/office-types.ts';
import { TelemetrySparkline } from './TelemetrySparkline.tsx';

export function AgentStaminaSparkline({ agentName, samples, now }: { agentName: string; samples: readonly TelemetrySample[]; now: Date }) {
  const points = useMemo(() => getAgent24hStaminaSeries(samples, now), [samples, now]);
  return <TelemetrySparkline title={`${agentName} · 24-hour stamina`} points={points} unit="%" maximum={100} />;
}
