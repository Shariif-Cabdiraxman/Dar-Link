export type Role='Doctor'|'Blood-bank staff'|'Facility admin'|'Privacy officer'|'Super admin'
export type Action='records'|'register'|'bloodRequest'|'bloodManage'|'admin'|'audit'|'emergency'
export const roles:Role[]=['Doctor','Blood-bank staff','Facility admin','Privacy officer','Super admin']
export function can(role:Role,action:Action,verified=true):boolean {
 if(role==='Super admin')return true
 const allowed:Record<Exclude<Role,'Super admin'>,Action[]>={'Doctor':['records','register','bloodRequest','emergency'],'Blood-bank staff':['bloodRequest','bloodManage'],'Facility admin':['admin'],'Privacy officer':['audit']}
 return (role!=='Doctor'||verified)&&allowed[role].includes(action)
}
export type Portal='records'|'blood'|'administration'
export const portalInfo:Record<Portal,{label:string;description:string;icon:string;home:string}>={
 records:{label:'Health Record',description:'Patient records and consent',icon:'users',home:'/'},
 blood:{label:'Blood Search',description:'Requests, donors and inventory',icon:'drop',home:'/blood/home'},
 administration:{label:'Administration',description:'Staff, licences and audit',icon:'shield',home:'/admin/home'}
}
export function portalsFor(role:Role):Portal[]{
 if(role==='Super admin')return ['records','blood','administration']
 if(role==='Doctor')return ['records','blood']
 if(role==='Blood-bank staff')return ['blood']
 return ['administration']
}
export function defaultPortal(role:Role):Portal{return portalsFor(role)[0]}
export function portalFor(path:string,role:Role):Portal{
 if(path.startsWith('/blood/')||/\/views\/(open|urgent|matching|fulfilled)-requests|\/views\/(donor|available-stock|expiring-stock|expired-stock)/.test(path))return 'blood'
 if(path.startsWith('/admin/'))return 'administration'
 if(path==='/')return defaultPortal(role)
 return 'records'
}
