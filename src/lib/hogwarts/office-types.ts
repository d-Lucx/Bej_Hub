import type { ProjectTask } from '../../hogwarts/project-contracts.ts';

export type TaskStatus = 'DRAFT' | 'READY' | 'ASSIGNED' | 'IN_PROGRESS' | 'IN_REVIEW' | 'COMPLETED' | 'BLOCKED' | 'CANCELLED';
export type TaskPriority = 'urgent' | 'high' | 'normal' | 'low';

export interface TaskComment {
  id: string;
  sender: 'owner';
  timestamp: string;
  text: string;
}

export interface OfficeTask {
  id: string;
  taskId: string;
  projectId: string;
  project: string;
  title: string;
  status: TaskStatus;
  qaStatus: ProjectTask['status'];
  assigneeId: string | null;
  priority: TaskPriority | null;
  dueDate: string | null;
  plannedDate: string | null;
  estimateMinutes: number | null;
  dependsOn: string[];
  dependencyBlockers: string[];
  tags: string[];
  comments: TaskComment[];
}

export interface OfficeDialogue {
  id: string;
  agentId: string;
  text: string;
  at: string;
}

export type TelemetrySource = 'recorded' | 'simulated';
export type Telemetry = { source: TelemetrySource; value: number } | { source: 'unknown'; value: null };
export interface TelemetrySample {
  at: string;
  value: number;
  source: TelemetrySource;
}

export function hourlyTelemetry(samples: readonly TelemetrySample[], now: Date, max = Infinity) {
  const end = now.getTime();
  const hour = 3600000;
  const start = end - 24 * hour;
  const latest = new Map<number, { at: number; value: Telemetry }>();
  for (const sample of samples) {
    const at = Date.parse(sample.at);
    if (!Number.isFinite(at) || at < start || at > end || !Number.isFinite(sample.value) || sample.value < 0 || sample.value > max) continue;
    const bucket = Math.min(23, Math.floor((at - start) / hour));
    const prior = latest.get(bucket);
    if (!prior || (sample.source === prior.value.source ? at >= prior.at : sample.source === 'recorded')) {
      latest.set(bucket, { at, value: { source: sample.source, value: sample.value } });
    }
  }
  return Array.from({ length: 24 }, (_, i) => ({
    at: new Date(start + (i + 1) * hour).toISOString(),
    value: latest.get(i)?.value ?? { source: 'unknown', value: null } as const,
  }));
}
