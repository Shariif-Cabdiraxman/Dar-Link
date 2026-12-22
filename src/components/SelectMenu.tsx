import {useEffect,useRef,useState} from 'react'
import {Icon} from '../lib/icons'
type Option={value:string;label:string}
export function SelectMenu({label,value,options,onChange,icon,searchable=false}:{label:string;value:string;options:Option[];onChange:(v:string)=>void;icon?:string;searchable?:boolean}){
 const [open,setOpen]=useState(false),[search,setSearch]=useState(''),ref=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null)
 useEffect(()=>{if(!open)return;const outside=(e:MouseEvent)=>{if(!ref.current?.contains(e.target as Node))setOpen(false)};document.addEventListener('mousedown',outside);return()=>document.removeEventListener('mousedown',outside)},[open])
 const close=()=>{setOpen(false);setSearch('');trigger.current?.focus()}
 return <div className="select-menu" ref={ref} onKeyDown={e=>{
  if(e.key==='Escape'){e.preventDefault();close()}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(!open){setOpen(true);requestAnimationFrame(()=>ref.current?.querySelector<HTMLButtonElement>('[role=option]')?.focus());return}
   const opts=Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('[role=option]')??[]),i=opts.indexOf(document.activeElement as HTMLButtonElement);opts[(i+(e.key==='ArrowDown'?1:-1)+opts.length)%opts.length]?.focus()}
 }}>
 <button ref={trigger} type="button" className="select-trigger" aria-label={label} aria-expanded={open} onClick={()=>{setOpen(!open);setSearch('')}}>{icon&&<Icon name={icon} size={15}/>}<span>{options.find(x=>x.value===value)?.label??label}</span><Icon name="down" size={14}/></button>
 {open&&<div className="select-pop" role="listbox" aria-label={label}>
 {searchable&&<div className="select-search"><Icon name="search" size={15}/><input autoFocus placeholder="Search options…" value={search} onChange={e=>setSearch(e.target.value)}/></div>}
 <div className="select-options">{options.filter(o=>o.label.toLowerCase().includes(search.toLowerCase())).slice(0,100).map(o=><button type="button" role="option" aria-selected={o.value===value} key={o.value} className={o.value===value?'selected':''} onClick={()=>{onChange(o.value);close()}}>{o.label}{o.value===value&&<Icon name="check" size={15}/>}</button>)}
 {searchable&&options.filter(o=>o.label.toLowerCase().includes(search.toLowerCase())).length>100&&<p className="select-empty">Type to narrow the results</p>}
 {!options.some(o=>o.label.toLowerCase().includes(search.toLowerCase()))&&<p className="select-empty">No matching options</p>}</div></div>}
 </div>
}
export function FormSelect({name,options,defaultValue,searchable=false}:{name:string;options:Option[];defaultValue?:string;searchable?:boolean}){
 const [value,setValue]=useState(defaultValue??options[0]?.value??'')
 return <><input type="hidden" name={name} value={value}/><SelectMenu label={name} value={value} options={options} onChange={setValue} searchable={searchable}/></>
}
