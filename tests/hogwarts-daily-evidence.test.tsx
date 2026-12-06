import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import DailyBriefing from '../app/hogwarts/daily-briefing';
import type { ProjectState } from '../src/hogwarts/project-contracts';

test('live daily briefing offers task evidence while the synthetic preview stays disconnected', () => {
  const state: ProjectState = { version: 1, revision: 2, projects: [{ id: 'a'.repeat(24), name: 'Pilot',
    repository: '', memoryScope: '', tasks: [{ id: 'b'.repeat(24), title: 'Pilot task', brief: '', acceptance: '',
      status: 'planned', development: [], reviews: [] }] }] };
  const briefing = (preview: boolean) => renderToStaticMarkup(<DailyBriefing state={state} snapshot={null}
    assignments={{}} day="2026-11-20" sourceReady={false} preview={preview} disabled={false} onOpen={() => {}} />);
  const live = briefing(false);
  assert.match(live, /Historical run evidence/);
  assert.match(live, /Hub work: open/);
  assert.doesNotMatch(live, /Actual agent run: unavailable|actual agent runs are unavailable/);
  assert.doesNotMatch(briefing(true), /Historical run evidence/);
});
