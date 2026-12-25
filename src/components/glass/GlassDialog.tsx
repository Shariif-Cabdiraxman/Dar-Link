import {useCallback,useEffect,useRef,useState,type ReactNode} from 'react'
export function GlassDialog({label,onClose,children}:{label:string;onClose:()=>void;children:ReactNode}){
 const dialog=useRef<HTMLDivElement>(null),close=useRef(onClose),timer=useRef<ReturnType<typeof setTimeout>|null>(null)
 const [closing,setClosing]=useState(false)
 close.current=onClose
 const requestClose=useCallback(()=>{
  if(timer.current)return
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){close.current();return}
  setClosing(true)
  timer.current=setTimeout(()=>close.current(),140)
 },[])
 useEffect(()=>{
  const previous=document.activeElement as HTMLElement|null
  const root=dialog.current
  const focusable=()=>Array.from(root?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled):not([type=hidden]),select:not(:disabled),textarea:not(:disabled),[tabindex]:not([tabindex="-1"])')??[]).filter(el=>el.getClientRects().length>0)
  const first=root?.querySelector<HTMLElement>('[autofocus]')??focusable()[0]??root
  first?.focus()
  const key=(e:KeyboardEvent)=>{
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();requestClose();return}
   if(e.key!=='Tab')return
   const list=focusable(),first=list[0],last=list[list.length-1]
   if(!first){e.preventDefault();root?.focus()}
   else if(e.shiftKey&&(document.activeElement===first||!root?.contains(document.activeElement))){e.preventDefault();last.focus()}
   else if(!e.shiftKey&&(document.activeElement===last||!root?.contains(document.activeElement))){e.preventDefault();first.focus()}
  }
  document.addEventListener('keydown',key,true)
  return()=>{document.removeEventListener('keydown',key,true);if(timer.current)clearTimeout(timer.current);previous?.focus()}
 },[requestClose])
 return <div className={'modal-backdrop glass-backdrop'+(closing?' closing':'')} onMouseDown={e=>{if(e.target===e.currentTarget)requestClose()}}>
  <div ref={dialog} className="modal panel glass-dialog" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>{children}</div>
 </div>
}
