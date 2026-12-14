import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CastleSettings } from '../src/components/hogwarts/TopBar.tsx';

test('castle settings preserve accessible controls without offering a renderer switch', () => {
  const noop = () => {};
  const html = renderToStaticMarkup(createElement(CastleSettings, {
    motion: false, toggleMotion: noop, audible: false, toggleAudio: noop, onShortcuts: noop,
  }));
  assert.match(html, /aria-pressed="true">Pause motion/);
  assert.match(html, /aria-label="Castle audio"/);
  assert.match(html, /aria-keyshortcuts="\?" aria-label="Keyboard shortcuts"/);
  assert.doesNotMatch(html, /<select|renderer|phaser/i);
});
