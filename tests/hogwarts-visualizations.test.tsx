import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { avatarMoodLabels, CharacterAvatar } from '../src/components/hogwarts/CharacterAvatar.tsx';
import { castlePortraits } from '../src/components/hogwarts/character-roster.ts';
import { TaskPrerequisiteTree } from '../src/components/hogwarts/TaskPrerequisiteTree.tsx';
import { TaskDependencyGraph } from '../src/components/hogwarts/TaskDependencyGraph.tsx';
import { TaskDistributionPie } from '../src/components/hogwarts/TaskDistributionPie.tsx';
import { AgentWorkloadBarChart } from '../src/components/hogwarts/AgentWorkloadBarChart.tsx';
import { AgentStaminaSparkline } from '../src/components/hogwarts/AgentStaminaSparkline.tsx';
import { RoomOccupancySparkline } from '../src/components/hogwarts/RoomOccupancySparkline.tsx';
import { SentimentDashboard } from '../src/components/hogwarts/SentimentDashboard.tsx';
import type { OfficeTask } from '../src/lib/hogwarts/office-types.ts';

const now = new Date('2026-12-03T17:00:00Z');
const task: OfficeTask = { id: 'one:1', projectId: 'one', taskId: '1', title: 'First brief', project: 'One', status: 'READY', qaStatus: 'planned',
  assigneeId: 'harry', priority: null, dueDate: null, plannedDate: null, estimateMinutes: null,
  dependsOn: [], dependencyBlockers: [], tags: [], comments: [] };

test('all 30 portraits render distinct SVG artwork and each reduced-motion mood retains its badge', () => {
  assert.equal(castlePortraits.length, 30);
  const html = renderToStaticMarkup(<>{castlePortraits.map(portrait => <CharacterAvatar key={portrait.id} character={portrait.id} reducedMotion />)}</>);
  const svgs = [...html.matchAll(/<svg\b[\s\S]*?<\/svg>/g)].map(match => match[0]);
  assert.equal(svgs.length, 30);
  assert.equal(new Set(svgs.map(svg => svg.replace(/hwv-portrait-[\w-]+/g, 'gradient-id'))).size, 30);
  assert.ok(svgs.every(svg => svg.includes('<path')));
  assert.equal(new Set([...html.matchAll(/<radialGradient id="([^"]+)/g)].map(match => match[1])).size, 30);
  for (const [mood, label] of Object.entries(avatarMoodLabels)) {
    const portrait = renderToStaticMarkup(<CharacterAvatar character="harry" mood={mood as keyof typeof avatarMoodLabels} reducedMotion />);
    assert.match(portrait, new RegExp(`data-motion="off"[\\s\\S]*${label}`));
  }
});

test('dependency layouts retain the selected project, missing prerequisites and keyboard selection', () => {
  const tasks = [task, { ...task, id: 'one:2', taskId: '2', title: 'Second brief', dependsOn: ['one:1', 'one:missing'] },
    { ...task, id: 'two:1', projectId: 'two', project: 'Two', title: 'Separate project' }];
  const tree = renderToStaticMarkup(<TaskPrerequisiteTree taskId="one:2" tasks={tasks} />);
  assert.match(tree, /First brief/);
  assert.match(tree, /Unavailable prerequisite/);
  assert.doesNotMatch(tree, /Separate project/);
  const graph = renderToStaticMarkup(<TaskDependencyGraph tasks={tasks.slice(0, 2)} />);
  assert.match(graph, /<select\b/);
  assert.match(graph, /<option value="one:2"/);
  assert.match(graph, /<svg[^>]+aria-hidden="true"/);
});

test('task distribution and workload render saved counts and unknown estimates with accessible tables', () => {
  const tasks = [task, { ...task, id: 'one:2', status: 'CANCELLED' as const }];
  const pie = renderToStaticMarkup(<TaskDistributionPie tasks={tasks} />);
  assert.match(pie, /Cancelled[\s\S]*1/);
  const bars = renderToStaticMarkup(<AgentWorkloadBarChart tasks={tasks} agents={[{ id: 'harry', name: 'Harry Potter' }]} />);
  assert.match(bars, /<table/);
  assert.match(bars, /Harry Potter/);
  assert.match(bars, /Unknown/);
});

test('telemetry renders no mark for unknown, and recorded zero remains distinct from simulated values', () => {
  const unknown = renderToStaticMarkup(<RoomOccupancySparkline room="library" samples={[]} now={now} />);
  assert.match(unknown, /Unknown/);
  assert.doesNotMatch(unknown, /<circle/);
  const occupancy = renderToStaticMarkup(<RoomOccupancySparkline room="library" now={now} samples={[
    { room: 'library', source: 'recorded', value: 0, at: '2026-12-03T14:00:00Z' },
    { room: 'library', source: 'simulated', value: 3, at: '2026-12-03T16:00:00Z' },
  ]} />);
  assert.match(occupancy, /data-source="recorded"/);
  assert.match(occupancy, /data-source="simulated"/);
  assert.match(occupancy, /0 \(Recorded\)/);
  const stamina = renderToStaticMarkup(<AgentStaminaSparkline agentName="Harry" samples={[]} now={now} />);
  assert.match(stamina, /Unknown/);
  assert.doesNotMatch(stamina, /<circle/);
});

test('sentiment uses dialogue evidence and labels an empty sample as unknown', () => {
  assert.match(renderToStaticMarkup(<SentimentDashboard dialogues={[]} agents={[]} now={now} />), /No recorded dialogue/);
  const html = renderToStaticMarkup(<SentimentDashboard now={now} agents={[{ id: 'harry', house: 'Gryffindor' }]}
    dialogues={[{ id: 'd1', agentId: 'harry', text: 'Verified and approved.', at: now.toISOString() }]} />);
  assert.match(html, /Keyword estimate/);
  assert.match(html, /Gryffindor/);
  assert.match(html, /<table/);
});
