export const facilities=['Hargeisa General Hospital','Berbera District Hospital','Borama Regional Hospital','Burao General Hospital','Erigavo Regional Hospital','Gabiley District Hospital','Las Anod General Hospital','Sheikh Health Centre']
export const demoDate=new Date().toISOString().slice(0,10)
export function dayOffset(offset:number){const d=new Date(demoDate+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10)}
