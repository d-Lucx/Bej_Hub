'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useReducedMotion } from 'motion/react';
import { assertProjectIdentities, type ProjectState } from '../../src/hogwarts/project-contracts.ts';
import type { OperatorSnapshot } from '../../src/hogwarts/operator-handler.ts';
import type { CastleCameraPose, HandoffCommand } from '../../src/scene/CastleViewport.tsx';
import type { PropInteractionEvent } from '../../src/scene/scene-types.ts';
import { officeAudio } from '../../src/scene/audio.ts';
import { projectOfficeTasks } from '../../src/lib/hogwarts/office-projections.ts';
import { castleRooms, type RoomId } from '../../src/lib/hogwarts/floor-map-layout.ts';
import type { OfficeDialogue } from '../../src/lib/hogwarts/office-types.ts';
import type { CharacterId } from '../../src/components/hogwarts/character-roster.ts';
import { BottomDock, type OfficeTab } from '../../src/components/hogwarts/BottomDock.tsx';
import { TopBar, type RendererChoice } from '../../src/components/hogwarts/TopBar.tsx';
import { FloorMapModal } from '../../src/components/hogwarts/FloorMapModal.tsx';
import { KeyboardShortcutsModal } from '../../src/components/hogwarts/KeyboardShortcutsModal.tsx';
import { CharacterDrawer } from '../../src/components/hogwarts/CharacterDrawer.tsx';
import { OfficeModal } from '../../src/components/hogwarts/OfficeModal.tsx';
import { OfficePanels } from '../../src/components/hogwarts/OfficePanels.tsx';
import { ProximityWarningBanner } from '../../src/components/hogwarts/ProximityWarningBanner.tsx';
import { projectProximity, sceneRoster, type OfficeMutation, type TodayRecords } from '../../src/components/hogwarts/castle-office-data.ts';

const ThreeCastle = dynamic(() => import('../../src/scene/CastleViewport').then(module => module.CastleViewport), {
  ssr: false, loading: () => <div className="h4-viewport" role="status">Loading the castle renderer…</div>,
});
const PhaserHall = dynamic(() => import('./room'), { ssr: false });
type Overlay = 'map' | 'shortcuts' | 'agent' | 'chamber';

async function readRecord<T>(path: string, signal: AbortSignal): Promise<T | null> {
  try {
    const response = await fetch(`/api/hogwarts/${path}`, { credentials: 'same-origin', cache: 'no-store', signal });
    return response.ok ? await response.json() as T : null;
  } catch { return null; }
}

