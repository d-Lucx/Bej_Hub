import type { AgentProfile, RoomDefinition } from './scene-types.ts';

export const ROOM_DEFINITIONS: RoomDefinition[] = [
  // MAIN / GROUND FLOOR (y = 0)
  {
    id: 'great_hall',
    name: 'The Great Hall',
    floor: 'main',
    subtitle: 'Today & Daily Briefing',
    operationalFunction:
      "Vaulted hammerbeam roof arches framing an enchanted starry sky, 72 floating candles, Gothic lancet windows, four house tables, double oak doors, and the High Table's owl lectern.",
    fandomAesthetic:
      'Scottish baronial Gothic hall with dark stone ashlar, oak dado wainscoting, heraldic house banners, House Point hourglasses, and soaring hammerbeam trusses.',
    architecturalMarkers: [
      'Vaulted Hammerbeam Arches',
      '72 Floating Candles',
      'Enchanted Starry Ceiling',
      'North Rose Tracery Window',
      'Owl-Wing Golden Lectern',
    ],
    cameraPosition: [0, 15.5, 20.5],
    cameraTarget: [0, 1.4, -1.0],
  },
  {
    id: 'library',
    name: 'Library',
    floor: 'main',
    subtitle: 'Shared Obsidian Brain',
    operationalFunction:
      'Groin-vaulted Gothic stone arches, gilded celestial astrolabe chandelier, towering arched oak bookcases, rolling ladders, and Madam Pince’s check-out lectern.',
    fandomAesthetic:
      'Cathedral-like vaulted stone study with cross-ribbed pointed arches, emerald banker lamps, arched reading alcoves, and brass-inlaid floor medallion.',
    architecturalMarkers: [
      'Vaulted Gothic Stone Arches',
      'Groin-Ribbed Keystone Boss',
      'Gilded Astrolabe Chandelier',
      'Arched Oak Bookcase Alcoves',
      'Madam Pince Check-Out Podium',
    ],
    cameraPosition: [-17.0, 9.2, 4.5],
    cameraTarget: [-23.0, 1.4, -3.5],
  },
  {
    id: 'restricted_section',
    name: 'Restricted Section',
    floor: 'main',
    subtitle: 'Controlled Access Boundary',
    operationalFunction:
      'Permission-managed sensitive vault boundary supervised by Madam Pince. No secrets rendered as decorative books.',
    cameraPosition: [-16.8, 8.2, -8.5],
    cameraTarget: [-23.0, 1.3, -15.2],
    restricted: true,
  },
  {
    id: 'transfiguration',
    name: 'Transfiguration',
    floor: 'main',
    subtitle: 'Refactoring & Migrations',
    operationalFunction:
      'Chalkboard diagrams, bird cages, and organized workbenches for refactoring, schema transformations, and migration drafts.',
    cameraPosition: [-17.5, 8.2, -13.2],
    cameraTarget: [-12.5, 1.3, -20.2],
  },
  {
    id: 'charms',
    name: 'Charms Classroom',
    floor: 'main',
    subtitle: 'Skills & Automation',
    operationalFunction:
      'Tiered wooden classroom desks, hearth, and enchanted objects for reusable skills, automation templates, and connector configs.',
    cameraPosition: [17.5, 8.2, -13.2],
    cameraTarget: [12.5, 1.3, -20.2],
  },
  {
    id: 'dada',
    name: 'Defense Against the Dark Arts',
    floor: 'main',
    subtitle: 'Security & Permissions',
    operationalFunction:
      'Protective ward circle, Cornish pixie iron cage, and Foe-Glass for security review, boundary verification, and safety tests.',
    cameraPosition: [28.2, 8.8, 8.2],
    cameraTarget: [22.0, 1.3, 1.5],
  },
  {
    id: 'hufflepuff_common',
    name: 'Hufflepuff Common Room',
    floor: 'main',
    subtitle: 'Planning & Follow-Through',
    operationalFunction:
      'Earthy basement lounge near the kitchens with stacked barrel portal, badger-sett arches, copper lamps, and dancing Herbology plants.',
    cameraPosition: [-16.5, 8.2, 16.2],
    cameraTarget: [-23.0, 1.2, 9.5],
  },
  {
    id: 'hospital_wing',
    name: 'Hospital Wing',
    floor: 'main',
    subtitle: 'Runtime Health & Recovery',
    operationalFunction:
      'Bright arched-window ward with lined white cots and Madam Pomfrey’s station for failed runs, bridge diagnostics, and explicit recovery.',
    cameraPosition: [28.2, 8.2, 19.5],
    cameraTarget: [22.0, 1.2, 13.0],
  },
  {
    id: 'trophy_room',
    name: 'Trophy Room',
    floor: 'main',
    subtitle: 'Verified Deliveries & Reviews',
    operationalFunction:
      'Golden cups, medals, and completed-work displays showcasing verified deliverables and review outcomes.',
    cameraPosition: [0, 8.8, 30.8],
    cameraTarget: [0, 1.4, 22.2],
  },

  // UPPER TOWERS
  {
    id: 'headmaster_office',
    name: "Headmaster's Office",
    floor: 'upper',
    subtitle: 'Approvals & Coordination',
    operationalFunction:
      'Gargoyle spiral stair, rotating Orrery, Sorting Hat, Fawkes, and Pensieve for Dumbledore chat, attention inbox, and owner approvals.',
    cameraPosition: [30.5, 11.8, -11.8],
    cameraTarget: [26.5, 5.2, -20.2],
  },
  {
    id: 'gryffindor_tower',
    name: 'Gryffindor Common Room',
    floor: 'upper',
    subtitle: 'Delivery & Implementation',
    operationalFunction:
      'Circular scarlet and gold hearth tower past the Fat Lady portrait for Codex workbenches, scenario checks, and team handoffs.',
    cameraPosition: [-16.2, 11.8, 28.8],
    cameraTarget: [-23.0, 5.0, 22.0],
  },
  {
    id: 'ravenclaw_tower',
    name: 'Ravenclaw Common Room',
    floor: 'upper',
    subtitle: 'Research & Architecture',
    operationalFunction:
      'Circular blue and bronze tower with bronze eagle knocker, tall arched windows, Rowena statue, and architecture globes.',
    cameraPosition: [-28.0, 12.2, 4.2],
    cameraTarget: [-34.8, 5.0, -3.5],
  },
  {
    id: 'room_of_requirement',
    name: 'Room of Requirement',
    floor: 'upper',
    subtitle: 'Temporary Project Workspaces',
    operationalFunction:
      'Adaptable seventh-floor room opposite Barnabas the Barmy’s tapestry for temporary teams with explicit resources, TTL, and archival.',
    cameraPosition: [5.5, 11.4, -18.5],
    cameraTarget: [0, 4.8, -26.0],
  },

  // DUNGEONS
  {
    id: 'slytherin_dungeon',
    name: 'Slytherin Common Room',
    floor: 'dungeon',
    subtitle: 'Operations & Integrations',
    operationalFunction:
      'Subterranean vault beneath the Black Lake with emerald stone hearth, green-shaded lanterns, and scoped integration controls.',
    cameraPosition: [25.5, 4.4, -2.0],
    cameraTarget: [21.5, -1.4, -9.5],
  },
  {
    id: 'potions_dungeon',
    name: 'Potions Classroom',
    floor: 'dungeon',
    subtitle: 'QA & Evaluation Runs',
    operationalFunction:
      'Damp dungeon lined with pickled specimen jars, stone washing basin, brass scales, and bubbling cauldrons for strict QA runs.',
    cameraPosition: [38.0, 4.4, -2.0],
    cameraTarget: [33.5, -1.4, -9.5],
  },
  {
    id: 'chamber_of_secrets',
    name: 'Chamber of Secrets',
    floor: 'dungeon',
    subtitle: 'Disabled Adversarial Sandbox',
    operationalFunction:
      'Deep basilisk colonnade with towering serpent pillars and wet stone channels. Disabled by default; zero privileged backdoors.',
    cameraPosition: [8.2, 4.4, 31.2],
    cameraTarget: [12.8, -1.4, 24.0],
    restricted: true,
    disabledByDefault: true,
  },
];

