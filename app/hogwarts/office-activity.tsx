'use client';

import React, { useEffect, useState } from 'react';
import { OfficeModal } from '../../src/components/hogwarts/OfficeModal.tsx';
import type { OfficeActivitySnapshot, OfficeRunLog } from '../../src/hogwarts/office-activity.ts';

type Task = OfficeActivitySnapshot['tasks'][number];
const api = '/api/hogwarts/task-evidence';

export function useOfficeActivity(enabled: boolean, projectRevision?: number) {
  const [snapshot, setSnapshot] = useState<OfficeActivitySnapshot | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function poll() {
      const started = performance.now();
      let reconnect = false;
      try {
        const response = await fetch(api + '?view=office', { cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]) });
        reconnect = response.status === 401 || response.status === 403;
        if (!response.ok) throw new Error('Activity unavailable');
        const next: OfficeActivitySnapshot = await response.json();
        if (!controller.signal.aborted) {
          setSnapshot(previous => {
            const prior = previous?.activity;
            const current = next.activity;
            if (prior && current && prior.agentId === current.agentId &&
                prior.projectId === current.projectId && prior.taskId === current.taskId) {
              return { ...next, activity: prior };
            }
            return next;
          });
          setUnavailable(false);
        }
      } catch {
        if (!controller.signal.aborted) { setSnapshot(null); setUnavailable(true); }
      } finally {
        if (!controller.signal.aborted && !reconnect) {
          timer = setTimeout(poll, Math.max(500, 2500 - (performance.now() - started)));
        }
      }
    }
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [enabled, projectRevision]);
  return { snapshot: enabled ? snapshot : null, unavailable };
}

function Elapsed({ startedAt, elapsedMs, live }: { startedAt: string | null; elapsedMs?: number | null; live: boolean }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!live || !startedAt) return;
    const update = () => setNow(Date.now());
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [live, startedAt]);
  const millis = live && now !== null && startedAt ? Math.max(0, now - Date.parse(startedAt)) : elapsedMs;
  if (millis == null || !Number.isFinite(millis)) return null;
  const s = Math.floor(millis / 1000);
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  return <time className="h4-elapsed" dateTime={'PT' + s + 'S'} aria-label="Elapsed time">
    {hours > 0 && hours + 'h '}{minutes}m {String(s % 60).padStart(2, '0')}s
  </time>;
}

function Status({ state }: { state: string }) {
  return <span className="h4-work-status" data-state={state}>{state}</span>;
}

export function AgentStatusBanner({ snapshot, unavailable, enabled, onTasks, onInspect, children }: {
  snapshot: OfficeActivitySnapshot | null; unavailable: boolean; enabled: boolean; onTasks: () => void; onInspect?: (id:string)=>void; children?: React.ReactNode;
}) {
  return <section className="h4-activity-banner" aria-labelledby="h4-active-heading">
    <h2 id="h4-active-heading">Who’s working</h2>
    {snapshot ? <ul aria-label="Live agent status">{snapshot.agents.map(agent => <li key={agent.id}>
      <button type="button" className="h4-agent-link" aria-label={'Inspect '+agent.name} onClick={()=>onInspect?.(agent.id)}>
      <strong>{agent.name}</strong> <Status state={agent.state} />
      {agent.state === 'Working' && <Elapsed startedAt={agent.startedAt} live />}</button>
    </li>)}</ul> : <p role="status">{!enabled ? 'Connect your local owner session to see live activity.' :
      unavailable ? 'Live activity is unavailable. Refresh or reconnect your owner session.' : 'Loading live activity…'}</p>}
    {children}
    {snapshot && <button type="button" onClick={onTasks}>Task tracker</button>}
  </section>;
}

