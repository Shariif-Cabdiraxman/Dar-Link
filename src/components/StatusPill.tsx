const tones:Record<string,string>={
 active:'green',verified:'green',fulfilled:'green',recorded:'green','in date':'green',
 approved:'blue',matching:'violet','in progress':'blue',
 submitted:'amber',pending:'amber','review required':'amber',required:'amber',routine:'blue',
 urgent:'red',rejected:'red',expired:'red','consent required':'amber',
 cancelled:'neutral',reviewed:'green'
}
export function StatusPill({value}:{value:string}){
 return <span className={'status '+(tones[value.toLowerCase()]??'neutral')}><i/>{value}</span>
}
