import { openDatabase, roles, hashPassword } from '../server/db.mjs'
import { resolve } from 'node:path'
import { z } from 'zod'
const [email,role,name]=process.argv.slice(2)
const password=process.env.NEW_USER_PASSWORD
if(!z.string().email().safeParse(email).success||!roles.includes(role)||!name||!password||password.length<12)
  throw Error('Usage: NEW_USER_PASSWORD=<12+ characters> node scripts/create-user.mjs email role name')
const db=openDatabase(resolve(process.env.DATABASE_PATH??'.data/dar-link.sqlite'))
try {
  db.prepare('INSERT INTO users(email,name,role,password_hash,verified) VALUES(?,?,?,?,?)')
    .run(email.toLowerCase(),name,role,hashPassword(password),role==='Doctor'?0:1)
  console.log('Account created. Doctor verification must be completed by an authorized operator.')
} finally {db.close()}
