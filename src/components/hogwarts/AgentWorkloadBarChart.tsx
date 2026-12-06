'use client';

import React, { useId, useMemo } from 'react';
import { group, scaleLinear } from 'd3';
import type { OfficeTask, TaskStatus } from '../../lib/hogwarts/office-types.ts';
import { taskStatusColors, taskStatusLabels } from './visualization-labels.ts';

const statuses = (Object.keys(taskStatusLabels) as TaskStatus[]).filter(status => status !== 'COMPLETED' && status !== 'CANCELLED');

export function AgentWorkloadBarChart({ tasks, agents }: {
  tasks: readonly Pick<OfficeTask, 'assigneeId' | 'status' | 'estimateMinutes'>[];
  agents: readonly { id: string; name: string }[];
}) {
  const heading = useId();
  const model = useMemo(() => {
    const byAgent = group(tasks.filter(task => task.status !== 'COMPLETED' && task.status !== 'CANCELLED'), task => task.assigneeId);
    const names = new Map(agents.map(agent => [agent.id, agent.name]));
    const rows = [...byAgent].map(([id, assigned]) => {
      const estimates = assigned.flatMap(task => task.estimateMinutes === null ? [] : [task.estimateMinutes]);
      let start = 0;
      const segments = statuses.map(status => {
        const count = assigned.filter(task => task.status === status).length;
        const segment = { status, start, end: start + count, count };
        start += count;
        return segment;
      }).filter(segment => segment.count > 0);
      const minutes = estimates.reduce((sum, value) => sum + value, 0);
      return { id, name: id ? names.get(id) ?? id : 'Unassigned', count: assigned.length, estimates, minutes, segments };
    }).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    return { rows, scale: scaleLinear([0, Math.max(1, ...rows.map(row => row.count))], [0, 320]) };
  }, [tasks, agents]);

  return <figure className="hwv-chart" aria-labelledby={heading}>
    <figcaption id={heading}>Open workload by assignee</figcaption>
    {model.rows.length ? <div className="hwv-scroll" tabIndex={0} aria-label="Workload table">
      <table><thead><tr><th scope="col">Assignee</th><th scope="col">Open briefs</th><th scope="col">Estimated time</th></tr></thead>
        <tbody>{model.rows.map(row => <tr key={row.id ?? 'unassigned'}>
          <th scope="row">{row.name}</th>
          <td className="hwv-workload"><strong>{row.count}</strong>
            <svg viewBox="0 0 320 10" aria-hidden="true" focusable="false">
              {row.segments.map(({ status, start, end }) => <rect key={status} x={model.scale(start)} y={0} width={model.scale(end) - model.scale(start)} height={10} fill={taskStatusColors[status]} />)}
            </svg>
            <small>{row.segments.map(item => `${taskStatusLabels[item.status]} ${item.count}`).join(' · ')}</small>
          </td>
          <td>{row.estimates.length ? `${row.minutes} min (${row.estimates.length}/${row.count} known)` : 'Unknown'}</td>
        </tr>)}</tbody>
      </table>
    </div> : <p className="hwv-muted">No open briefs in the selected project.</p>}
  </figure>;
}
