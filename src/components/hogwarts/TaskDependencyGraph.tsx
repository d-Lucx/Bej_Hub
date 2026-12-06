'use client';

import React, { useId, useMemo, useState } from 'react';
import { group, linkHorizontal, scalePoint } from 'd3';
import type { OfficeTask } from '../../lib/hogwarts/office-types.ts';
import { TaskPrerequisiteTree } from './TaskPrerequisiteTree.tsx';
import { taskStatusColors, taskStatusLabels } from './visualization-labels.ts';

const edgePath = linkHorizontal<{ source: [number, number]; target: [number, number] }, [number, number]>()
  .x(point => point[0]).y(point => point[1]);

function layoutGraph(tasks: readonly OfficeTask[]) {
  const byId = new Map(tasks.map(task => [task.id, task]));
  const edges = tasks.flatMap(task => task.dependsOn.flatMap(id => byId.get(id)?.projectId === task.projectId ? [{ source: id, target: task.id }] : []));
  const outgoing = group(edges, edge => edge.source);
  const remaining = new Map(tasks.map(task => [task.id, 0]));
  for (const edge of edges) remaining.set(edge.target, (remaining.get(edge.target) ?? 0) + 1);
  const queue = tasks.filter(task => remaining.get(task.id) === 0).map(task => task.id);
  const ranks = new Map<string, number>();
  for (let index = 0; index < queue.length; index++) {
    const source = queue[index];
    const rank = ranks.get(source) ?? 0;
    for (const edge of outgoing.get(source) ?? []) {
      ranks.set(edge.target, Math.max(rank + 1, ranks.get(edge.target) ?? 0));
      const inbound = (remaining.get(edge.target) ?? 0) - 1;
      remaining.set(edge.target, inbound);
      if (inbound === 0) queue.push(edge.target);
    }
  }
  const unresolved = new Set(tasks.filter(task => (remaining.get(task.id) ?? 0) > 0).map(task => task.id));
  const lastRank = Math.max(0, ...ranks.values()) + 1;
  const columns = group(tasks, task => unresolved.has(task.id) ? lastRank : ranks.get(task.id) ?? 0);
  const height = Math.max(58, ...[...columns.values()].map(column => column.length * 36 + 22));
  const x = scalePoint([...columns.keys()].sort((a, b) => a - b), [12, 12 + (columns.size - 1) * 190]);
  const points = new Map([...columns].flatMap(([rank, rows]) => {
    const y = scalePoint(rows.map(task => task.id), [25, height - 25]);
    return rows.map(task => [task.id, { task, x: x(rank) ?? 12, y: y(task.id) ?? 25 }] as const);
  }));
  return { width: Math.max(186, columns.size * 190), height, points, edges, unresolved };
}

export function TaskDependencyGraph({ tasks }: { tasks: readonly OfficeTask[] }) {
  const heading = useId();
  const [selectedId, setSelectedId] = useState<string>();
  const selected = tasks.find(task => task.id === selectedId) ?? tasks.find(task => task.dependsOn.length) ?? tasks[0];
  const model = useMemo(() => layoutGraph(tasks), [tasks]);

  return <section className="hwv-chart hwv-dependency" aria-labelledby={heading}>
    <h3 id={heading}>Task dependency graph</h3>
    {selected ? <>
      <label className="hwv-picker">Inspect brief <select value={selected.id} onChange={event => setSelectedId(event.target.value)}>
        {tasks.map(task => <option value={task.id} key={task.id}>{task.title}</option>)}
      </select></label>
      <p className="hwv-muted">{taskStatusLabels[selected.status]} · {selected.dependsOn.length} direct {selected.dependsOn.length === 1 ? 'prerequisite' : 'prerequisites'}</p>
      {model.unresolved.size > 0 && <p role="status">Some dependency links cannot be ordered.</p>}
      <div className="hwv-scroll hwv-network" tabIndex={0} aria-label="Scrollable dependency diagram">
        <svg width={model.width} height={model.height} aria-hidden="true" focusable="false">
          <defs><marker id={`${heading}-arrow`} viewBox="0 0 8 8" refX={7} refY={4} markerWidth={7} markerHeight={7} orient="auto-start-reverse">
            <path d="M0 0L8 4 0 8z" className="hwv-arrow" />
          </marker></defs>
          {model.edges.map(edge => {
            const source = model.points.get(edge.source)!;
            const target = model.points.get(edge.target)!;
            return <path key={`${edge.source}/${edge.target}`} className="hwv-edge" data-selected={edge.target === selected.id || undefined}
              d={edgePath({ source: [source.x + 157, source.y], target: [target.x, target.y] }) ?? undefined} markerEnd={`url(#${heading}-arrow)`} />;
          })}
          {[...model.points.values()].map(({ task, x, y }) => <g key={task.id} transform={`translate(${x} ${y})`}>
            <rect x={0} y={-13} width={157} height={26} rx={5} className="hwv-node" data-selected={task.id === selected.id || undefined} />
            <circle cx={10} cy={0} r={3} fill={taskStatusColors[task.status]} />
            <text x={21} y={4}>{task.title.length > 20 ? `${task.title.slice(0, 19)}…` : task.title}</text>
          </g>)}
        </svg>
      </div>
      <TaskPrerequisiteTree tasks={tasks} taskId={selected.id} />
    </> : <p className="hwv-muted">No briefs in the selected project.</p>}
  </section>;
}
