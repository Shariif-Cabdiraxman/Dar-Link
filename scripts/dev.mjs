import { spawn } from 'node:child_process'
const children=[
  spawn(process.execPath,['server/index.mjs'],{stdio:'inherit',env:{...process.env,SEED_DEMO:'true',DATABASE_PATH:process.env.DATABASE_PATH??'.data/dev.sqlite',PORT:process.env.DAR_API_PORT??'3001',HOST:'127.0.0.1'}}),
  spawn(process.execPath,['node_modules/vite/bin/vite.js',...process.argv.slice(2)],{stdio:'inherit',env:{...process.env,VITE_DEMO_ACCOUNTS:'true'}})
]
let stopping=false
function stop(code=0){if(stopping)return;stopping=true;for(const child of children)child.kill();process.exitCode=code}
for(const child of children){child.on('exit',code=>stop(code??1));child.on('error',()=>stop(1))}
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>stop())
