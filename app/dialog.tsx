'use client';
import { useEffect, useRef, useId } from 'react';
export default function Dialog({ title, onClose, children }: { title:string; onClose:()=>void; children:React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null); const id = useId();
  useEffect(()=>{ const opener=document.activeElement as HTMLElement|null; const dialog=ref.current!; dialog.showModal(); ((dialog.querySelector('[data-initial-focus]')??dialog.querySelector('textarea,input')??dialog.querySelector('button')) as HTMLElement|null)?.focus(); return ()=>{dialog.close();opener?.focus();}; },[]);
  return <dialog ref={ref} className="app-dialog" aria-labelledby={id} onCancel={event=>{event.preventDefault();onClose();}} onClick={event=>{if(event.target===ref.current){const r=ref.current!.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)onClose();}}}><section className="modal"><button className="close" aria-label="Close dialog" onClick={onClose}>×</button><h2 id={id}>{title}</h2>{children}</section></dialog>;
}
