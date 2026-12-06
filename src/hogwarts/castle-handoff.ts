export const castleHandoffWaypoints = [
  '14,6', '14,5', '13,5', '12,5', '11,5', '10,5', '9,5', '8,5', '7,5',
  '6,5', '5,5', '4,5', '3,5', '2,5',
] as const;

export const castleHandoffStepMs = 100;

export const castleHandoffAgents = { sender: 'hermione-research', receiver: 'harry-development' } as const;

export type CastleHandoffSnapshot =
  | { handoffRevision: null; workingRevision: null }
  | { handoffRevision: number; workingRevision: number | null };

export type CastleHandoffEvent =
  | { kind: 'handoff_recorded'; revision: number }
  | { kind: 'receiving_work_started'; revision: number; handoffRevision: number };

export type CastleHandoffState =
  | { phase: 'idle'; revision: number }
  | { phase: 'in_flight'; revision: number; handoffRevision: number; workStarted: boolean }
  | { phase: 'delivered' | 'working'; revision: number; handoffRevision: number };

export const castleHandoffPreview = [
  { kind: 'handoff_recorded', revision: 1 },
  { kind: 'receiving_work_started', revision: 2, handoffRevision: 1 },
] as const satisfies readonly CastleHandoffEvent[];

export function createCastleHandoff(): CastleHandoffState {
  return { phase: 'idle', revision: 0 };
}

export function applyCastleHandoffEvent(state: CastleHandoffState, event: CastleHandoffEvent): CastleHandoffState {
  if (event.revision <= state.revision) return state;
  if (event.kind === 'handoff_recorded') {
    return { phase: 'in_flight', revision: event.revision, handoffRevision: event.revision, workStarted: false };
  }
  if (state.phase === 'idle' || state.handoffRevision !== event.handoffRevision) return state;
  if (state.phase === 'in_flight') return { ...state, revision: event.revision, workStarted: true };
  return { ...state, phase: 'working', revision: event.revision };
}

export function finishCastleHandoff(state: CastleHandoffState, handoffRevision: number): CastleHandoffState {
  if (state.phase !== 'in_flight' || state.handoffRevision !== handoffRevision) return state;
  return {
    phase: state.workStarted ? 'working' : 'delivered',
    revision: state.revision,
    handoffRevision,
  };
}

export function syncCastleHandoff(
  state: CastleHandoffState, snapshot: CastleHandoffSnapshot, animateNew: boolean,
): CastleHandoffState {
  const { handoffRevision, workingRevision } = snapshot;
  if (handoffRevision === null) return state.phase === 'idle' ? state : createCastleHandoff();

  const previous = state.phase === 'idle' ? null : state.handoffRevision;
  if (animateNew && (previous === null || handoffRevision > previous)) {
    const flight = applyCastleHandoffEvent(createCastleHandoff(), { kind: 'handoff_recorded', revision: handoffRevision });
    return workingRevision === null ? flight : applyCastleHandoffEvent(flight, {
      kind: 'receiving_work_started', revision: workingRevision, handoffRevision,
    });
  }
  const revision = Math.max(previous === handoffRevision ? state.revision : handoffRevision, workingRevision ?? 0);
  if (state.phase === 'in_flight' && previous === handoffRevision) {
    const workStarted = workingRevision !== null;
    return state.workStarted === workStarted && state.revision === revision ? state : { ...state, revision, workStarted };
  }
  const phase = workingRevision === null ? 'delivered' : 'working';
  return state.phase === phase && previous === handoffRevision && state.revision === revision
    ? state : { phase, handoffRevision, revision };
}
