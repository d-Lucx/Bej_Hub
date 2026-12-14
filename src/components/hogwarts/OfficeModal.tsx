'use client';

import React, { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';

function cycleDialogFocus(event: KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== 'Tab' || event.defaultPrevented) return;
  const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
    'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]',
  )).filter(element => element.tabIndex >= 0 && !element.matches(':disabled')
    && !element.closest('[hidden], [inert]') && element.getClientRects().length > 0
    && getComputedStyle(element).visibility === 'visible');
  const first = controls[0], last = controls.at(-1);
  const focused = document.activeElement;
  if (first && last && (focused === (event.shiftKey ? first : last) || !event.currentTarget.contains(focused))) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
}

export function OfficeModal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current!;
    const previous = document.activeElement;
    element.showModal();
    return () => {
      if (element.open) element.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);
  return <dialog className="h4-dialog" ref={dialog} aria-labelledby={titleId}
    onKeyDown={cycleDialogFocus}
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <header><h2 id={titleId}>{title}</h2><button type="button" autoFocus aria-label={`Close ${title}`} onClick={onClose}><X size={19} aria-hidden="true" /></button></header>
    <div className="h4-dialog-body">{children}</div>
  </dialog>;
}
