import { z } from 'zod'
export const patientSchema=z.object({id:z.string(),name:z.string(),age:z.number(),sex:z.enum(['Female','Male']),blood:z.string(),allergies:z.string(),consent:z.boolean(),facility:z.string(),updated:z.string(),medicines:z.string(),diagnoses:z.string()})
export type Patient=z.infer<typeof patientSchema>
export interface RecordApi { list():Promise<Patient[]>; get(id:string):Promise<Patient>; register(p:Patient):Promise<Patient>; consent(id:string,value:boolean):Promise<Patient>; emergency(id:string,reason:string):Promise<void> }
