import { hourlyTelemetry, type OfficeTask, type Telemetry, type TelemetrySample } from './office-types.ts';

export type StaminaTier = 'fresh' | 'warmed' | 'fatigued' | 'exhausted';
export type AgentPriorityLevel = 'critical' | 'high' | 'normal' | 'low' | 'none';
export const PRIORITY_META = {
  critical: { label: 'Urgent', color: '#ef6262' },
  high: { label: 'High', color: '#efad58' },
  normal: { label: 'Normal', color: '#d5b66b' },
  low: { label: 'Low', color: '#8faac4' },
  none: { label: 'Unknown', color: '#a7a7a7' },
} satisfies Record<AgentPriorityLevel, { label: string; color: string }>;

export function getAgent24hStaminaSeries(samples: readonly TelemetrySample[], now = new Date()) {
  return hourlyTelemetry(samples, now, 100);
}

export function computeAgentStaminaState(stamina: Telemetry): { stamina: Telemetry; tier: StaminaTier | 'unknown' } {
  const value = stamina.value;
  const tier = value === null ? 'unknown' : value >= 80 ? 'fresh' : value >= 55 ? 'warmed' : value >= 30 ? 'fatigued' : 'exhausted';
  return { stamina, tier };
}

/** The stamina model is a UI simulation. A completion with missing history stays unknown. */
export function applyTaskCompletionFatigue(stamina: Telemetry): Telemetry {
  return stamina.source === 'unknown' ? stamina : { source: 'simulated', value: Math.max(10, stamina.value - 22) };
}

export function resetAgentFatigue(restedAt: string): TelemetrySample {
  return { at: restedAt, source: 'simulated', value: 100 };
}

export function deriveAgentPriority(tasks: readonly OfficeTask[], agentId: string): AgentPriorityLevel {
  const open = tasks.filter(task => task.assigneeId === agentId && task.status !== 'COMPLETED' && task.status !== 'CANCELLED');
  for (const priority of ['urgent', 'high', 'normal', 'low'] as const) {
    if (open.some(task => task.priority === priority)) return priority === 'urgent' ? 'critical' : priority;
  }
  return 'none';
}
