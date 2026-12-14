'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  castlePath, castleStops, castleTile, createCastleWalk, dismissCastlePanel,
  interactCastleWalk, jumpCastleWalk, moveCastleWalk, searchCastleDestinations,
  type CastleDestinationId, type CastleDirection, type CastleWalkState,
} from '../../src/hogwarts/castle-walk';
import CastleWalkScene from './castle-walk-scene';
import { castleVisualCharacterIds } from '../../src/hogwarts/castle-ambient';
import { useCastleDevelopmentActivity } from './use-castle-development-activity.ts';
import { OfficeNavigation } from './office-navigation';
import {
  applyCastleHandoffEvent, castleHandoffPreview, castleHandoffStepMs, castleHandoffWaypoints,
  createCastleHandoff, finishCastleHandoff, syncCastleHandoff, type CastleHandoffSnapshot,
} from '../../src/hogwarts/castle-handoff';
import './castle-walk.css';

const arrows: Record<string, CastleDirection> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
};

const panels = {
  memory: { title: 'Library · Memory', links: [
    { href: '/hogwarts/rooms#rooms-library-heading', label: 'Search scoped Library notes' },
    { href: '/hogwarts/operator#op-library-heading', label: 'View vault layout' },
  ] },
  trophy: { title: 'Trophy Room · Display case', links: [
    { href: '/hogwarts/operator#op-trophy-heading', label: 'Open verified delivery history' },
  ] },
  restricted: {
    title: 'Library · Restricted Section',
    description: 'The rope marks the end of the walkable Library. Use the owner Library workspace to review scoped notes and access policy.',
    links: [{ href: '/hogwarts/rooms#rooms-library-heading', label: 'Open the owner Library workspace' }],
  },
  transfiguration: {
    title: 'Transfiguration · Demonstration desk',
    links: [{ href: '/hogwarts/operator#op-castle-heading', label: 'Open the Castle Rooms index' }],
  },
  charms: {
    title: 'Charms · Feather lectern',
    links: [{ href: '/hogwarts/operator#op-roster-heading', label: 'Open agent skills and profiles' }],
  },
  dada: {
    title: 'Defense Against the Dark Arts · Dragon exhibit',
    links: [{ href: '/hogwarts/rooms', label: 'Open the Castle Rooms directory' }],
  },
  hospital: {
    title: 'Hospital Wing · Recovery desk',
    links: [{ href: '/hogwarts/operator#op-hospital-heading', label: 'Open worker diagnostics and recovery' }],
  },
  chamber: {
    title: 'Chamber of Secrets · Sealed entrance',
    description: 'The stone basin marks the sealed entrance. The walkable route ends here.',
    links: [],
  },
  requirement: {
    title: 'Room of Requirement · Threshold',
    description: 'Review temporary teams and their expiry in the Operator workspace.',
    links: [{ href: '/hogwarts/operator#op-requirement-heading', label: 'Open temporary teams' }],
  },
  headmaster: {
    title: 'Headmaster’s Office · Gargoyle threshold',
    description: 'The tower entrance leads to the owner workspace for reviewing pending decisions.',
    links: [{ href: '/hogwarts/rooms#rooms-headmaster-heading', label: 'Open the Headmaster’s Office workspace' }],
  },
  gryffindor: {
    title: 'Gryffindor · Fat Lady portrait',
    links: [{ href: '/hogwarts/operator#op-roster-heading', label: 'Open agent profiles' }],
  },
  ravenclaw: {
    title: 'Ravenclaw · Bronze eagle',
    links: [{ href: '/hogwarts/research', label: 'Open Research workspace' }],
  },
  kitchens: {
    title: 'Kitchens · Preparation table',
    description: 'The kitchens sit beneath the Great Hall. The barrel passage leads to Hufflepuff.',
    links: [],
  },
  hufflepuff: {
    title: 'Hufflepuff · Barrel entrance',
    links: [{ href: '/hogwarts#plan', label: 'Open the daily plan' }],
  },
  potions: {
    title: 'Potions · Cauldron workbench',
    links: [{ href: '/hogwarts/operator#op-castle-heading', label: 'Open the Castle Rooms index' }],
  },
  slytherin: {
    title: 'Slytherin · Hidden doorway',
    links: [{ href: '/hogwarts/operator#op-engines-heading', label: 'Open engine capabilities' }],
  },
} as const;

