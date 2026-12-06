'use client';

import React, { useId, useMemo } from 'react';
import { arc, pie, rollup, type PieArcDatum } from 'd3';
import type { OfficeTask, TaskStatus } from '../../lib/hogwarts/office-types.ts';
import { taskStatusColors, taskStatusLabels } from './visualization-labels.ts';

type Count = { status: TaskStatus; count: number };
const ring = arc<PieArcDatum<Count>>().innerRadius(46).outerRadius(68);
const layout = pie<Count>().sort(null).value(item => item.count).padAngle(.025);

export function TaskDistributionPie({ tasks }: { tasks: readonly Pick<OfficeTask, 'status'>[] }) {
  const heading = useId();
  const counts = useMemo(() => {
    const grouped = rollup(tasks, rows => rows.length, task => task.status);
    return (Object.keys(taskStatusLabels) as TaskStatus[]).flatMap(status => {
      const count = grouped.get(status);
      return count ? [{ status, count }] : [];
    });
  }, [tasks]);
  return <figure className="hwv-chart" aria-labelledby={heading}>
    <figcaption id={heading}>Task distribution</figcaption>
    {counts.length ? <div className="hwv-pie-layout">
      <svg viewBox="0 0 152 152" aria-hidden="true" focusable="false">
        <g transform="translate(76 76)">
          {layout(counts).map(segment => <path key={segment.data.status} fill={taskStatusColors[segment.data.status]} d={ring(segment) ?? undefined} />)}
          <text x={0} y={5} textAnchor="middle" className="hwv-pie-total">{tasks.length}</text>
        </g>
      </svg>
      <ul className="hwv-counts">{counts.map(({ status, count }) => <li key={status}>
        <span><i aria-hidden="true" style={{ backgroundColor: taskStatusColors[status] }} />{taskStatusLabels[status]}</span><strong>{count}</strong>
      </li>)}</ul>
    </div> : <p className="hwv-muted">No briefs in the selected project.</p>}
  </figure>;
}
