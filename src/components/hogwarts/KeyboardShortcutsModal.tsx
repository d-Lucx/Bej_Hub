'use client';

import React from 'react';
import { OfficeModal } from './OfficeModal.tsx';

export function KeyboardShortcutsModal({ onClose }: { onClose: () => void }) {
  return <OfficeModal title="Keyboard shortcuts" onClose={onClose}>
    <dl className="h4-shortcuts">
      <div><dt><kbd>H</kbd></dt><dd>Show or hide the bottom control dock</dd></div>
      <div><dt><kbd>0</kbd></dt><dd>Focus the castle overview</dd></div>
      <div><dt><kbd>1</kbd>–<kbd>8</kbd></dt><dd>Open a workspace tab</dd></div>
      <div><dt><kbd>?</kbd></dt><dd>Open this shortcut list</dd></div>
      <div><dt><kbd>←</kbd> <kbd>→</kbd></dt><dd>Move between the office tabs</dd></div>
      <div><dt><kbd>Home</kbd> <kbd>End</kbd></dt><dd>Jump to the first or last tab</dd></div>
      <div><dt><kbd>Esc</kbd></dt><dd>Close a dialog and return to its trigger</dd></div>
    </dl>
  </OfficeModal>;
}
