import {useMemo,useState} from 'react'
import type {Patient} from '../features/record/schemas'
import {facilities,dayOffset,demoDate} from '../services/mock/api'
export const palette=['#18c5a4','#8178e7','#e6b522','#e95778','#39b8c9','#aa72e2','#e97c49','#58ad69']
const short=(s:string)=>new Date(s+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})
const pt=(r:number,a:number)=>[180+r*Math.cos(a*Math.PI/180),180+r*Math.sin(a*Math.PI/180)]
function arc(r:number,a:number,b:number){const [x,y]=pt(r,a),[u,v]=pt(r,b);return 'M '+x+' '+y+' A '+r+' '+r+' 0 '+(b-a>180?1:0)+' 1 '+u+' '+v}
type Props={patients:Patient[];period:number;sources:Set<string>;previous:boolean;pace:boolean;consent:boolean;onSelect:(from:string,to:string)=>void}
export function ActivityDial({patients,period,sources,previous,pace,consent,onSelect}:Props){
 const [hover,setHover]=useState<number|null>(null),[locked,setLocked]=useState<number|null>(null)
 const bins=Math.min(period,30),step=period/bins
 const data=useMemo(()=>{
  const result=Array.from({length:bins},(_,i)=>({from:dayOffset(-period+1+i*step),to:dayOffset(-period+(i+1)*step),counts:facilities.map(()=>0),prev:0}))
  const start=dayOffset(-period+1),prior=dayOffset(-period*2+1),priorEnd=dayOffset(-period)
  for(const p of patients){if(!sources.has(p.facility)||consent&&!p.consent)continue
   if(p.updated>=start&&p.updated<=demoDate){const i=Math.min(bins-1,Math.floor((Date.parse(p.updated)-Date.parse(start))/86400000/step));const f=facilities.indexOf(p.facility);if(i>=0&&f>=0)result[i].counts[f]++}
   else if(p.updated>=prior&&p.updated<=priorEnd){const i=Math.min(bins-1,Math.floor((Date.parse(p.updated)-Date.parse(prior))/86400000/step));if(i>=0)result[i].prev++}
  }
  return result
 },[patients,period,bins,step,sources,consent])
 const totals=data.map(d=>d.counts.reduce((a,b)=>a+b,0)),total=totals.reduce((a,b)=>a+b,0),prev=data.reduce((a,b)=>a+b.prev,0),max=Math.max(1,...totals,...(previous?data.map(d=>d.prev):[]))
 const priorTotal=data.reduce((a,d)=>a+d.prev,0)
 const byFacility=facilities.map((_,i)=>data.reduce((a,d)=>a+d.counts[i],0))
 const focus=hover??locked,chosen=focus===null?null:data[focus]
 let offset=0
 return <div className="dial-interactive" tabIndex={0} role="group" aria-label="Record activity dial. Use arrow keys to explore days and Enter to open records."
 onMouseLeave={()=>setHover(null)} onKeyDown={e=>{if(['ArrowRight','ArrowLeft','Home','End','Enter'].includes(e.key)){e.preventDefault();if(e.key==='Enter'&&chosen){onSelect(chosen.from,chosen.to);return}const next=e.key==='Home'?0:e.key==='End'?bins-1:((focus??-1)+(e.key==='ArrowLeft'?-1:1)+bins)%bins;setLocked(next);setHover(null)}}}>
 <svg className="radial" viewBox="0 0 360 360" aria-hidden="true">
 <defs><pattern id="dialdots" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".55" fill="var(--dial-dots,#626262)"/></pattern></defs>
 <circle cx="180" cy="180" r="138" fill="url(#dialdots)" opacity=".4"/>
 {[68,99,139,158].map(r=><circle key={r} cx="180" cy="180" r={r} fill="none" stroke="var(--line)" strokeWidth="1"/>)}
 {byFacility.map((n,i)=>{if(!n||!total)return null;const start=-90+offset/total*360;offset+=n;const end=-90+offset/total*360;return <path key={i} d={arc(158,start+1,Math.min(start+359.8,end-1))} fill="none" stroke={palette[i]} strokeWidth="5" strokeLinecap="round"/>})}
 {pace&&<circle cx="180" cy="180" r={78+52*Math.min(1,(priorTotal/bins)/max)} fill="none" stroke="#a2a2a2" strokeDasharray="3 5" opacity=".55"/>}
 {data.map((d,i)=>{const a=-90+(i+.5)*360/bins;let radius=78;const [x,y]=pt(78,a),[u,v]=pt(130,a);return <g key={i}>
 <line x1={x} y1={y} x2={u} y2={v} stroke={focus===i?'var(--dial-focus,#777)':'var(--dial-track,#303030)'} strokeWidth={bins>10?9:15} strokeLinecap="round"/>
 {previous&&d.prev>0&&(()=>{const [x1,y1]=pt(78,a),[x2,y2]=pt(78+52*d.prev/max,a);return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--dial-prior,#777)" strokeWidth={bins>10?12:19} strokeLinecap="round" opacity=".55"/>})()}
 {d.counts.map((n,j)=>{if(!n)return null;const end=radius+52*n/max;const [x1,y1]=pt(radius,a),[x2,y2]=pt(end,a);radius=end;return <line key={j} x1={x1} y1={y1} x2={x2} y2={y2} stroke={palette[j]} strokeWidth={bins>10?8:14} strokeLinecap="butt"/>})}
 <path d={'M180 180 L'+pt(151,a-180/bins).join(' ')+' A151 151 0 0 1 '+pt(151,a+180/bins).join(' ')+' Z'} fill="transparent" className="dial-hit" onMouseEnter={()=>setHover(i)} onClick={()=>setLocked(locked===i?null:i)} />
 </g>})}
 <g textAnchor="middle" fill="currentColor"><text x="180" y="154" fontSize="12" opacity=".65">{chosen?short(chosen.from):'Record activity'}</text><text x="180" y="184" fontSize="28" fontWeight="700">{chosen?totals[focus!]:total}</text><text x="180" y="204" fontSize="11" opacity=".7">{chosen?'Records in period':(previous?prev+' previous period':'Selected facilities')}</text>
 {chosen&&<text x="180" y="224" fontSize="10" fill="var(--primary)">Click slice to pin</text>}</g>
 <g fill="var(--muted)" fontSize="10"><text x="185" y="13">{short(data[0].from)}</text><text x="4" y="177">{short(data[Math.floor(bins*.75)].from)}</text><text x="333" y="185">{short(data[Math.floor(bins*.25)].from)}</text></g>
 </svg>
 {hover!==null&&<div className="dial-tooltip"><strong>{short(data[hover].from)}</strong><span>{totals[hover]} records</span>{data[hover].counts.map((n,i)=>n>0&&<span key={i}><i style={{background:palette[i]}}/>{facilities[i].replace(' Hospital','')} · {n}</span>)}</div>}
 {locked!==null&&<button className="dial-open" onClick={()=>onSelect(data[locked].from,data[locked].to)}>View {totals[locked]} records →</button>}
 </div>
}
