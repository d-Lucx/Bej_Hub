'use client';

import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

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
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <header><h2 id={titleId}>{title}</h2><button type="button" autoFocus aria-label={`Close ${title}`} onClick={onClose}><X size={19} aria-hidden="true" /></button></header>
    <div className="h4-dialog-body">{children}</div>
  </dialog>;
}
