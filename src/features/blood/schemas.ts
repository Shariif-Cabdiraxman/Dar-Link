import { z } from 'zod'
export const requestSchema=z.object({id:z.string(),patientId:z.string(),group:z.string(),component:z.string(),units:z.number().int().positive(),urgency:z.enum(['Routine','Urgent']),status:z.enum(['submitted','approved','matching','fulfilled','rejected','cancelled']),neededBy:z.string()})
export type BloodRequest=z.infer<typeof requestSchema>
export interface BloodApi { requests():Promise<BloodRequest[]>; create(r:BloodRequest):Promise<BloodRequest>; transition(id:string,status:BloodRequest['status']):Promise<void> }
