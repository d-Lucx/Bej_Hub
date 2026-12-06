'use client';

import React, { useId, useMemo } from 'react';
import { hierarchy, tree } from 'd3';
import type { OfficeTask, TaskStatus } from '../../lib/hogwarts/office-types.ts';
import { taskStatusColors, taskStatusLabels } from './visualization-labels.ts';

interface Branch { key: string; title: string; status?: TaskStatus; note?: string; children?: Branch[] }

export function TaskPrerequisiteTree({ taskId, tasks }: { taskId: string; tasks: readonly OfficeTask[] }) {
  const heading = useId();
  const model = useMemo(() => {
    const root = tasks.find(task => task.id === taskId);
    if (!root?.dependsOn.length) return null;
    const byId = new Map(tasks.filter(task => task.projectId === root.projectId).map(task => [task.id, task]));
    const expanded = new Set<string>();
    const visit = (id: string, key: string, lineage: ReadonlySet<string>): Branch => {
      const task = byId.get(id);
      if (!task) return { key, title: 'Unavailable prerequisite', note: id };
      const node = { key, title: task.title, status: task.status };
      if (lineage.has(id)) return { ...node, note: 'Circular prerequisite' };
      if (expanded.has(id)) return { ...node, note: 'Also shown above' };
      expanded.add(id);
      const next = new Set([...lineage, id]);
      return { ...node, children: task.dependsOn.map((child, index) => visit(child, `${key}/${index}`, next)) };
    };
    const branch = visit(root.id, root.id, new Set());
    const layout = tree<Branch>().nodeSize([32, 175])(hierarchy(branch));
    const nodes = layout.descendants();
    const top = Math.min(...nodes.map(node => node.x));
    const bottom = Math.max(...nodes.map(node => node.x));
    return { branch, nodes, links: layout.links(), top, width: Math.max(...nodes.map(node => node.y)) + 195, height: bottom - top + 47 };
  }, [taskId, tasks]);

  function branchList(branch: Branch) {
    return <li key={branch.key}><strong>{branch.title}</strong>
      {branch.status && <> · {taskStatusLabels[branch.status]}</>}{branch.note && <> · {branch.note}</>}
      {!!branch.children?.length && <ul>{branch.children.map(branchList)}</ul>}
    </li>;
  }

  return <figure className="hwv-chart" aria-labelledby={heading}>
    <figcaption id={heading}>Prerequisite tree</figcaption>
    {model ? <>
      <div className="hwv-scroll hwv-network" tabIndex={0} aria-label="Scrollable prerequisite diagram">
        <svg width={model.width} height={model.height} aria-hidden="true" focusable="false">
          <g transform={`translate(14 ${22 - model.top})`}>
            {model.links.map(({ source, target }) => <path key={target.data.key} className="hwv-edge" d={`M${source.y + 153},${source.x}H${target.y - 10}V${target.x}H${target.y}`} />)}
            {model.nodes.map(node => <g key={node.data.key} transform={`translate(${node.y} ${node.x})`}>
              <rect x={0} y={-13} width={153} height={26} rx={5} className="hwv-node" />
              <circle cx={10} cy={0} r={3} fill={node.data.status ? taskStatusColors[node.data.status] : '#EE978B'} />
              <text x={20} y={4}>{node.data.title.length > 20 ? `${node.data.title.slice(0, 19)}…` : node.data.title}</text>
            </g>)}
          </g>
        </svg>
      </div>
      <details open><summary>Prerequisite list</summary><ul className="hwv-tree-list">{branchList(model.branch)}</ul></details>
    </> : <p className="hwv-muted">No prerequisites for this brief.</p>}
  </figure>;
}
