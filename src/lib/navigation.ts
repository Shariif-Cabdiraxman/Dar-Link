import type {Action} from './permissions'
export type View={label:string;path:string;icon:string;action?:Action;kind?:string}
export const navGroups:{label:string;icon:string;views:View[]}[]=[
 {label:'Patient records',icon:'users',views:[
 {label:'Patient registry',path:'/patients',icon:'users',action:'records'},
 {label:'Register patient',path:'/patients/new',icon:'userplus',action:'register'},
 {label:'Active consent',path:'/views/active-consent',icon:'check',action:'records',kind:'active-consent'},
 {label:'Consent required',path:'/views/consent-required',icon:'lock',action:'records',kind:'consent-required'},
 {label:'Facility directory',path:'/views/facilities',icon:'building',action:'records',kind:'facilities'},
 {label:'Recent records',path:'/views/recent',icon:'clock',action:'records',kind:'recent'},
 {label:'Duplicate review',path:'/matches',icon:'file',action:'records'}]},
 {label:'Blood requests',icon:'clipboard',views:[
 {label:'Blood overview',path:'/blood/home',icon:'grid',action:'bloodRequest'},
 {label:'All requests',path:'/blood/requests',icon:'clipboard',action:'bloodRequest'},
 {label:'New request',path:'/blood/requests/new',icon:'plus',action:'register'},
 {label:'Open requests',path:'/views/open-requests',icon:'clock',action:'bloodRequest',kind:'open-requests'},
 {label:'Urgent queue',path:'/views/urgent-requests',icon:'alert',action:'bloodRequest',kind:'urgent-requests'},
 {label:'Matching',path:'/views/matching-requests',icon:'activity',action:'bloodRequest',kind:'matching-requests'},
 {label:'Fulfilled',path:'/views/fulfilled-requests',icon:'check',action:'bloodRequest',kind:'fulfilled-requests'}]},
 {label:'Donor management',icon:'drop',views:[
 {label:'Donor registry',path:'/blood/donors',icon:'users',action:'bloodManage'},
 {label:'Review queue',path:'/views/donor-review',icon:'file',action:'bloodManage',kind:'donor-review'}]},
 {label:'Stock inventory',icon:'box',views:[
 {label:'All units',path:'/blood/stock',icon:'box',action:'bloodManage'},
 {label:'In-date units',path:'/views/available-stock',icon:'check',action:'bloodManage',kind:'available-stock'},
 {label:'Expiring soon',path:'/views/expiring-stock',icon:'clock',action:'bloodManage',kind:'expiring-stock'},
 {label:'Expired units',path:'/views/expired-stock',icon:'alert',action:'bloodManage',kind:'expired-stock'}]},
 {label:'Administration',icon:'shield',views:[
 {label:'Administration overview',path:'/admin/home',icon:'grid'},
 {label:'Staff & licences',path:'/admin/staff',icon:'shield',action:'admin'},
 {label:'Audit log',path:'/admin/audit',icon:'file',action:'audit'},
 {label:'Emergency reviews',path:'/admin/emergency-reviews',icon:'alert',action:'audit'}]},
 {label:'Analytics',icon:'activity',views:[
 {label:'Workspace overview',path:'/',icon:'grid',action:'records'},
 {label:'Public health indicators',path:'/insights/public',icon:'activity',action:'records'}]}
]
export const allViews=navGroups.flatMap(g=>g.views)
