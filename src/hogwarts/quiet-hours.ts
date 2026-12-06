/** Quiet hours are 22:00-06:00 Asia/Manila (no ambient system timezone dependency). */
export function manilaHour(now = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    hour: 'numeric',
    hour12: false,
  }).formatToParts(now);
  const hourStr = parts.find(p => p.type === 'hour')?.value ?? '0';
  return Number(hourStr) % 24;
}

export function isQuietHoursManila(now = new Date()): boolean {
  const hour = manilaHour(now);
  return hour >= 22 || hour < 6;
}

export interface AlertDispatchDecision {
  decision: 'dispatch_now' | 'defer_until_quiet_hours_end';
  quietHoursActive: boolean;
  bypassReason: 'owner_marked_urgent' | null;
  agentUrgencyIgnored: boolean;
}

/**
 * Evaluates whether an outbound notification may dispatch immediately or must defer.
 * Only explicit owner-marked urgency may bypass 22:00-06:00 Asia/Manila quiet hours.
 */
export function evaluateAlertDispatchPolicy(input: {
  now?: Date;
  ownerMarkedUrgent: boolean;
  agentSuggestedUrgent?: boolean;
}): AlertDispatchDecision {
  const quiet = isQuietHoursManila(input.now ?? new Date());
  const agentUrgencyIgnored = Boolean(input.agentSuggestedUrgent && !input.ownerMarkedUrgent && quiet);
  if (!quiet) {
    return {
      decision: 'dispatch_now',
      quietHoursActive: false,
      bypassReason: input.ownerMarkedUrgent ? 'owner_marked_urgent' : null,
      agentUrgencyIgnored: false,
    };
  }
  if (input.ownerMarkedUrgent) {
    return {
      decision: 'dispatch_now',
      quietHoursActive: true,
      bypassReason: 'owner_marked_urgent',
      agentUrgencyIgnored: false,
    };
  }
  return {
    decision: 'defer_until_quiet_hours_end',
    quietHoursActive: true,
    bypassReason: null,
    agentUrgencyIgnored,
  };
}

export interface CatchupTaskCandidate {
  id: string;
  title: string;
  status: 'open' | 'completed' | 'cancelled';
  obsolete: boolean;
}

/**
 * Produces at most one routine reconnect catch-up summary after quiet hours end,
 * excluding completed, cancelled, or obsolete tasks.
 */
export function buildReconnectCatchupSummary(input: {
  reconnectEpochKey: string;
  reconnectAt?: Date;
  tasks: CatchupTaskCandidate[];
  deliveredEpochs: readonly string[];
}) {
  if (input.deliveredEpochs.includes(input.reconnectEpochKey)) {
    return { status: 'already_delivered' as const, items: [] as CatchupTaskCandidate[] };
  }
  if (isQuietHoursManila(input.reconnectAt ?? new Date())) {
    return { status: 'deferred_quiet_hours' as const, items: [] as CatchupTaskCandidate[] };
  }
  const active = input.tasks.filter(t => t.status === 'open' && !t.obsolete);
  return { status: 'ready' as const, items: active };
}
