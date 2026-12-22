import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {readFileSync} from 'node:fs'
const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'})
try {
 const {recordApi,bloodApi,donors,stock,facilities}=await server.ssrLoadModule('/src/services/mock/api.ts')
 const patients=await recordApi.list(),requests=await bloodApi.requests()
 test('fictional fixtures are large and internally linked',()=>{
  assert.equal(patients.length,1800)
  assert.equal(new Set(patients.map(p=>p.id)).size,patients.length)
  assert.equal(facilities.length,8)
  assert.equal(donors.length,720)
  assert.equal(stock.length,240)
  assert.equal(requests.length,420)
  const ids=new Set(patients.map(p=>p.id))
  assert.ok(requests.every(r=>ids.has(r.patientId)))
  assert.ok(patients.every(p=>facilities.includes(p.facility)))
 })
 test('request transitions reject skipped states',async()=>{
  await assert.rejects(()=>bloodApi.transition(requests[0].id,'fulfilled'),/Invalid transition/)
 })
 test('public indicators contain dated numeric observations',()=>{
  const data=JSON.parse(readFileSync(new URL('../src/services/world-bank.json',import.meta.url),'utf8'))
  assert.ok(data.length>=4)
  for(const series of data){assert.ok(series.code&&series.name);assert.ok(series.values.every(v=>Number.isFinite(v.value)&&Number.isInteger(v.year)))}
 })
} finally {await server.close()}
