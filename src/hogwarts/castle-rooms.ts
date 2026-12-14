export interface CastleRoomDescriptor {
  roomId: string;
  title: string;
  wing: 'core' | 'house' | 'classroom' | 'restricted';
  purpose: string;
  route: string;
  status: 'active' | 'partial' | 'planned';
  defaultEnabled: boolean;
}

/** Canonical Hogwarts Castle room directory aligning prompt §§10-11 with live Hub routes. */
export const CASTLE_ROOMS: readonly CastleRoomDescriptor[] = Object.freeze([
  {
    roomId: 'great-hall',
    title: 'The Great Hall',
    wing: 'core',
    purpose: 'Office hub overview, Today plan, isometric scene, and team status.',
    route: '/hogwarts',
    status: 'active',
    defaultEnabled: true,
  },
  {
    roomId: 'headmasters-office',
    title: "Headmaster's Office",
    wing: 'core',
    purpose: 'Dumbledore saved-state Q&A, attention desk, daily briefing, and owner approvals.',
    route: '/hogwarts?panel=rooms#rooms-headmaster-heading',
    status: 'active',
    defaultEnabled: true,
  },
  {
    roomId: 'library',
    title: 'Library & Restricted Section',
    wing: 'core',
    purpose: 'Scoped Obsidian vault memory layout, routine lessons, and exact-diff proposals.',
    route: '/hogwarts?panel=operator#op-library-heading',
    status: 'partial',
    defaultEnabled: true,
  },
  {
    roomId: 'gryffindor',
    title: 'Gryffindor Common Room',
    wing: 'house',
    purpose: 'Bounded implementation, isolated worktrees, and patch delivery.',
    route: '/hogwarts?panel=operator#op-roster-heading',
    status: 'partial',
    defaultEnabled: true,
  },
  {
    roomId: 'slytherin',
    title: 'Slytherin Common Room',
    wing: 'house',
    purpose: 'Operations, admission gate, engine capability matrix, and scoped connectors.',
    route: '/hogwarts?panel=operator#op-engines-heading',
    status: 'partial',
    defaultEnabled: true,
  },
  {
    roomId: 'ravenclaw',
    title: 'Ravenclaw Common Room',
    wing: 'house',
    purpose: 'Research launch review, sealed inputs, and evidence-cited briefs.',
    route: '/hogwarts?panel=research',
    status: 'active',
    defaultEnabled: true,
  },
  {
    roomId: 'hufflepuff',
    title: 'Hufflepuff Common Room',
    wing: 'house',
    purpose: 'Daily planning cadence, Secretary controls, and steady documentation.',
    route: '/hogwarts#plan',
    status: 'active',
    defaultEnabled: true,
  },
  {
    roomId: 'transfiguration',
    title: 'Transfiguration Classroom',
    wing: 'classroom',
    purpose: 'Refactoring, structural transformations, and migration drafts.',
    route: '/hogwarts?panel=operator#op-castle-heading',
    status: 'planned',
    defaultEnabled: true,
  },
  {
    roomId: 'potions',
    title: 'Potions Classroom',
    wing: 'classroom',
    purpose: 'Sandboxed checks, controlled experiments, and evaluation comparisons.',
    route: '/hogwarts?panel=operator#op-castle-heading',
    status: 'planned',
    defaultEnabled: true,
  },
  {
    roomId: 'charms',
    title: 'Charms Classroom',
    wing: 'classroom',
    purpose: 'Agent skills, instruction profiles, and integration templates.',
    route: '/hogwarts?panel=operator#op-roster-heading',
    status: 'partial',
    defaultEnabled: true,
  },
  {
    roomId: 'dada',
    title: 'Defense Against the Dark Arts',
    wing: 'classroom',
    purpose: 'Security containment probes, permission tests, and prompt-injection checks.',
    route: '/hogwarts?panel=operator#op-stop-heading',
    status: 'partial',
    defaultEnabled: true,
  },
  {
    roomId: 'hospital-wing',
    title: 'Hospital Wing',
    wing: 'core',
    purpose: 'Worker health, failed/recovered runs, redacted audit export, and recovery.',
    route: '/hogwarts?panel=operator#op-hospital-heading',
    status: 'active',
    defaultEnabled: true,
  },
  {
    roomId: 'trophy-room',
    title: 'Trophy Room',
    wing: 'core',
    purpose: 'Completed runs ledger history, QA handoffs, and verified artifact refs.',
    route: '/hogwarts?panel=operator#op-trophy-heading',
    status: 'active',
    defaultEnabled: true,
  },
  {
    roomId: 'room-of-requirement',
    title: 'Room of Requirement',
    wing: 'restricted',
    purpose: 'Bounded temporary agent teams with explicit TTL and archive cleanup.',
    route: '/hogwarts?panel=operator#op-requirement-heading',
    status: 'active',
    defaultEnabled: true,
  },
  {
    roomId: 'chamber-of-secrets',
    title: 'Chamber of Secrets',
    wing: 'restricted',
    purpose: 'Disabled-by-default adversarial security sandbox (never a stealth backdoor).',
    route: '/hogwarts?panel=operator#op-castle-heading',
    status: 'planned',
    defaultEnabled: false,
  },
]);

export function listCastleRooms(): CastleRoomDescriptor[] {
  return [...CASTLE_ROOMS];
}

export function findCastleRoom(roomId: string): CastleRoomDescriptor | undefined {
  return CASTLE_ROOMS.find(room => room.roomId === roomId);
}
