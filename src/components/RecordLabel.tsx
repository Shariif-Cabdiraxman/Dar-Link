import {useEffect,useState} from 'react'
import {createPortal} from 'react-dom'
import QRCode from 'qrcode'
import {GlassDialog} from './glass/GlassDialog'
import './record-label.css'
export function RecordLabel({id,onClose}:{id:string;onClose:()=>void}){
 const [image,setImage]=useState(''),[error,setError]=useState('')
 useEffect(()=>{let active=true;QRCode.toDataURL(id,{width:240,margin:2}).then(url=>{if(active)setImage(url)}).catch(()=>{if(active)setError('Unable to create the label.')});return()=>{active=false}},[id])
 return <><GlassDialog label="Print record label" onClose={onClose}><h2>Record label</h2>
  <p>The code contains the record identifier only.</p>
  {image&&<img src={image} alt={'QR code for '+id} width={160} height={160}/>}
  <p>{id}</p>{error&&<p role="alert">{error}</p>}
  <div className="compare-actions"><button className="btn primary" disabled={!image} onClick={()=>window.print()}>Print label</button>
   <button className="btn secondary" onClick={onClose}>Close</button></div>
 </GlassDialog>
 {image&&createPortal(<div className="print-record-label"><img src={image} alt=""/><p>{id}</p></div>,document.body)}
 </>
}
