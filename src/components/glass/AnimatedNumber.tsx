import {useEffect,useRef,useState} from 'react'
export function AnimatedNumber({value}:{value:number}){
 const [shown,setShown]=useState(value),current=useRef(value)
 useEffect(()=>{
  if(!Number.isFinite(value))return
  const from=current.current
  if(from===value)return
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){current.current=value;setShown(value);return}
  let frame=0,start:number|undefined
  const tick=(time:number)=>{
   if(start===undefined)start=time
   const progress=Math.min(1,(time-start)/300),eased=1-Math.pow(1-progress,3)
   const n=from+(value-from)*eased
   current.current=n;setShown(n)
   if(progress<1)frame=requestAnimationFrame(tick)
   else current.current=value
  }
  frame=requestAnimationFrame(tick)
  return()=>cancelAnimationFrame(frame)
 },[value])
 return <><span aria-hidden="true">{Math.round(shown).toLocaleString()}</span><span className="sr-only">{value.toLocaleString()}</span></>
}
