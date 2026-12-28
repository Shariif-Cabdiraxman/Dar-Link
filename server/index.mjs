import { openDatabase } from './db.mjs'
import { createApp } from './app.mjs'
import { resolve } from 'node:path'

const production=process.env.NODE_ENV==='production'
if(production && !process.env.APP_ORIGIN)throw Error('APP_ORIGIN must be set in production')
if(production && !process.env.APP_ORIGIN.startsWith('https://'))throw Error('Production APP_ORIGIN must use HTTPS')
if(production && process.env.SEED_DEMO==='true')throw Error('Demo seeding is disabled in production')
const db=openDatabase(resolve(process.env.DATABASE_PATH??'.data/dar-link.sqlite'),{demo:process.env.SEED_DEMO==='true'})
if(production&&db.prepare('SELECT 1 FROM migrations WHERE version=2').get())
  throw Error('Production cannot use a demo-seeded database')
const server=createApp({db,secure:production,origin:process.env.APP_ORIGIN,staticDir:process.env.STATIC_DIR?resolve(process.env.STATIC_DIR):production?resolve('dist'):undefined})
server.listen(Number(process.env.PORT??3001),process.env.HOST??'127.0.0.1',()=>console.log('Dar-Link API listening on',server.address()))
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>{db.close();process.exit(0)}))
