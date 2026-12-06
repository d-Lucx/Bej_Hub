import { deriveAgentPriority as hubPriority } from '../lib/hogwarts/agentStamina.ts';
import type { AgentPriorityLevel, AgentProfile, OfficeTask } from './scene-types.ts';

export const PRIORITY_META = {
  critical: { label: 'Urgent', shortLabel: 'Urgent', threeHex: 0xef4444, baseOpacity: 0.72, pulseSpeed: 4.8 },
  high: { label: 'High', shortLabel: 'High', threeHex: 0xf59e0b, baseOpacity: 0.64, pulseSpeed: 3.3 },
  normal: { label: 'Normal', shortLabel: 'Normal', threeHex: 0x10b981, baseOpacity: 0.52, pulseSpeed: 2.1 },
  low: { label: 'Low', shortLabel: 'Low', threeHex: 0x38bdf8, baseOpacity: 0.36, pulseSpeed: 1.4 },
  none: { label: 'Unknown', shortLabel: 'Unknown', threeHex: 0x64748b, baseOpacity: 0, pulseSpeed: 0 },
} satisfies Record<AgentPriorityLevel, {label: string; shortLabel: string; threeHex: number; baseOpacity: number; pulseSpeed: number}>;

export function deriveAgentPriority(agent: AgentProfile, tasks: readonly OfficeTask[], offline: boolean): AgentPriorityLevel {
  if (offline || agent.paused || !agent.linked) return 'none';
  return tasks.some(task => task.assigneeId === agent.id && task.status === 'BLOCKED') ? 'critical' : hubPriority(tasks, agent.id);
}
