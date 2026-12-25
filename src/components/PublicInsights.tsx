import {useState} from 'react'
import indicators from '../services/world-bank.json'
import {SelectMenu} from './SelectMenu'
import {SegmentedControl} from './glass/SegmentedControl'
export function PublicInsights(){
 const [code,setCode]=useState(indicators[0].code),[range,setRange]=useState(25),[focus,setFocus]=useState<number|null>(null)
 const series=indicators.find(x=>x.code===code)!,values=series.values.slice(-range),lo=Math.min(...values.map(x=>x.value)),hi=Math.max(...values.map(x=>x.value)),span=hi-lo||1
 const pts=values.map((v,i)=>({x:45+i*670/Math.max(1,values.length-1),y:220-(v.value-lo)/span*180,...v})),chosen=pts[focus??pts.length-1]??pts[pts.length-1]
 const format=(n:number)=>n.toLocaleString('en',{maximumFractionDigits:2})
 return <div className="public-insights"><div className="ref-panel"><div className="ref-panel-head"><div><h2>Public health indicators</h2><p>Somalia · World Bank national estimates</p></div><a href="https://data.worldbank.org/country/so" target="_blank" rel="noreferrer">World Bank ↗</a></div>
 <div className="public-controls"><label>Indicator<SelectMenu label="Indicator" value={code} onChange={v=>{setCode(v);setFocus(null)}} options={indicators.map(x=>({value:x.code,label:x.name}))} searchable/></label><div className="control-field"><span>History</span><SegmentedControl label="History" value={String(range)} onChange={v=>{setRange(Number(v));setFocus(null)}} options={[{value:'5',label:'5'},{value:'10',label:'10'},{value:'25',label:'All'}]}/></div></div>
 <div className="public-value"><small>{chosen.year}</small><strong>{format(chosen.value)}</strong><span>{series.name}</span></div>
 <svg viewBox="0 0 760 260" className="public-chart" role="group" tabIndex={0} aria-label="Indicator history. Use arrow keys to explore." onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();setFocus(Math.min(pts.length-1,Math.max(0,(focus??pts.length-1)+(e.key==='ArrowLeft'?-1:1))))}}}>
 {[40,85,130,175,220].map((y,i)=><g key={y}><path d={'M45 '+y+'H715'} stroke="var(--line)" strokeDasharray="3 4"/><text x="3" y={y+4} fill="var(--muted)" fontSize="10">{(hi-span*i/4).toLocaleString('en',{notation:'compact',maximumFractionDigits:1})}</text></g>)}
 <polyline points={pts.map(p=>p.x+','+p.y).join(' ')} fill="none" stroke="var(--primary)" strokeWidth="3" strokeLinejoin="round"/>
 {pts.map((p,i)=><g key={p.year} onMouseEnter={()=>setFocus(i)} onClick={()=>setFocus(i)}><circle cx={p.x} cy={p.y} r={chosen.year===p.year?6:3} fill="var(--primary)"/><rect x={p.x-12} y="20" width="24" height="220" fill="transparent"/>{(i===0||i===pts.length-1||i%5===0)&&<text x={p.x} y="244" textAnchor="middle" fill="var(--muted)" fontSize="11">{p.year}</text>}</g>)}</svg>
 <div className="ref-panel-foot">Source · World Bank World Development Indicators · {series.code}</div></div>
 <div className="ref-panel"><div className="ref-panel-head"><h2>Data values</h2></div><table><thead><tr><th>Year</th><th>Value</th></tr></thead><tbody>{[...values].reverse().map(v=><tr key={v.year} onClick={()=>setFocus(values.findIndex(x=>x.year===v.year))}><td>{v.year}</td><td>{format(v.value)}</td></tr>)}</tbody></table></div>
 <p className="public-note">National aggregate estimates for Somalia. These figures describe the country series and cannot be interpreted as Somaliland-specific facility records. Missing observations are omitted.</p>
 </div>
}
