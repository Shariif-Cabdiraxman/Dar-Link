import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const source=readFileSync(new URL('../src/lib/permissions.ts',import.meta.url),'utf8')
const js=source.replace(/^export type .*$/gm,'').replace('(role:Role,action:Action,verified=true):boolean','(role,action,verified=true)').replace(':Record<Role,Action[]>','')
const {can}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'))
test('doctor access requires verification',()=>{
 assert.equal(can('Doctor','records',true),true)
 assert.equal(can('Doctor','records',false),false)
 assert.equal(can('Doctor','admin'),false)
})
test('staff permissions remain separated',()=>{
 assert.equal(can('Blood-bank staff','bloodManage'),true)
 assert.equal(can('Blood-bank staff','records'),false)
 assert.equal(can('Facility admin','admin'),true)
 assert.equal(can('Facility admin','records'),false)
 assert.equal(can('Privacy officer','audit'),true)
 assert.equal(can('Privacy officer','bloodManage'),false)
})