const interactions: Record<string, string> = {
  [castleStops.shelf]: 'Open Memory shelf',
  [castleStops.trophyCase]: 'Inspect trophy case',
  [castleStops.restrictedThreshold]: 'Inspect Restricted Section gate',
  [castleStops.transfigurationDesk]: 'Inspect demonstration desk',
  [castleStops.charmsLectern]: 'Inspect feather lectern',
  [castleStops.defenseDisplay]: 'Inspect dragon exhibit',
  [castleStops.hospitalDesk]: 'Inspect recovery desk',
  [castleStops.chamberBasin]: 'Inspect sealed basin',
  [castleStops.requirementDoor]: 'Inspect Room of Requirement door',
  [castleStops.headmasterThreshold]: 'Inspect tower gargoyle',
  [castleStops.gryffindorPortrait]: 'Inspect Fat Lady portrait',
  [castleStops.ravenclawDoor]: 'Inspect eagle knocker',
  [castleStops.kitchenTable]: 'Inspect preparation table',
  [castleStops.hufflepuffBarrels]: 'Inspect Hufflepuff barrels',
  [castleStops.potionsBench]: 'Inspect cauldron workbench',
  [castleStops.slytherinWall]: 'Inspect Slytherin doorway',
  [castleStops.landing]: 'Talk to McGonagall',
};

