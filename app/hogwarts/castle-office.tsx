'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Flame, Layers, Pause, Wind } from 'lucide-react';
import { CreateWork, DirectMessage, ProjectSelector } from './direct-work.tsx';
import dynamic from 'next/dynamic';
import { assertProjectIdentities, type ProjectState } from '../../src/hogwarts/project-contracts.ts';
import { readOfficeRecord, refreshedRecord, type OfficeRead } from './office-record';
import type { OperatorSnapshot } from '../../src/hogwarts/operator-handler.ts';
import type { CastleCameraPose, HandoffCommand } from '../../src/scene/CastleViewport.tsx';
import type { PropInteractionEvent } from '../../src/scene/scene-types.ts';
import { officeAudio } from '../../src/scene/audio.ts';
import { projectOfficeTasks } from '../../src/lib/hogwarts/office-projections.ts';
import type { RoomId } from '../../src/lib/hogwarts/floor-map-layout.ts';
import type { OfficeDialogue } from '../../src/lib/hogwarts/office-types.ts';
import { officeBriefing, sceneOccupancy, type Locations } from '../../src/components/hogwarts/office-briefing.ts';
import { findCastlePortrait, type CharacterId } from '../../src/components/hogwarts/character-roster.ts';
import { officeTabs, type OfficeTab } from '../../src/components/hogwarts/BottomDock.tsx';
import { CastleSettings, TopBar } from '../../src/components/hogwarts/TopBar.tsx';
import { CastleControlDock, RoomPicker } from '../../src/components/hogwarts/CastleControlDock.tsx';
import { FloorMapModal } from '../../src/components/hogwarts/FloorMapModal.tsx';
import { KeyboardShortcutsModal } from '../../src/components/hogwarts/KeyboardShortcutsModal.tsx';
import { CharacterDrawer } from '../../src/components/hogwarts/CharacterDrawer.tsx';
import { OfficeModal } from '../../src/components/hogwarts/OfficeModal.tsx';
import { OfficePanels } from '../../src/components/hogwarts/OfficePanels.tsx';
import { ProximityWarningBanner } from '../../src/components/hogwarts/ProximityWarningBanner.tsx';
import { OfficeFront } from './office-front.tsx';
import { AgentStatusBanner, TaskTracker, useOfficeActivity } from './office-activity.tsx';
import { castleDevelopmentCharacter, projectProximity, sceneRoster, type OfficeMutation, type TodayRecords } from '../../src/components/hogwarts/castle-office-data.ts';

const ThreeCastle = dynamic(() => import('../../src/scene/CastleViewport').then(module => module.CastleViewport), {
  ssr: false, loading: () => <div className="h4-viewport">
    <div className="h4-canvas" role="status">Loading the castle renderer…</div>
    <div className="h4-scene-labels" aria-hidden="true" />
  </div>,
});
const WorkspaceDesk = dynamic(() => import('./workspace-desk'), { ssr: false });
type Overlay = 'planning' | 'projects' | 'map' | 'shortcuts' | 'settings' | 'chamber' | 'task-tracker';

