import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { pool, initDb } from './db.js';
await initDb();
const email='demo@sweety.app';
const {rows}=await pool.query('INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) ON CONFLICT(email) DO UPDATE SET name=EXCLUDED.name RETURNING id', ['Avery Morgan',email,await bcrypt.hash('SweetyDemo26!',12)]);
const userId=rows[0].id;
await pool.query('DELETE FROM readings WHERE user_id=$1',[userId]);
const today=new Date();
const iso=(d)=>d.toISOString().slice(0,10);
for(let offset=0;offset<18;offset++){
  const day=new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth(),today.getUTCDate()-offset));
  for(let slot=0;slot<(offset===0?2:4);slot++){
    const values=[104,138,126,119];
    await pool.query('INSERT INTO readings(user_id,reading_date,slot,value) VALUES($1,$2,$3,$4)',[userId,iso(day),['Morning (fasting)','After breakfast','After lunch','After dinner'][slot],values[slot]+((offset*7+slot*3)%15)-7]);
  }
}
console.log(`Demo account ready: ${email} / SweetyDemo26!`);
await pool.end();
