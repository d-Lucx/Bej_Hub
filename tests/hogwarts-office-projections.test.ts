import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ProjectState, ProjectTask } from '../src/hogwarts/project-contracts.ts';
import { projectOfficeTasks } from '../src/lib/hogwarts/office-projections.ts';
import { filterTasks, isOverdueInManila, tagSuggestions } from '../src/lib/hogwarts/task-triage.ts';
import { getAgent24hStaminaSeries } from '../src/lib/hogwarts/agentStamina.ts';
import { getRoom24hOccupancy } from '../src/lib/hogwarts/roomOccupancy.ts';
import { describeRunnerFailure } from '../src/lib/hogwarts/runner-failure.ts';
import { previewVaultEntry, normalizeVaultPath, previewLessonUndo } from '../src/lib/hogwarts/vault-reconcile.ts';
import { buildDailySummaryReport, getManilaDateKey } from '../src/lib/hogwarts/dailySummaryGenerator.ts';
import { detectRoomProximityConflicts, parseScheduledSlotRange } from '../src/lib/hogwarts/proximityConflicts.ts';
import { computeRoomTaskHeatmap } from '../src/lib/hogwarts/roomHeatmap.ts';
import { analyzeAllDialogues, buildHouseSentimentSummary } from '../src/lib/hogwarts/dialogueSentiment.ts';
import { castleRooms } from '../src/lib/hogwarts/floor-map-layout.ts';

const now = new Date('2026-12-03T16:05:00Z');
const brief: ProjectTask = { id: 'a'.repeat(24), title: 'Review report', brief: 'Work', acceptance: 'Verify', status: 'planned', development: [], reviews: [] };

test('legacy briefs project without writes and prerequisite keys are scoped by project', () => {
  const predecessor = { ...brief, id: 'b'.repeat(24), workState: 'completed' as const };
  const dependent = { ...brief, coordination: { dependencies: [predecessor.id] } } as ProjectTask;
  const state: ProjectState = { version: 1, revision: 3, projects: [
    { id: 'one', name: 'One', repository: '', memoryScope: '', tasks: [predecessor, dependent], taskOrder: [brief.id] },
    { id: 'two', name: 'Two', repository: '', memoryScope: '', tasks: [brief] },
  ] };
  const before = structuredClone(state);
  const tasks = projectOfficeTasks(state);
  assert.deepEqual(tasks.map(task => task.id), [`one:${brief.id}`, `one:${predecessor.id}`, `two:${brief.id}`]);
  assert.deepEqual(tasks[0].dependsOn, [tasks[1].id]);
  assert.equal(tasks[1].status, 'COMPLETED');
  assert.deepEqual(tasks[2].comments, []);
  assert.equal(tasks[2].estimateMinutes, null);
  assert.deepEqual(state, before);
});

test('triage filters tags and statuses and compares due dates in Manila', () => {
  const row = { title: 'Review report', project: 'One', tags: ['qa', 'urgent'], status: 'READY' as const };
  assert.deepEqual(filterTasks([row], { keyword: 'one #qa', statuses: ['READY', 'BLOCKED'], excludeTags: ['urgent'] }), []);
  assert.deepEqual(filterTasks([row], { keyword: 'one #qa', statuses: ['READY', 'BLOCKED'], includeTags: ['urgent'] }), [row]);
  assert.deepEqual(tagSuggestions([row], '#Q'), ['qa']);
  assert.equal(getManilaDateKey(now), '2026-12-04');
  assert.equal(isOverdueInManila('2026-12-03', 'READY', now), true);
  assert.equal(isOverdueInManila('2026-12-04', 'READY', now), false);
  assert.equal(isOverdueInManila('2026-02-30', 'READY', now), false);
  assert.equal(isOverdueInManila('2026-12-03', 'COMPLETED', now), false);
});

test('stamina, occupancy and incomplete runner outcomes preserve telemetry provenance', () => {
  const at = '2026-12-03T16:00:00Z';
  assert.deepEqual(getAgent24hStaminaSeries([], now).at(-1)?.value, { source: 'unknown', value: null });
  assert.deepEqual(getAgent24hStaminaSeries([{ at, value: 70, source: 'simulated' }], now).at(-1)?.value, { source: 'simulated', value: 70 });
  assert.deepEqual(getRoom24hOccupancy('library', [], now).at(-1)?.value, { source: 'unknown', value: null });
  assert.deepEqual(getRoom24hOccupancy('library', [{ at, room: 'library', value: 2, source: 'simulated' }], now).at(-1)?.value, { source: 'simulated', value: 2 });
  for (const kind of ['context_exhausted', 'rate_limited', 'truncated'] as const) {
    const failure = describeRunnerFailure({ kind, partialArtifactRefs: ['artifact:partial'] });
    assert.equal(failure.state, 'incomplete');
    assert.equal(failure.reportedTokens, null);
    assert.equal(failure.reportedCostUsd, null);
    assert.deepEqual(failure.partialArtifactRefs, ['artifact:partial']);
  }
});

test('vault reconciliation treats Secretary and Restricted Section as protected and appends undo evidence', () => {
  assert.equal(normalizeVaultPath('C:\\Users\\Renelyn\\Documents\\Bej Hub\\Secretary\\plan.md', 'C:/Users/Renelyn/Documents/Bej Hub'), 'Secretary/plan.md');
  assert.throws(() => normalizeVaultPath('Secretary/../Other/plan.md'), /vault path/i);
  assert.throws(() => normalizeVaultPath('C:/vault-other/plan.md', 'C:/vault'), /vault path/i);
  assert.equal(previewVaultEntry('Secretary/plan.md').readOnly, true);
  assert.equal(previewVaultEntry('Library/Restricted Section/note.md').codexEligible, false);
  assert.equal(previewVaultEntry('Projects/notes.md').codexEligible, false);
  const lesson = { id: 'lesson', path: 'Agents/harry/lessons/one.md', version: 1, status: 'active' as const };
  const undo = previewLessonUndo(lesson, 1, now);
  assert.equal(undo.version, 2);
  assert.equal(undo.supersedesVersion, 1);
  assert.equal(undo.status, 'superseded');
  assert.equal(lesson.status, 'active');
  assert.throws(() => previewLessonUndo(lesson, 0, now), /version/i);
});

test('analytics use explicit records and the canonical room link for restricted scenery', () => {
  assert.equal(castleRooms.length, 16);
  assert.equal(castleRooms.find(room => room.id === 'restricted_section')?.canonicalId, 'library');
  assert.equal(parseScheduledSlotRange('13:30–14:00')?.[0], 810);
  assert.equal(parseScheduledSlotRange('25:00–26:00'), null);
  assert.deepEqual(detectRoomProximityConflicts([
    { id: 'one', room: 'library', date: '2026-12-04', slot: '13:30–14:00' },
    { id: 'two', room: 'library', date: '2026-12-04', slot: '13:45–15:00' },
    { id: 'three', room: 'library', date: '2026-12-05', slot: '13:45–15:00' },
  ]).map(conflict => conflict.ids), [['one', 'two']]);
  assert.equal(computeRoomTaskHeatmap([{ room: null, status: 'READY', priority: 'high' }]).length, 0);
  const dialogues = analyzeAllDialogues([{ id: 'd1', agentId: 'a1', text: 'Excellent progress', at: now.toISOString() }]);
  assert.equal(buildHouseSentimentSummary(dialogues, new Map([['a1', 'Gryffindor']]))[0].positive, 1);
  assert.match(buildDailySummaryReport({ at: now, tasks: [], runTotals: null }), /Usage: unknown/);
});