const motionQuery = '(prefers-reduced-motion: reduce)';
const readMotionPreference = () => window.matchMedia(motionQuery).matches;
const serverMotionPreference = () => false;
function subscribeMotionPreference(onChange: () => void) {
  const media = window.matchMedia(motionQuery);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

export default function CastleOffice({ workspace, canReadRecords, initialRoom = 'overview' }: { workspace?: {title:string; content:React.ReactNode}; canReadRecords: boolean; initialRoom?: RoomId | 'overview' }) {
  const [tab, setTab] = useState<OfficeTab>('castle');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [room, setRoom] = useState(initialRoom);
  const [selected, setSelected] = useState<CharacterId>('dumbledore');
  const [projectName, setProjectName] = useState('');
  const [createKind,setCreateKind] = useState<'project'|'task'>();
  const [reviewTask,setReviewTask] = useState<string>();
  const [overlay, setOverlay] = useState<Overlay>();
  const [focusRequest, requestFocus] = useState(0);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [simSpeed, setSimSpeed] = useState(1);
  const [candles, setCandles] = useState(true);
  const [simOffline, setSimOffline] = useState(false);
  const [simAvailable, setSimAvailable] = useState(true);
  const [paused, setPaused] = useState(false);
  const [audioOptIn, setAudio] = useState(false);
  const [heatmap, setHeatmap] = useState(false);
  const [dynamicWalls, setDynamicWalls] = useState(true);
  const [chamberOptIn, setChamber] = useState(false);
  const [state, setState] = useState<ProjectState | null>(null);
  const [operatorStatus, setOperatorStatus] = useState<OfficeRead<OperatorSnapshot>['status'] | 'loading'>('loading');
  const [operator, setOperator] = useState<OperatorSnapshot | null>(null);
  const [today, setToday] = useState<TodayRecords | null>(null);
  const [admissions, setAdmissions] = useState<number|null>(null);
  const [occupancy, setOccupancy] = useState<ReturnType<typeof sceneOccupancy>>([]);
  const lastSample = useRef('');
  const sampleRooms = useCallback((locations:Locations) => {
    const now = new Date();
    const values = sceneOccupancy(locations,now);
    const minute = Math.floor(now.getTime()/60000);
    const signature = minute + ':' + values.map(item=>item.value).join(',');
    if (lastSample.current === signature) return;
    lastSample.current = signature;
    setOccupancy(previous => [...previous.filter(sample => {
      const age = minute - Math.floor(Date.parse(sample.at)/60000);
      return age > 0 && age < 1440;
    }), ...values]);
  }, []);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [sceneDialogue, setSceneDialogue] = useState<OfficeDialogue[]>([]);
  const [handoffCommand, setHandoff] = useState<HandoffCommand | null>(null);
  const reading = useRef<AbortController | null>(null);
  const saving = useRef(false);
  const inspectorTrigger = useRef<HTMLElement | null>(null);
  const handoffTimer = useRef<number | undefined>(undefined);
  const cameraPose = useRef<CastleCameraPose | undefined>(undefined);
  const prefersReducedMotion = useSyncExternalStore(subscribeMotionPreference, readMotionPreference, serverMotionPreference);
  const reducedMotion = paused || prefersReducedMotion;
  const audible = audioOptIn && !reducedMotion;
  const chamberOpen = !!state && chamberOptIn;
  const activeRoom = room === 'chamber_of_secrets' && !chamberOpen ? 'overview' : room;
  const selectTab = useCallback((next: OfficeTab) => { setTab(next); }, []);

  const refresh = useCallback(async () => {
    if (!canReadRecords) return;
    reading.current?.abort();
    const controller = new AbortController();
    reading.current = controller;
    // Operator checks Windows storage ACLs. Do not hold up project saves or the plan.
    const opsSignal = AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]);
    void readOfficeRecord<OperatorSnapshot>('operator', opsSignal).then(result => {
      if (controller.signal.aborted) return;
      setOperatorStatus(result.status);
      setOperator(previous => refreshedRecord(previous, result));
    });
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]);
    const [projects, plan, admission] = await Promise.all([
      readOfficeRecord<{ state: ProjectState }>('projects', signal), readOfficeRecord<TodayRecords>('today', signal),
      fetch('/api/discord/command', {signal,cache:'no-store'}).then(async response=>{
        if (!response.ok) return null;
        const { cards } = await response.json();
        return cards.filter((card:{status:string})=>card.status==='pending').length as number;
      }).catch(()=>null),
    ]);
    if (!controller.signal.aborted) {
      if (projects.status === 'ready') {
        try { assertProjectIdentities(projects.value.state); setState(projects.value.state); }
        catch { setState(null); setChamber(false); }
      } else if (projects.status === 'expired' || projects.status === 'denied') {
        setState(null);
        setChamber(false);
      }
      setAdmissions(admission);
      setToday(previous => refreshedRecord(previous, plan));
    }
  }, [canReadRecords]);
  useEffect(() => {
    if (!canReadRecords) return;
    void refresh();
    const sync = () => { if (!document.hidden && !saving.current) void refresh(); };
    const timer = window.setInterval(sync,30000);
    document.addEventListener('visibilitychange',sync);
    return () => { reading.current?.abort(); clearInterval(timer); document.removeEventListener('visibilitychange',sync); };
  }, [canReadRecords,refresh]);
  useEffect(() => {
    const destinations: Partial<Record<string, OfficeTab>> = { '#hall': 'castle', '#plan': 'today', '#projects': 'tasks', '#team': 'agents', '#connections': 'connections' };
    const selectHash = () => {
      const next = destinations[window.location.hash];
      if (next) { setTab(next); }
    };
    selectHash();
    window.addEventListener('hashchange', selectHash);
    return () => window.removeEventListener('hashchange', selectHash);
  }, []);

  const save = useCallback<OfficeMutation>(async (path, body, method = 'POST') => {
    if (saving.current) return false;
    saving.current = true;
    setBusy(true);
    setNotice('');
    try {
      const response = await fetch(`/api/hogwarts/${path}`, {
        method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify(body), signal: AbortSignal.timeout(10000),
      });
      const result = await response.json();
      await refresh();
      setNotice(response.ok ? (response.status === 202 ? 'Request recorded. Waiting for the local controller.' : 'Saved to the local office.')
        : typeof result?.error === 'string' ? result.error : 'The request was refused. Review the latest records.');
      return response.ok;
    } catch {
      await refresh();
      setNotice('The request result could not be confirmed. Check the latest records before retrying.');
      return false;
    } finally { saving.current = false; setBusy(false); }
  }, [refresh]);

  const toggleDock = useCallback(() => {
    if (document.activeElement?.closest('#h4-dock-content')) {
      document.querySelector<HTMLButtonElement>('.h4-dock-toggle')?.focus();
    }
    setDockCollapsed(value => !value);
  }, []);
  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('.h4-dialog[open]')) return;
      if (event.target instanceof HTMLElement && event.target.closest('input,textarea,select,[contenteditable]')) return;
      if (event.key.toLowerCase() === 'h') { event.preventDefault(); toggleDock(); }
      if (event.key === '?') { event.preventDefault(); setOverlay('shortcuts'); }
      if (event.key === '0') setRoom('overview');
      const index = /^[1-8]$/.test(event.key) ? Number(event.key) - 1 : -1;
      if (index >= 0) selectTab(officeTabs[index].id);
    };
    window.addEventListener('keydown', keyboard);
    return () => window.removeEventListener('keydown', keyboard);
  }, [selectTab, toggleDock]);
  useEffect(() => () => window.clearTimeout(handoffTimer.current), []);

  useEffect(() => {
    officeAudio.enabled = audible;
    return () => { officeAudio.enabled = false; };
  }, [audible]);
  useEffect(() => () => officeAudio.dispose(), []);

  const { snapshot: activity, unavailable: activityUnavailable } = useOfficeActivity(canReadRecords, state?.revision);
  const development = activity?.activity ?? null;
  const developmentCharacter = castleDevelopmentCharacter(development);
  const activeRun = development ?? operator?.runHistory.find(run => run.state === 'running' && run.role !== 'development');
  const tasks = useMemo(() => state ? projectOfficeTasks(state, activeRun) : [], [state, activeRun]);
  const agents = useMemo(() => sceneRoster(operator, tasks, development), [operator, tasks, development]);
  const conflicts = useMemo(() => projectProximity(today), [today]);
  const conflictRooms = useMemo(() => new Set(conflicts.map(conflict => conflict.room)), [conflicts]);
  const close = () => {setReviewTask(undefined);setOverlay(undefined);};
  const selectRoom = (value: RoomId | 'overview') => {
    if (value === 'chamber_of_secrets' && !chamberOpen) return;
    setRoom(value);
  };
  const inspect = (id: CharacterId) => {
    inspectorTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    selectTab('castle');
    setSelected(id);
    setInspectorOpen(true);

    requestAnimationFrame(() => {
      const button = document.querySelector<HTMLButtonElement>('.h4-close-inspector');
      document.getElementById('h4-inspector')?.scrollTo(0, 0);
      button?.focus({ preventScroll: true });
      if (window.matchMedia('(max-width: 66.99rem)').matches) button?.scrollIntoView({block:'center'});
    });
  };
  const closeInspector = () => {
    setInspectorOpen(false);
    const trigger = inspectorTrigger.current?.isConnected ? inspectorTrigger.current : document.getElementById('h4-tab-agents');
    trigger?.focus({ preventScroll: true });
  };
  const simulateHandoff = () => {
    window.clearTimeout(handoffTimer.current);
    const label = 'Simulated Research → Development → QA handoff';
    setHandoff({ id: Date.now(), fromId: 'hermione', toId: 'harry', label });
    handoffTimer.current = window.setTimeout(() => setHandoff({ id: Date.now(), fromId: 'harry', toId: 'cedric', label }), reducedMotion ? 0 : 3500);
  };
  const prop = (event: PropInteractionEvent) => {
    const entry = { id: crypto.randomUUID(), agentId: event.speakerId, at: new Date().toISOString(), text: event.dialogue };
    setSceneDialogue(previous => [entry, ...previous.slice(0, 39)]);
    setNotice(event.dialogue);
  };
  async function unlockChamber() {
    if (busy) return;
    setBusy(true);
    const owner = await readOfficeRecord<{ state: ProjectState }>('projects', AbortSignal.timeout(8000));
    setBusy(false);
    if (owner.status !== 'ready' || !owner.value?.state) { setNotice('Reconnect the local owner before unlocking the Chamber preview.'); await refresh(); return; }
    setChamber(true);
    setRoom('chamber_of_secrets');
    close();
  }
  const briefing = officeBriefing(today,activity,operator,admissions);
  const reviewCount = briefing?.count ?? (state ? tasks.filter(task => task.status === 'IN_REVIEW').length : undefined);

  const project = state?.projects.find(p=>p.name===projectName) ?? state?.projects[0];
  const selector = <ProjectSelector state={state} project={project} select={setProjectName}/>;
  const create = (kind:'project'|'task') => {setNotice('');setCreateKind(kind)};
  const actions = <div className="direct-actions">
    {selector}
    <div className="h4-toolbar">
      <button onClick={()=>create('project')}>+ New Project</button>
      <button disabled={!project} onClick={()=>create('task')}>+ New Task</button>
    </div>
    {project?.goal && <details><summary>Project goal</summary><p>{project.goal}</p></details>}
  </div>;
  const sceneControls = <>
      <div className="h4-speed" role="group" aria-label="Simulation speed">
        <button type="button" aria-pressed={reducedMotion} onClick={() => setPaused(value => !value)} disabled={prefersReducedMotion} aria-label="Pause"><Pause size={15}/><span>Pause</span></button>
        {[1, 2].map(speed => <button type="button" key={speed} aria-pressed={!reducedMotion && simSpeed === speed}
          disabled={prefersReducedMotion} onClick={() => { setSimSpeed(speed); setPaused(false); }}>{speed}×</button>)}
      </div>
      <button type="button" aria-pressed={candles} onClick={() => setCandles(value => !value)} aria-label="Candles"><Flame size={15}/><span>Candles</span></button>
      <button type="button" aria-label="Cutaway" aria-pressed={dynamicWalls} onClick={() => setDynamicWalls(value => !value)}><Layers size={15}/><span>Cutaway</span></button>
      <button type="button" aria-pressed={reducedMotion} onClick={() => setPaused(value => !value)} disabled={prefersReducedMotion} aria-label="Reduced Motion"><Wind size={15}/><span>Reduced Motion</span></button>
  </>;
  const controls = <>
      <button type="button" onClick={() => void refresh()} disabled={!canReadRecords || busy}>Sync Secretary Plan</button>
      <button type="button" onClick={simulateHandoff} title="Animate a handoff without dispatching a run">Run Research → Dev → QA Handoff</button>
      <button type="button" aria-pressed={simOffline} onClick={() => setSimOffline(value => !value)}>Simulate Laptop Offline</button>
      <button type="button" aria-pressed={simAvailable} onClick={() => setSimAvailable(value => !value)}>Global Agent Availability</button>
      {sceneControls}
      <button type="button" aria-pressed={audible} onClick={() => {
        const next = !audioOptIn && !reducedMotion;
        officeAudio.enabled = next;
        if (next) officeAudio.playChime();
        setAudio(next);
      }}>Audio {audible ? 'on' : 'off'}</button>
      <button type="button" onClick={() => { document.getElementById('operator-menu')?.hidePopover(); setOverlay('settings'); }}>Settings</button>
  </>;

  return <main className="h4-office">
    {workspace && <OfficeModal title={workspace.title} onClose={() => window.location.assign('/hogwarts')}>
      {workspace.content}
    </OfficeModal>}
    <TopBar current={tab} select={selectTab} reviewCount={reviewCount} developmentWorking={development !== null}>
      <button type="button" onClick={()=>create('project')}>+ New Project</button>
    </TopBar>
    <section popover="auto" id="rooms-menu" className="h4-pop" aria-label="Rooms">
      <header><h2>Rooms</h2><button type="button" popoverTarget="rooms-menu" popoverTargetAction="hide" aria-label="Close rooms">×</button></header>
      <RoomPicker room={activeRoom} chamberOpen={chamberOpen} selectRoom={id => {
        selectRoom(id);
        document.getElementById('rooms-menu')?.hidePopover();
      }} />
      <a href="/hogwarts?panel=rooms">Castle Rooms</a>
    </section>
    <section popover="auto" id="operator-menu" className="h4-pop" aria-label="Operator">
      <header><h2>Operator</h2><button type="button" popoverTarget="operator-menu" popoverTargetAction="hide" aria-label="Close operator">×</button></header>
      <div className="h4-toolbar">{controls}</div>
      <footer className="h4-operator-links"><a href="/hogwarts?panel=research">Research launch</a>
      <a href="/hogwarts?panel=operator">Open Operator console</a></footer>
    </section>
    <AgentStatusBanner snapshot={activity} unavailable={activityUnavailable} enabled={canReadRecords}
      onInspect={id => { const portrait = findCastlePortrait(id); if (portrait) inspect(portrait.id); }}
      onTasks={() => setOverlay('task-tracker')}>
      <OfficeFront selector={selector} projectId={project?.id} reviewTask={id=>{setReviewTask(id);setOverlay('projects')}} reviewCount={reviewCount} activity={activity} operator={operator} projects={state} today={today} save={save} busy={busy} refresh={refresh}/>
    </AgentStatusBanner>
    <div className="h4-stage" data-renderer="three">
    {canReadRecords && operatorStatus !== 'ready' && operatorStatus !== 'loading' &&
      <div className="h4-refresh-alert" role="status">
        {operatorStatus === 'expired' ? <a href="/hogwarts/connect">Reconnect owner session</a>
          : operatorStatus === 'denied' ? 'Operator access denied.'
          : (operatorStatus === 'timeout' ? 'Operator timed out.' : 'Operator unavailable.') +
            (operator ? ' Showing last known status.' : '')}
        <button type="button" disabled={busy} onClick={() => void refresh()}>Retry</button>
      </div>}
    <ThreeCastle focusRequest={focusRequest} onAgentLocationsChange={sampleRooms} briefing={activeRoom==='great_hall' && tab==='castle' ? briefing : null}
      agents={agents} tasks={tasks} activeRoom={activeRoom} selectedCharacterId={selected}
      heatmapEnabled={heatmap} reducedMotion={reducedMotion} audible={audible} conflictRooms={conflictRooms}
      initialPose={cameraPose.current} onCameraDispose={pose => { cameraPose.current = pose; }}
      simSpeed={simSpeed} candlesBright={candles} chamberSandboxEnabled={chamberOpen} dynamicWallsEnabled={dynamicWalls}
      dialogues={sceneDialogue.map(entry => ({ characterId: entry.agentId as CharacterId, text: entry.text }))}
      handoffCommand={handoffCommand} interactionCommand={null} laptopOffline={simOffline} globalAgentAvailability={simAvailable && state?.agentsAvailable !== false}
      onSelectCharacter={inspect} onSelectRoom={selectRoom} onToggleHeatmap={() => setHeatmap(false)} onPropInteract={prop} />
    <OfficePanels actions={actions} projectId={project?.id} occupancy={occupancy} tab={tab} openDesk={setOverlay} state={state} operator={operator} today={today} tasks={tasks} room={activeRoom}
      chamberOpen={chamberOpen} dialogues={sceneDialogue} busy={busy} save={save} selectCharacter={inspect} refresh={() => void refresh()}
      roomControls={<div className="h4-toolbar" aria-label="Room view controls" role="group">
        <button type="button" onClick={() => setOverlay('map')}>Floor Map</button>
          <button type="button" aria-pressed={heatmap} onClick={() => setHeatmap(value => !value)}>Heatmap</button>
          <button type="button" aria-pressed={dynamicWalls} onClick={() => setDynamicWalls(value => !value)}>Cutaway</button>
        <button type="button" onClick={() => selectTab('today')}>Open Today Plan</button>
      </div>}
      onChamber={() => { if (chamberOpen) { setChamber(false); if (room === 'chamber_of_secrets') setRoom('overview'); } else if (state) setOverlay('chamber'); }} />
    <aside className="h4-float h4-inspector" id="h4-inspector" aria-labelledby="h4-inspector-heading" hidden={!inspectorOpen}
      onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); closeInspector(); } }}>
      <CharacterDrawer operatorStatus={canReadRecords ? operatorStatus : 'expired'} composer={state && <DirectMessage key={selected+project?.id} character={selected} project={project}
        selector={selector} revision={state.revision} save={save} busy={busy} activity={activity} create={()=>create('project')}/>} activity={activity} key={selected} character={selected} tasks={tasks} operator={operator} revision={state?.revision}
        development={development} developmentWorking={selected === developmentCharacter}
        available={simAvailable && !simOffline && state?.agentsAvailable !== false} reducedMotion={reducedMotion} busy={busy} save={save} onClose={closeInspector}
        locate={() => {
          selectTab('castle');
          selectRoom(agents.find(agent => agent.id === selected)?.workRoom ?? 'great_hall');
          requestFocus(n=>n+1);
          document.querySelector('.h4-viewport')?.scrollIntoView({block:'nearest'});
        }}
        openTasks={() => selectTab('tasks')}
        handoff={(fromId, toId, label) => {
          window.clearTimeout(handoffTimer.current);
          setHandoff({ id: Date.now(), fromId, toId, label });
        }} />
    </aside>
    <CastleControlDock collapsed={dockCollapsed} toggle={toggleDock}>
      {sceneControls}
      <button type="button" aria-label="Shortcuts" onClick={() => setOverlay('shortcuts')}>?<span> Shortcuts</span></button>
    </CastleControlDock>
    </div>
    <ProximityWarningBanner conflicts={conflicts} select={selectRoom} />
    {createKind && (state ? <CreateWork kind={createKind} project={project} select={setProjectName} revision={state.revision}
      operator={operator} save={save} busy={busy} close={()=>setCreateKind(undefined)} notice={notice}/>
      : <OfficeModal title="New Project" onClose={()=>setCreateKind(undefined)}><a href="/hogwarts/connect">Connect your owner session to create a project</a></OfficeModal>)}
    {notice && <p className="h4-status" role="status">{notice} <button type="button" aria-label="Dismiss notice" onClick={() => setNotice('')}>×</button></p>}
    {(overlay === 'planning' || overlay === 'projects') && <OfficeModal title={overlay === 'planning' ? 'Planning desk' : 'Project workspaces'} onClose={close}>
      {canReadRecords ? <WorkspaceDesk initialProject={project?.id} initialTask={reviewTask} projects={overlay === 'projects'} /> : <a href="/hogwarts/connect">Connect your owner session</a>}
    </OfficeModal>}
    {overlay === 'task-tracker' && <TaskTracker snapshot={activity} onClose={close} />}
    {overlay === 'map' && <FloorMapModal activeRoom={activeRoom} chamberOpen={chamberOpen} select={value => { selectRoom(value); close(); }} onClose={close} />}
    {overlay === 'shortcuts' && <KeyboardShortcutsModal onClose={close} />}
    {overlay === 'settings' && <OfficeModal title="Castle settings" onClose={close}>
      <CastleSettings motion={!reducedMotion} toggleMotion={() => setPaused(value => !value)}
        audible={audible} toggleAudio={() => setAudio(value => !value)} onShortcuts={() => setOverlay('shortcuts')} />
    </OfficeModal>}
    {overlay === 'chamber' && state && <OfficeModal title="Chamber of Secrets" onClose={close}>
      <p>Unlock the Chamber scenery for this session. This control changes the visual preview only.</p>
      <button type="button" disabled={busy} onClick={() => void unlockChamber()}>Unlock Chamber preview</button>
    </OfficeModal>}
  </main>;
}
