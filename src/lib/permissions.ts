export type Role='Doctor'|'Blood-bank staff'|'Facility admin'|'Privacy officer'
export type Action='records'|'register'|'bloodRequest'|'bloodManage'|'admin'|'audit'|'emergency'
export function can(role:Role,action:Action,verified=true):boolean {
 const allowed:Record<Role,Action[]>={'Doctor':['records','register','bloodRequest','emergency'],'Blood-bank staff':['bloodManage'],'Facility admin':['admin'],'Privacy officer':['audit']}
 return (role!=='Doctor'||verified)&&allowed[role].includes(action)
}
