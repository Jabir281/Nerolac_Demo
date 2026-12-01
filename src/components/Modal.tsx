import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
export function Modal({title,eyebrow,close,children,wide=false}:{title:string;eyebrow?:string;close:()=>void;children:ReactNode;wide?:boolean}) {
  const ref=useRef<HTMLDialogElement>(null);
  const closeRef=useRef(close);closeRef.current=close;
  useEffect(()=>{const trigger=document.activeElement as HTMLElement|null;const dialog=ref.current!;dialog.showModal();return()=>{dialog.close();trigger?.focus();};},[]);
  return <dialog ref={ref} className={`modal ${wide?'gallery-modal':''}`} onKeyDown={e=>{
    if(e.key!=='Tab')return;
    const items=Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input,select,[tabindex="0"]')).filter(el=>el.getClientRects().length>0);
    const first=items[0],last=items[items.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
  }} onCancel={e=>{e.preventDefault();closeRef.current();}} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}}} aria-labelledby="modal-title">
    <div className="modal-heading"><div>{eyebrow&&<p className="eyebrow">{eyebrow}</p>}<h1 id="modal-title">{title}</h1></div><button className="icon-button" onClick={close} aria-label="Close dialog"><X size={18}/></button></div>{children}
  </dialog>;
}
