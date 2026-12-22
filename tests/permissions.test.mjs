import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'})
try {
 const {can,portalsFor,portalFor}=await server.ssrLoadModule('/src/lib/permissions.ts')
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
 test('super admin can access every portal and action',()=>{
  for(const a of ['records','register','bloodRequest','bloodManage','admin','audit','emergency'])assert.equal(can('Super admin',a),true)
  assert.equal(portalsFor('Super admin').length,3)
  assert.deepEqual(portalsFor('Blood-bank staff'),['blood'])
  assert.equal(portalFor('/views/expiring-stock','Super admin'),'blood')
 })
} finally {await server.close()}