export function RunLog({ task, onClose }: { task: Task; onClose: () => void }) {
  const [selected, setSelected] = useState<string | null>(task.runId);
  const [result, setResult] = useState<OfficeRunLog | null>(null);
  const [error, setError] = useState(false);
  const { projectId, taskId, status } = task;
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ view: 'run-log', projectId, taskId });
    if (selected) params.set('runId', selected);
    setError(false);
    setResult(null);
    void (async () => {
      try {
        const response = await fetch(api + '?' + params.toString(), { cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]) });
        if (!response.ok) throw new Error('Run log unavailable');
        const body: OfficeRunLog = await response.json();
        if (!controller.signal.aborted) setResult(body);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    })();
    return () => controller.abort();
  }, [projectId, taskId, selected, status]);
  return <OfficeModal title="Agent log" onClose={onClose}>
    <button type="button" onClick={onClose}>Back to task tracker</button>
    <h3>{task.title}</h3>
    {!result ? <p role="status">{error ? 'This run log is unavailable.' : 'Loading run log…'}</p> : <>
      <p><strong>Settlement</strong> <Status state={result.settlement} /></p>
      <h3>What the agent was asked to do</h3><p className="h4-log-text">{result.request}</p>
      {result.acceptance && <><h3>How success is judged</h3><p className="h4-log-text">{result.acceptance}</p></>}
      <h3>Proposed changes</h3>
      {result.summary && <p className="h4-log-text">{result.summary}</p>}
      {result.files.length ? <ul>{result.files.map(file => <li key={file}><code>{file}</code></li>)}</ul> :
        <p>No changed files recorded for this run.</p>}
      <h3>Check output</h3>
      {result.check ? <p><strong>{result.check.name}</strong> · {result.check.result.replaceAll('_', ' ')}
        {' · '}{result.check.passed} passed, {result.check.failed} failed
        {result.check.codes.length > 0 && <> · {result.check.codes.join(', ')}</>}
      </p> : <p>No check output is available for this run.</p>}
      {result.recentRuns.length > 1 && <div className="h4-run-history"><h3>Recent runs</h3>
        {result.recentRuns.map(run => <button key={run.id} type="button" aria-pressed={result.technical?.runId === run.id}
          onClick={() => setSelected(run.id)}>{run.role} · {run.state}{run.date && ' · ' + new Date(run.date).toLocaleString()}</button>)}
      </div>}
      {result.technical && <details>
        <summary>Technical details</summary>
        <dl><dt>Run ID</dt><dd><code>{result.technical.runId}</code></dd>
          <dt>Input seal</dt><dd><code>{result.technical.inputSeal}</code></dd>
          {result.technical.artifact && <><dt>Artifact receipt</dt><dd><code>{result.technical.artifact}</code></dd></>}
        </dl>
      </details>}
    </>}
  </OfficeModal>;
}

export function TaskTracker({ snapshot, onClose }: { snapshot: OfficeActivitySnapshot | null; onClose: () => void }) {
  const [selected, setSelected] = useState<Task | null>(null);
  const current = snapshot && selected && (snapshot.tasks.find(task => task.projectId === selected.projectId && task.taskId === selected.taskId) ?? selected);
  if (current) return <RunLog task={current} onClose={() => setSelected(null)} />;
  return <OfficeModal title="Task tracker" onClose={onClose}>
    {snapshot?.tasks.length ? <ul className="h4-tracker-list">
      {snapshot.tasks.map(task => <li key={task.projectId + ':' + task.taskId}>
        <div><h3>{task.title}</h3><span>{task.agentName}</span></div>
        <Status state={task.status} />
        {task.needsReview && task.status === 'Completed' && <Status state="Needs Review" />}
        <Elapsed startedAt={task.startedAt} elapsedMs={task.elapsedMs} live={task.status === 'Working'} />
        <button type="button" onClick={() => setSelected(task)}>{task.runId ? 'View run log' : 'View task'}</button>
      </li>)}
    </ul> : <p>{snapshot ? 'No active or recent tasks.' : 'Live tasks are unavailable.'}</p>}
    <a href="/hogwarts?panel=operator">Open Operator</a>
  </OfficeModal>;
}