export default function CastleOffice({ initialRoom = 'overview' }: { initialRoom?: RoomId | 'overview' }) {
  const [renderer, setRenderer] = useState<RendererChoice>('three');
  const [tab, setTab] = useState<OfficeTab>('castle');
  const [collapsed, setCollapsed] = useState(false);
  const [room, setRoom] = useState(initialRoom);
  const [selected, setSelected] = useState<CharacterId>('dumbledore');
  const [overlay, setOverlay] = useState<Overlay>();
  const [paused, setPaused] = useState(false);
  const [audioOptIn, setAudio] = useState(false);
  const [heatmap, setHeatmap] = useState(false);
  const [dynamicWalls, setDynamicWalls] = useState(true);
  const [chamberOptIn, setChamber] = useState(false);
  const [state, setState] = useState<ProjectState | null>(null);
  const [operator, setOperator] = useState<OperatorSnapshot | null>(null);
  const [today, setToday] = useState<TodayRecords | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [sceneDialogue, setSceneDialogue] = useState<OfficeDialogue[]>([]);
  const [handoffCommand, setHandoff] = useState<HandoffCommand | null>(null);
  const reading = useRef<AbortController | null>(null);
  const saving = useRef(false);
  const cameraPose = useRef<CastleCameraPose | undefined>(undefined);
  const prefersReducedMotion = useReducedMotion();
  const reducedMotion = paused || !!prefersReducedMotion;
  const audible = audioOptIn && !reducedMotion && renderer === 'three';
  const chamberOpen = !!state && chamberOptIn;
  const activeRoom = room === 'chamber_of_secrets' && !chamberOpen ? 'overview' : room;

  const refresh = useCallback(async () => {
    reading.current?.abort();
    const controller = new AbortController();
    reading.current = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]);
    const [projects, ops, plan] = await Promise.all([
      readRecord<{ state: ProjectState }>('projects', signal), readRecord<OperatorSnapshot>('operator', signal), readRecord<TodayRecords>('today', signal),
    ]);
    if (!controller.signal.aborted) {
      let current: ProjectState | null = null;
      if (projects) {
        try { assertProjectIdentities(projects.state); current = projects.state; }
        catch { /* Discard malformed or ambiguous project identities. */ }
      }
      setState(current);
      setOperator(current ? ops : null);
      setToday(current ? plan : null);
      if (!current) setChamber(false);
    }
  }, []);
  useEffect(() => { void refresh(); return () => reading.current?.abort(); }, [refresh]);
  useEffect(() => {
    const destinations: Partial<Record<string, OfficeTab>> = { '#hall': 'castle', '#plan': 'today', '#projects': 'tasks', '#team': 'agents', '#connections': 'connections' };
    const selectHash = () => {
      const next = destinations[window.location.hash];
      if (next) { setTab(next); setCollapsed(false); }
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
    if (document.getElementById('h4-office-hud')?.contains(document.activeElement)
      || document.querySelector('.h4-tabs')?.contains(document.activeElement)) document.querySelector<HTMLButtonElement>('.h4-dock > button')?.focus();
    setCollapsed(value => !value);
  }, []);
  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('.h4-dialog[open]')) return;
      if (event.target instanceof HTMLElement && event.target.closest('input,textarea,select,[contenteditable]')) return;
      if (event.key.toLowerCase() === 'h') { event.preventDefault(); toggleDock(); }
      if (event.key === '?') { event.preventDefault(); setOverlay('shortcuts'); }
    };
    window.addEventListener('keydown', keyboard);
    return () => window.removeEventListener('keydown', keyboard);
  }, [toggleDock]);

  useEffect(() => {
    officeAudio.enabled = audible;
    return () => { officeAudio.enabled = false; };
  }, [audible]);
  useEffect(() => () => officeAudio.dispose(), []);

  const activeRun = operator?.runHistory.find(run => run.state === 'running');
  const tasks = useMemo(() => state ? projectOfficeTasks(state, activeRun) : [], [state, activeRun]);
  const agents = useMemo(() => sceneRoster(operator, tasks), [operator, tasks]);
  const conflicts = useMemo(() => projectProximity(today), [today]);
  const conflictRooms = useMemo(() => new Set(conflicts.map(conflict => conflict.room)), [conflicts]);
  const close = () => setOverlay(undefined);
  const selectRoom = (value: RoomId | 'overview') => {
    if (value === 'chamber_of_secrets' && !chamberOpen) return;
    setRoom(value);
    if (renderer === 'phaser' && value !== 'great_hall') setRenderer('three');
  };
  const inspect = (id: CharacterId) => { setSelected(id); setOverlay('agent'); };
  const prop = (event: PropInteractionEvent) => {
    const entry = { id: crypto.randomUUID(), agentId: event.speakerId, at: new Date().toISOString(), text: event.dialogue };
    setSceneDialogue(previous => [entry, ...previous.slice(0, 39)]);
    setNotice(event.dialogue);
  };
  async function unlockChamber() {
    if (busy) return;
    setBusy(true);
    const owner = await readRecord<{ state: ProjectState }>('projects', AbortSignal.timeout(8000));
    setBusy(false);
    if (!owner?.state) { setNotice('Reconnect the local owner before unlocking the Chamber preview.'); await refresh(); return; }
    setChamber(true);
    setRoom('chamber_of_secrets');
    setRenderer('three');
    close();
  }
  const mini = selected === 'hermione' || selected === 'mcgonagall' ? selected : 'dumbledore';

  return <main className="h4-office">
    <TopBar renderer={renderer} onRenderer={setRenderer} motion={!reducedMotion} toggleMotion={() => setPaused(value => !value)}
      audible={audible} toggleAudio={() => {
        const next = !audioOptIn && !reducedMotion && renderer === 'three'; officeAudio.enabled = next;
        if (next) officeAudio.playChime(); setAudio(next);
      }} onMap={() => setOverlay('map')} onShortcuts={() => setOverlay('shortcuts')} owner={!!state} />
    <div className="h4-stage-title"><span>{renderer === 'phaser' ? 'Great Hall' : castleRooms.find(item => item.id === activeRoom)?.title ?? 'Castle overview'}</span>
      <span>Visual movement is simulated</span></div>
    {renderer === 'three' ? <ThreeCastle agents={agents} tasks={tasks} activeRoom={activeRoom} selectedCharacterId={selected}
      drawerOpen={overlay === 'agent'} heatmapEnabled={heatmap} reducedMotion={reducedMotion} audible={audible} conflictRooms={conflictRooms}
      initialPose={cameraPose.current} onCameraDispose={pose => { cameraPose.current = pose; }}
      simSpeed={1} candlesBright chamberSandboxEnabled={chamberOpen} dynamicWallsEnabled={dynamicWalls}
      dialogues={sceneDialogue.map(entry => ({ characterId: entry.agentId as CharacterId, text: entry.text }))}
      handoffCommand={handoffCommand} interactionCommand={null} laptopOffline={false} globalAgentAvailability={state?.agentsAvailable !== false}
      onSelectCharacter={inspect} onSelectRoom={selectRoom} onToggleHeatmap={() => setHeatmap(false)} onPropInteract={prop} />
      : <div className="h4-phaser" aria-label="Phaser Great Hall"><PhaserHall selected={mini} onSelect={inspect} motion={!reducedMotion} /></div>}
    {renderer === 'three' && <div className="h4-toolbar h4-scene-controls">
      <button type="button" aria-pressed={heatmap} onClick={() => setHeatmap(value => !value)}>Task heatmap</button>
      <button type="button" aria-pressed={dynamicWalls} onClick={() => setDynamicWalls(value => !value)}>Wall cutaway</button>
    </div>}
    <ProximityWarningBanner conflicts={conflicts} select={selectRoom} />
    <BottomDock current={tab} collapsed={collapsed} select={setTab} toggle={toggleDock} />
    {notice && <p className="h4-status" role="status">{notice}</p>}
    <OfficePanels tab={tab} collapsed={collapsed} state={state} operator={operator} today={today} tasks={tasks} room={activeRoom}
      chamberOpen={chamberOpen} dialogues={sceneDialogue} busy={busy} save={save} selectRoom={selectRoom} selectCharacter={inspect} refresh={() => void refresh()}
      onChamber={() => { if (chamberOpen) { setChamber(false); if (room === 'chamber_of_secrets') setRoom('overview'); } else if (state) setOverlay('chamber'); }} />
    <footer className="h4-footer"><a href="/hogwarts?castle=legacy&mode=live">Legacy office</a><a href="/hogwarts/rooms">Castle Rooms</a><a href="/hogwarts/operator">Operator</a></footer>
    {overlay === 'map' && <FloorMapModal activeRoom={activeRoom} chamberOpen={chamberOpen} select={value => { selectRoom(value); close(); }} onClose={close} />}
    {overlay === 'shortcuts' && <KeyboardShortcutsModal onClose={close} />}
    {overlay === 'agent' && <CharacterDrawer key={selected} character={selected} tasks={tasks} operator={operator} revision={state?.revision}
      available={state?.agentsAvailable !== false} reducedMotion={reducedMotion} busy={busy} save={save} onClose={close}
      handoff={(fromId, toId, label) => setHandoff({ id: Date.now(), fromId, toId, label })} />}
    {overlay === 'chamber' && state && <OfficeModal title="Chamber of Secrets" onClose={close}>
      <p>Unlock the Chamber scenery for this session. This control changes the visual preview only.</p>
      <button type="button" disabled={busy} onClick={() => void unlockChamber()}>Unlock Chamber preview</button>
    </OfficeModal>}
  </main>;
}
