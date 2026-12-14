import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CastleControlDock } from '../src/components/hogwarts/CastleControlDock.tsx';

test('H and the toggle control only the dock, leaving both side panels independent', () => {
  for (const collapsed of [false, true]) {
    const html = renderToStaticMarkup(
      <CastleControlDock collapsed={collapsed} toggle={() => {}}>Actions</CastleControlDock>
    );
    assert.doesNotMatch(html, /All Floors|Find room|Jump to room|h4-shortcut-hints/);
    assert.match(html, /aria-controls="h4-dock-content" aria-keyshortcuts="H"/);
    assert.ok(html.includes('aria-expanded="' + !collapsed + '"'));
    assert.equal(/<section id="h4-dock-content"[^>]* hidden/.test(html), collapsed);
    assert.ok(html.includes(collapsed ? 'Show Controls' : 'Hide Controls'));
  }
  const castle = readFileSync('app/hogwarts/castle-office.tsx', 'utf8');
  assert.match(castle, /toLowerCase\(\) === 'h'.*toggleDock\(\)/);
  assert.match(castle, /id="h4-inspector"[^>]*hidden=\{!inspectorOpen\}/);
  assert.match(readFileSync('src/components/hogwarts/OfficePanels.tsx','utf8'), /<div id="h4-office-hud">/);
  assert.equal(castle.match(/\bdockCollapsed\b/g)?.length, 2);
});

test('castle entry and workspace navigation no longer offer a legacy office', () => {
  for (const path of ['app/hogwarts/page.tsx', 'app/hogwarts/castle-office.tsx', 'app/hogwarts/connect/page.tsx',
    'src/components/hogwarts/OfficePanels.tsx', 'src/components/hogwarts/TaskTriage.tsx']) {
    assert.doesNotMatch(readFileSync(path,'utf8'), /legacy|castle=walk|castle-walk-client|today-client/i);
  }
});

test('office workspaces share the castle route while keeping their backend handlers', () => {
  const page = readFileSync('app/hogwarts/page.tsx', 'utf8');
  for (const name of ['rooms','operator','research']) {
    assert.equal(existsSync('app/hogwarts/' + name + '/page.tsx'), false);
    assert.ok(page.includes("panel === '" + name + "'"));
  }
  for (const name of ['research-launch','operator','task-evidence']) {
    assert.ok(existsSync('app/api/hogwarts/' + name + '/route.ts'));
  }
  const castle = readFileSync('app/hogwarts/castle-office.tsx','utf8');
  const dock = castle.split('<CastleControlDock ')[1].split('</CastleControlDock>')[0];
  assert.ok(dock.includes('{sceneControls}'));
  assert.doesNotMatch(dock, /RoomPicker|Audio|Sync Secretary|Global Agent|Handoff|Simulate Laptop/);
});