/** Static visual cast. Linked work and agent status come from Hub projections. */
export function castleNameplate(name: string): string {
  const parts = name.trim().split(/\s+/);
  const surname = parts.at(-1) ?? '';
  if (surname !== 'Weasley' || parts.length < 2) return surname;
  const first = parts[0];
  return `${first === 'Ginny' ? 'Gi' : first[0]}. Weasley`;
}

export const castleCast: readonly AgentProfile[] = [
  { id: 'dumbledore', name: 'Albus Dumbledore', officeRole: 'Headmaster · Overall Coordinator', homeRoom: 'great_hall', workRoom: 'headmaster_office', visualState: 'idle' },
  { id: 'mcgonagall', name: 'Minerva McGonagall', officeRole: 'Deputy Head · Bej Secretary Persona', homeRoom: 'great_hall', workRoom: 'great_hall', visualState: 'idle' },
  { id: 'hermione', name: 'Hermione Granger', officeRole: 'Research Specialist', homeRoom: 'ravenclaw_tower', workRoom: 'library', visualState: 'idle' },
  { id: 'harry', name: 'Harry Potter', officeRole: 'Coding / Development Worker', homeRoom: 'gryffindor_tower', workRoom: 'gryffindor_tower', visualState: 'idle' },
  { id: 'cedric', name: 'Cedric Diggory', officeRole: 'Quality Assurance Reviewer', homeRoom: 'hufflepuff_common', workRoom: 'potions_dungeon', visualState: 'idle' },
  { id: 'snape', name: 'Severus Snape', officeRole: 'Strict Code & Pipeline Review', homeRoom: 'slytherin_dungeon', workRoom: 'potions_dungeon', visualState: 'idle' },
  { id: 'pomfrey', name: 'Poppy Pomfrey', officeRole: 'Runtime Health & Recovery', homeRoom: 'hospital_wing', workRoom: 'hospital_wing', visualState: 'idle' },
  { id: 'pince', name: 'Irma Pince', officeRole: 'Memory Catalog & Access Librarian', homeRoom: 'restricted_section', workRoom: 'restricted_section', visualState: 'idle' },
  { id: 'flitwick', name: 'Filius Flitwick', officeRole: 'Skills & Automation Supervisor', homeRoom: 'charms', workRoom: 'charms', visualState: 'idle' },
  { id: 'moody', name: 'Alastor Moody', officeRole: 'Security & Adversarial Review', homeRoom: 'dada', workRoom: 'dada', visualState: 'idle' },
  { id: 'luna', name: 'Luna Lovegood', officeRole: 'Creative Exploration & Hypotheses', homeRoom: 'ravenclaw_tower', workRoom: 'ravenclaw_tower', visualState: 'idle' },
  { id: 'dobby', name: 'Dobby', officeRole: 'Bounded Utility & File Prep', homeRoom: 'hufflepuff_common', workRoom: 'trophy_room', visualState: 'idle' },
  { id: 'ron', name: 'Ron Weasley', officeRole: 'Scenario & Edge-Case Strategist', homeRoom: 'great_hall', workRoom: 'gryffindor_tower', visualState: 'idle' },
  { id: 'neville', name: 'Neville Longbottom', officeRole: 'Vault Hygiene & Herbology Maintainer', homeRoom: 'hufflepuff_common', workRoom: 'hufflepuff_common', visualState: 'idle' },
  { id: 'hagrid', name: 'Rubeus Hagrid', officeRole: 'Onboarding & Environment Setup', homeRoom: 'great_hall', workRoom: 'great_hall', visualState: 'idle' },
  { id: 'ginny', name: 'Ginny Weasley', officeRole: 'Delivery & Concise Communications', homeRoom: 'gryffindor_tower', workRoom: 'trophy_room', visualState: 'idle' },
  { id: 'cho', name: 'Cho Chang', officeRole: 'Research Synthesis & Quality Support', homeRoom: 'ravenclaw_tower', workRoom: 'library', visualState: 'idle' },
  { id: 'sprout', name: 'Pomona Sprout', officeRole: 'Knowledge & Support Supervisor', homeRoom: 'hufflepuff_common', workRoom: 'hufflepuff_common', visualState: 'idle' },
  { id: 'lupin', name: 'Remus Lupin', officeRole: 'Mentoring & Difficult-Task Coaching', homeRoom: 'dada', workRoom: 'dada', visualState: 'idle' },
  { id: 'arthur', name: 'Arthur Weasley', officeRole: 'Tool & External Connector Specialist', homeRoom: 'charms', workRoom: 'charms', visualState: 'idle' },
  { id: 'molly', name: 'Molly Weasley', officeRole: 'Capacity, Reminders & Team Support', homeRoom: 'great_hall', workRoom: 'hufflepuff_common', visualState: 'idle' },
  { id: 'bill', name: 'Bill Weasley', officeRole: 'Data Migration & Operational Integrity', homeRoom: 'transfiguration', workRoom: 'transfiguration', visualState: 'idle' },
  { id: 'charlie', name: 'Charlie Weasley', officeRole: 'Runtime Resources & Heavy Workloads', homeRoom: 'room_of_requirement', workRoom: 'potions_dungeon', visualState: 'idle' },
  { id: 'fred', name: 'Fred Weasley', officeRole: 'Prototype & Experiment Specialist', homeRoom: 'gryffindor_tower', workRoom: 'room_of_requirement', visualState: 'idle' },
  { id: 'george', name: 'George Weasley', officeRole: 'Evaluation & Prototype Partner', homeRoom: 'gryffindor_tower', workRoom: 'room_of_requirement', visualState: 'idle' },
  { id: 'percy', name: 'Percy Weasley', officeRole: 'Reporting & Audit Records', homeRoom: 'great_hall', workRoom: 'headmaster_office', visualState: 'idle' },
  { id: 'tonks', name: 'Nymphadora Tonks', officeRole: 'Adaptable Interface & Prototype Specialist', homeRoom: 'hufflepuff_common', workRoom: 'dada', visualState: 'idle' },
  { id: 'kreacher', name: 'Kreacher', officeRole: 'Legacy Archive & Policy-Gated Cleanup', homeRoom: 'slytherin_dungeon', workRoom: 'restricted_section', visualState: 'idle' },
  { id: 'hedwig', name: 'Hedwig', officeRole: 'Notification Mascot (Non-Autonomous)', homeRoom: 'headmaster_office', workRoom: 'headmaster_office', visualState: 'idle' },
  { id: 'sorting_hat', name: 'Sorting Hat', officeRole: 'Team & Role Recommendation Interface', homeRoom: 'headmaster_office', workRoom: 'headmaster_office', visualState: 'idle' },
];
