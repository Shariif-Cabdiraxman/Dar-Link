import {useRef,useState,type CSSProperties,type KeyboardEvent,type PointerEvent} from 'react'

type Option<T extends string>={value:T;label:string;disabled?:boolean}
export function SegmentedControl<T extends string>({label,value,options,onChange}:{label:string;value:T;options:Option<T>[];onChange:(value:T)=>void}){
 const buttons=useRef<(HTMLButtonElement|null)[]>([])
 const drag=useRef<{x:number;left:number;width:number;pointer:number;moved:boolean}|null>(null)
 const suppressClick=useRef(false)
 const [preview,setPreview]=useState<number|null>(null)
 const index=Math.max(0,options.findIndex(o=>o.value===value))
 const move=(event:KeyboardEvent<HTMLButtonElement>,i:number)=>{
  let next=i
  if(event.key==='ArrowRight'||event.key==='ArrowDown')next=(i+1)%options.length
  else if(event.key==='ArrowLeft'||event.key==='ArrowUp')next=(i-1+options.length)%options.length
  else if(event.key==='Home')next=0
  else if(event.key==='End')next=options.length-1
  else return
  event.preventDefault()
  const direction=event.key==='ArrowLeft'||event.key==='ArrowUp'||event.key==='End'&&next<i?-1:1
  for(let n=0;n<options.length&&options[next].disabled;n++)next=(next+direction+options.length)%options.length
  if(!options[next].disabled){onChange(options[next].value);buttons.current[next]?.focus()}
 }
 const start=(e:PointerEvent<HTMLDivElement>)=>{
  if(e.button!==0)return
  const rect=e.currentTarget.getBoundingClientRect()
  drag.current={x:e.clientX,left:rect.left+5,width:rect.width-10,pointer:e.pointerId,moved:false}
  suppressClick.current=false
 }
 const track=(e:PointerEvent<HTMLDivElement>)=>{
  const d=drag.current
  if(!d||d.pointer!==e.pointerId||d.width<=0)return
  if(!d.moved&&Math.abs(e.clientX-d.x)<6)return
  if(!d.moved){d.moved=true;e.currentTarget.setPointerCapture(e.pointerId)}
  const position=Math.min(options.length-1,Math.max(0,Math.round((e.clientX-d.left)/d.width*options.length-.5)))
  if(!options[position].disabled)setPreview(position)
 }
 const finish=(e:PointerEvent<HTMLDivElement>,cancel=false)=>{
  const d=drag.current
  if(!d||d.pointer!==e.pointerId)return
  if(d.moved){
   suppressClick.current=true
   if(!cancel&&preview!==null&&!options[preview].disabled){onChange(options[preview].value);buttons.current[preview]?.focus()}
  }
  drag.current=null;setPreview(null)
 }
 return <div className={'glass-segments'+(preview!==null?' dragging':'')} role="group" aria-label={label}
  onPointerDown={start} onPointerMove={track} onPointerUp={e=>finish(e)} onPointerCancel={e=>finish(e,true)}
  style={{'--segment-count':options.length,'--segment-index':preview??index} as CSSProperties}>
  <span className="segment-indicator" aria-hidden="true"/>
  {options.map((option,i)=><button key={option.value} ref={el=>{buttons.current[i]=el}} type="button" aria-pressed={value===option.value} disabled={option.disabled} tabIndex={i===index?0:-1} onKeyDown={e=>move(e,i)} onClick={e=>{if(suppressClick.current&&e.detail!==0){suppressClick.current=false;return}onChange(option.value)}}>{option.label}</button>)}
 </div>
}
