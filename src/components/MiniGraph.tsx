import {useState,type KeyboardEvent,type PointerEvent} from 'react'
export type GraphPoint={label:string;value:number;detail:string;color:string;path:string}
export function MiniGraph({points,mode,label,onOpen}:{points:GraphPoint[];mode:'bars'|'line'|'segments'|'ticks';label:string;onOpen:(path:string)=>void}){
 const [hover,setHover]=useState<number|null>(null),[keyboard,setKeyboard]=useState<number|null>(null)
 const index=hover??keyboard,point=index===null?null:points[index]
 const max=Math.max(1,...points.map(p=>p.value)),total=points.reduce((n,p)=>n+p.value,0)
 const coords=points.map((p,i)=>[points.length===1?125:i*250/(points.length-1),36-p.value/max*29])
 const line=coords.reduce((d,[x,y],i)=>i===0?'M '+x+' '+y:d+' C '+((coords[i-1][0]+x)/2)+' '+coords[i-1][1]+' '+((coords[i-1][0]+x)/2)+' '+y+' '+x+' '+y,'')
 const pick=(e:PointerEvent<HTMLDivElement>)=>{const rect=e.currentTarget.getBoundingClientRect();const x=Math.min(1,Math.max(0,(e.clientX-rect.left)/rect.width));if(mode==='segments'||mode==='ticks'){let sum=0;const i=points.findIndex(p=>{sum+=p.value;return x*total<=sum});setHover(i<0?points.length-1:i)}else setHover(Math.round(x*(points.length-1)))}
 const key=(e:KeyboardEvent<HTMLDivElement>)=>{if(!['ArrowLeft','ArrowRight','Home','End','Enter',' '].includes(e.key))return;e.preventDefault();if(e.key==='Enter'||e.key===' '){if(point)onOpen(point.path);return}setHover(null);setKeyboard(e.key==='Home'?0:e.key==='End'?points.length-1:Math.min(points.length-1,Math.max(0,(index??0)+(e.key==='ArrowLeft'?-1:1))))}
 if(!points.length)return null
 return <div className={'mini-graph mini-'+mode} tabIndex={0} role="group" aria-label={label+'. Use arrow keys to explore, Enter to open.'} onPointerMove={pick} onPointerLeave={()=>setHover(null)} onFocus={()=>setKeyboard(points.length-1)} onBlur={()=>{setKeyboard(null);setHover(null)}} onKeyDown={key} onClick={()=>{if(point)onOpen(point.path)}}>
 {mode==='line'?<svg viewBox="0 0 250 40" preserveAspectRatio="none" aria-hidden="true">
 <path d="M0 24H250" stroke="var(--line)" strokeDasharray="3 4"/>
 <path d={line} className="mini-line" stroke={points[0].color} fill="none" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
 {index!==null&&coords[index]&&<><path d={'M'+coords[index][0]+' 2V39'} stroke="var(--muted)" strokeDasharray="2 3"/><circle cx={coords[index][0]} cy={coords[index][1]} r="3.5" fill={points[index].color} stroke="var(--surface)" strokeWidth="1.5"/></>}
 </svg>:mode==='ticks'?<div className="mini-ticks">{Array.from({length:32},(_,i)=>{let sum=0;const p=points.find(p=>{sum+=p.value;return (i+.5)/32*total<=sum})??points[points.length-1];return <span key={i} className={index!==null&&points[index]===p?'current':''} style={{background:p.color}}/>})}</div>:mode==='bars'?<div className="mini-bars">{points.map((p,i)=><span key={i} className={index===i?'current':''} style={{height:(10+90*p.value/max)+'%',background:p.color}}/>)}</div>:<div className="mini-segments">{points.map((p,i)=><span key={i} className={index===i?'current':''} style={{flex:p.value||.01,background:p.color}}/>)}</div>}
 {point&&<div className="mini-tooltip" role="status"><strong>{point.label}</strong><span><i style={{background:point.color}}/>{point.detail}</span><small>Open records →</small></div>}
 </div>
}