export default function CastleWalk({ live, destination }: { live: boolean; destination?: CastleDestinationId }) {
  const [walk, setWalk] = useState(() => createCastleWalk(destination));
  const panelOpen = walk.panel !== null;
  const panel = walk.panel ? panels[walk.panel] : null;
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [roomsOpen, setRoomsOpen] = useState(false);
  const [roomQuery, setRoomQuery] = useState('');
  const [rosterOpen, setRosterOpen] = useState(false);
  const [employeeIds, setEmployeeIds] = useState<string[] | null>(null);
  const [rosterNotice, setRosterNotice] = useState('');
  const [handoff, setHandoff] = useState(createCastleHandoff);
  const [connection, setConnection] = useState<'connecting' | 'ready' | 'owner' | 'local' | 'offline'>('connecting');
  const [motionPaused, setMotionPaused] = useState(false);
  const current = useRef(walk);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const closeButton = useRef<HTMLButtonElement>(null);
  const map = useRef<HTMLDivElement>(null);
  const workspaceButton = useRef<HTMLButtonElement>(null);
  const roomsButton = useRef<HTMLButtonElement>(null);
  const roomSearch = useRef<HTMLInputElement>(null);

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (panelOpen) closeButton.current?.focus();
  }, [panelOpen]);
  useEffect(() => {
    if (roomsOpen) roomSearch.current?.focus();
  }, [roomsOpen]);

  useEffect(() => {
    if (!live || !rosterOpen) return;
    const controller = new AbortController();
    let refresh: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const response = await fetch('/api/hogwarts/castle-roster', {
          cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
        });
        if (controller.signal.aborted) return;
        if (!response.ok) {
          setEmployeeIds(null);
          setRosterNotice(response.status === 401 ? 'Connect the local owner session to see employee links.'
            : 'Employee links are unavailable.');
          return;
        }
        const { employeeIds: ids } = await response.json() as { employeeIds: string[] };
        if (controller.signal.aborted) return;
        setEmployeeIds(ids);
        setRosterNotice('');
      } catch {
        if (!controller.signal.aborted) {
          setEmployeeIds(null);
          setRosterNotice('Employee links are unavailable.');
        }
      } finally {
        if (!controller.signal.aborted) refresh = setTimeout(poll, 12000);
      }
    }
    void poll();
    return () => { controller.abort(); clearTimeout(refresh); };
  }, [live, rosterOpen]);

  useEffect(() => {
    if (!live) return;
    const controller = new AbortController();
    let refresh: ReturnType<typeof setTimeout>;
    let baselined = false;
    let stopped = false;
    function disconnect(state: 'owner' | 'local' | 'offline') {
      baselined = false;
      setHandoff(createCastleHandoff());
      setConnection(state);
    }
    async function poll() {
      try {
        const response = await fetch('/api/hogwarts/castle-handoff', {
          cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
        });
        if (controller.signal.aborted) return;
        if (response.status === 401 || response.status === 403) {
          disconnect(response.status === 401 ? 'owner' : 'local');
          stopped = true;
          return;
        }
        if (!response.ok) throw Error('Castle handoff status unavailable');
        const snapshot = await response.json() as CastleHandoffSnapshot;
        if (controller.signal.aborted) return;
        const animateNew = baselined;
        baselined = true;
        setHandoff(state => syncCastleHandoff(state, snapshot, animateNew));
        setConnection('ready');
      } catch {
        if (!controller.signal.aborted) disconnect('offline');
      } finally {
        if (!stopped && !controller.signal.aborted) refresh = setTimeout(poll, 12000);
      }
    }
    void poll();
    return () => { controller.abort(); clearTimeout(refresh); };
  }, [live]);

  const development = useCastleDevelopmentActivity(live);
  const flight = handoff.phase === 'in_flight' ? handoff.handoffRevision : null;
  useEffect(() => {
    if (flight === null) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const finish = () => setHandoff(state => finishCastleHandoff(state, flight));
    const onMotionChange = () => { if (motionPaused || motion.matches) finish(); };
    // The canvas can suspend frames. End the visual replay even if the renderer cannot deliver its callback.
    const deadline = window.setTimeout(finish, castleHandoffWaypoints.length * castleHandoffStepMs + 1000);
    motion.addEventListener('change', onMotionChange);
    onMotionChange();
    return () => {
      window.clearTimeout(deadline);
      motion.removeEventListener('change', onMotionChange);
    };
  }, [flight, motionPaused]);

  function reduceMotion() {
    return motionPaused || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function previewHandoff() {
    const reduced = reduceMotion();
    setHandoff(state => {
      if (state.phase === 'in_flight') return state;
      const [delivery, work] = castleHandoffPreview;
      const revision = state.revision + delivery.revision;
      const sent = applyCastleHandoffEvent(state, { ...delivery, revision });
      const started = applyCastleHandoffEvent(sent, {
        ...work, revision: state.revision + work.revision, handoffRevision: revision,
      });
      return reduced ? finishCastleHandoff(started, revision) : started;
    });
  }

  function replayHandoff() {
    if (!live) {
      previewHandoff();
      return;
    }
    if (reduceMotion()) return;
    setHandoff(state => state.phase === 'working' || state.phase === 'delivered'
      ? { ...state, phase: 'in_flight', workStarted: state.phase === 'working' } : state);
  }

  function update(next: CastleWalkState) {
    current.current = next;
    setWalk(next);
  }

  function walkTo(destination: string, interactOnArrival = false) {
    clearTimeout(timer.current);
    if (current.current.panel) return;
    const route = castlePath(current.current.tile, destination);
    if (!route) return;
    if (!route.length) {
      if (interactOnArrival) update(interactCastleWalk(current.current));
      return;
    }
    if (reduceMotion()) {
      const next = route.reduce(moveCastleWalk, current.current);
      update(interactOnArrival ? interactCastleWalk(next) : next);
      return;
    }
    let index = 0;
    const step = () => {
      const next = moveCastleWalk(current.current, route[index++]);
      update(interactOnArrival && index === route.length ? interactCastleWalk(next) : next);
      if (index < route.length) timer.current = setTimeout(step, 125);
    };
    step();
  }

  function move(direction: CastleDirection) {
    clearTimeout(timer.current);
    update(moveCastleWalk(current.current, direction));
  }

  function interact() {
    clearTimeout(timer.current);
    update(interactCastleWalk(current.current));
  }

  function jump(room: CastleDestinationId) {
    clearTimeout(timer.current);
    update(jumpCastleWalk(current.current, room));
  }

  function closeRooms() {
    setRoomsOpen(false);
    roomsButton.current?.focus();
  }

  function closeWorkspace() {
    setWorkspaceOpen(false);
    workspaceButton.current?.focus();
  }

  function closePanel() {
    update(dismissCastlePanel(current.current));
    requestAnimationFrame(() => map.current?.focus());
  }

  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey) return;
    const direction = arrows[event.key];
    if (direction) {
      event.preventDefault();
      move(direction);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      interact();
    }
  }

  const here = castleTile(walk.tile)!;
  const floor = here.level === 0 ? 'Ground floor' : here.level === 1 ? 'Teaching floor' :
    here.level === 2 ? 'Upper floor' : here.level === 3 ? 'Seventh floor' :
      here.level === 4 ? 'Tower level' : here.level === -1 ? 'Kitchen level' :
        here.level === -2 ? 'Dungeon level' : 'Between floors';
  const interaction = interactions[walk.tile];
  const office = live ? '/hogwarts?mode=live' : '/hogwarts';
  const destinations = roomsOpen ? searchCastleDestinations(roomQuery) : [];
  const handoffMessage = live ? {
    idle: connection === 'ready' ? 'No verified Research handoff is saved.' : '',
    in_flight: 'Recorded Research handoff · Scroll in transit.',
    delivered: 'Research handoff verified. No matching Development run is recorded as working.',
    working: 'Research handoff verified. The run ledger reports matching Development work in progress.',
  }[handoff.phase] : {
    idle: '',
    in_flight: 'Sample events · Hermione is sending a scroll to Harry.',
    delivered: 'Sample events · Harry received the scroll.',
    working: 'Sample events · Harry received the scroll and is working.',
  }[handoff.phase];

  return <main className="hw-walk" aria-labelledby="castle-walk-title" onKeyDown={event => {
    if (event.key !== 'Escape' || (!current.current.panel && !roomsOpen && !workspaceOpen)) return;
    event.preventDefault();
    if (current.current.panel) closePanel();
    else if (roomsOpen) closeRooms();
    else closeWorkspace();
  }}>
    <header className="hw-walk-heading">
      <h1 id="castle-walk-title">Hogwarts Castle</h1>
      <p className="hw-walk-location" role="status"><strong>{here.room}</strong><span>{floor}</span></p>
    </header>

    <div className="hw-walk-world">
      <p id="castle-walk-help" className="hw-walk-assistive">
        Select a tile to walk or a prop to interact. Use arrow keys to move and Enter to interact.
        {interaction && ` At this tile, press Enter to ${interaction.toLowerCase()}.`}
      </p>
      <div ref={map} className="hw-walk-focus" tabIndex={0} role="group" aria-label="Walkable castle map" aria-describedby="castle-walk-help" onKeyDown={keyboard}>
        <CastleWalkScene tile={walk.tile} onChoose={walkTo} flight={flight} working={live ? development !== null : handoff.phase === 'working'} live={live} motionPaused={motionPaused}
          onHandoffArrival={revision => setHandoff(state => finishCastleHandoff(state, revision))} />
      </div>
      <div className="hw hw-walk-workspace" onKeyDown={event => {
        if (event.key !== 'Escape' || !workspaceOpen) return;
        event.preventDefault();
        event.stopPropagation();
        closeWorkspace();
      }}>
        <button ref={workspaceButton} type="button" aria-expanded={workspaceOpen}
          aria-controls="castle-workspace-hud" onClick={() => setWorkspaceOpen(open => !open)}>Office menu</button>
        <OfficeNavigation office={office} panelId="castle-workspace-hud" hidden={!workspaceOpen} />
      </div>
      {panel && <section id="castle-interaction" className="hw-walk-memory" aria-labelledby="castle-interaction-title">
        <div className="hw-walk-memory-header">
          <h2 id="castle-interaction-title">{panel.title}</h2>
          <button ref={closeButton} type="button" onClick={closePanel}>Close</button>
        </div>
        {'description' in panel && <p>{panel.description}</p>}
        {panel.links.map(({ href, label }) => <a key={href} href={href}>{label} <span aria-hidden="true">↗</span></a>)}
      </section>}
    </div>

    <details className="hw-walk-options" onToggle={event => {
      if (!event.currentTarget.open) {
        setRosterOpen(false);
        setEmployeeIds(null);
        setRosterNotice('');
      }
    }}>
      <summary>Castle options</summary>
      <div className="hw-walk-option-buttons">
        <button ref={roomsButton} type="button" aria-expanded={roomsOpen} aria-controls="castle-room-hud" disabled={panelOpen}
          onClick={() => setRoomsOpen(open => !open)}>Find a room</button>
        <button type="button" aria-expanded={rosterOpen} aria-controls="castle-character-roster" onClick={() => {
          setEmployeeIds(null);
          setRosterNotice('');
          setRosterOpen(open => !open);
        }}>Characters</button>
        {(!live || handoff.phase !== 'idle') &&
          <button type="button" onClick={replayHandoff} disabled={panelOpen} aria-disabled={flight !== null}>
            {live ? 'Replay recorded handoff' : 'Preview sample handoff'}
          </button>}
        <button type="button" aria-pressed={motionPaused} onClick={() => {
          clearTimeout(timer.current);
          setMotionPaused(paused => !paused);
        }}>Pause motion</button>
      </div>
      <section id="castle-room-hud" className="hw-walk-room-hud" aria-label="Castle room search" hidden={!roomsOpen}>
        <label htmlFor="castle-room-query">Search walkable rooms</label>
        <input ref={roomSearch} id="castle-room-query" type="search" value={roomQuery} maxLength={80}
          onChange={event => setRoomQuery(event.target.value)} />
        <p role="status">{destinations.length === 0 ? 'No walkable rooms match.' :
          `${destinations.length} ${destinations.length === 1 ? 'destination' : 'destinations'}`}</p>
        <ul>{destinations.map(room => <li key={room.id}>
          <span>{room.title}</span>
          <div className="hw-walk-room-actions">
            <button type="button" aria-label={`Walk to ${room.title} from search`} disabled={panelOpen} onClick={() => {
              walkTo(room.tile);
              closeRooms();
            }}>Walk</button>
            <button type="button" aria-label={`Jump to ${room.title} from search`} disabled={panelOpen} onClick={() => {
              jump(room.id);
              closeRooms();
            }}>Jump</button>
          </div>
        </li>)}</ul>
      </section>
      <section id="castle-character-roster" className="hw-walk-room-hud" aria-label="Castle characters" hidden={!rosterOpen}>
        {rosterOpen && <>
          <p role="status">{live
            ? rosterNotice || (employeeIds ? `${employeeIds.length} configured employee links.` : 'Checking employee links…')
            : 'Preview roster. Employee links are available in live mode.'}</p>
          <ul>{castleVisualCharacterIds.map(id => <li key={id}>
            <span className="hw-walk-character-name">{id.replaceAll('-', ' ')}</span>
            {employeeIds && <span>{employeeIds.includes(id) ? 'Configured employee' : 'Visual only'}</span>}
          </li>)}</ul>
        </>}
      </section>
    </details>
    <div className="hw-walk-status">
      <p className="hw-walk-notice" role="status">{walk.notice}</p>
      <p className="hw-walk-handoff" role="status">{handoffMessage}
        {live && connection === 'connecting' && 'Checking castle handoff status…'}
        {live && connection === 'local' && 'Verified handoff status is available in the local Hub only.'}
        {live && connection === 'offline' && 'Verified handoff status is temporarily unavailable.'}
        {live && connection === 'owner' &&
          <a href="/hogwarts/connect?next=castle">Connect owner to see verified handoffs</a>}
      </p>
    </div>
  </main>;
}
