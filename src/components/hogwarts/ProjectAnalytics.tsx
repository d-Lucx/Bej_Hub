'use client';

import React, { useMemo } from 'react';
import type { ProjectState, ProjectWorkspace } from '../../hogwarts/project-contracts.ts';
import { projectOfficeTasks } from '../../lib/hogwarts/office-projections.ts';
import { AgentWorkloadBarChart } from './AgentWorkloadBarChart.tsx';
import { TaskDependencyGraph } from './TaskDependencyGraph.tsx';
import { TaskDistributionPie } from './TaskDistributionPie.tsx';
import { castlePortraits } from './character-roster.ts';

const names = castlePortraits.flatMap(portrait => [
  { id: portrait.id, name: portrait.name }, { id: portrait.officeId, name: portrait.name },
]);

export default function ProjectAnalytics({ workspace, preview }: { workspace: ProjectWorkspace; preview: boolean }) {
  const tasks = useMemo(() => {
    const state: ProjectState = { version: 1, revision: 0, projects: [workspace] };
    return projectOfficeTasks(state);
  }, [workspace]);
  return <div className="hwv-analytics-grid">
    {preview && <p className="hwv-muted hwv-span">Synthetic preview records</p>}
    <TaskDistributionPie tasks={tasks} />
    <AgentWorkloadBarChart tasks={tasks} agents={names} />
    <div className="hwv-span"><TaskDependencyGraph tasks={tasks} /></div>
  </div>;
}
