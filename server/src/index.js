import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool, initDb } from './db.js';
import { requireAuth } from './auth.js';
import { duplicateSlotMessage, isValidISODate, validateReading } from './validation.js';

const app = express();
const PORT = process.env.PORT || 4000;
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json());
const issueToken = (user) => jwt.sign({ id: user.id, name: user.name, email: user.email }, process.env.JWT_SECRET, { expiresIn: '7d' });
const cleanUser = ({ id, name, email }) => ({ id, name, email });

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.get('/api/chat/status', requireAuth, (_req, res) => {
  res.json({ aiEnabled: Boolean(process.env.OPENAI_API_KEY) });
});
app.post('/api/chat', requireAuth, async (req, res) => {
  const message = req.body?.message;
  if (typeof message !== 'string' || !message.trim())
    return res.status(400).json({ error: 'Write a message first.' });
  if (message.length > 1000)
    return res.status(400).json({ error: 'Keep messages under 1,000 characters.' });

  if (!process.env.OPENAI_API_KEY) {
    const text = message.toLowerCase();
    let reply = 'I’m in preview mode. I can explain how to use Sweety, but a generated AI reply needs an OpenAI API key in the server .env file.';
    if (/report|month|average|highest|lowest/.test(text))
      reply = 'Open Reports and choose a date. Sweety shows the selected day, month-to-date through that day, and the full previous calendar month. The average is rounded to one decimal place.';
    else if (/add|log|record|reading|edit|delete|slot/.test(text))
      reply = 'Open Readings to browse and filter your history, or choose Add a reading. Pick a date, one of the four time slots, and a whole-number value from 40 to 600 mg/dl. You can edit or delete a saved check-in from the list.';
    else if (/settings|theme|color|appearance/.test(text))
      reply = 'Open Settings to view your account details and choose a Sage, Lavender, or Peach color theme. The display preference is saved in this browser.';
    else if (/glucose|blood sugar|medical|treatment|insulin|dose|mg\/dl/.test(text))
      reply = 'I can’t interpret glucose readings or recommend treatment. Please contact your healthcare professional for guidance about your readings or care plan.';
    return res.json({ reply, mode: 'preview' });
  }

  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-6.3-astra',
        store: false,
        instructions: 'You are Sweety Companion, a friendly guide to the Sweety glucose-tracking app. Answer questions about app navigation, reading entry, settings, and how the app calculates reports. Do not diagnose, interpret glucose readings, recommend medication, dosing, diet changes, or treatment. If asked for medical guidance, politely say you cannot provide it and suggest the user contact their healthcare professional. Keep answers concise, warm, and practical.',
        input: message,
        max_output_tokens: 240,
      }),
    });
    const payload = await response.json();
    if (!response.ok) {
      console.error('AI provider request failed with status', response.status);
      return res.status(502).json({ error: 'The AI companion could not respond. Try again or use preview mode.' });
    }
    const reply = (payload.output || []).flatMap((item) => item.content || [])
      .filter((item) => item.type === 'output_text')
      .map((item) => item.text)
      .join('\n')
      .trim();
    if (!reply) return res.status(502).json({ error: 'The AI companion returned an empty reply. Please try again.' });
    res.json({ reply, mode: 'ai' });
  } catch (error) {
    console.error('AI provider request failed:', error.message);
    res.status(502).json({ error: 'The AI companion is unavailable right now. Please try again.' });
  }
});
app.post('/api/auth/register', async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    if (typeof name !== 'string' || !name.trim() || typeof email !== 'string' || !/^\S+@\S+\.\S+$/.test(email) || typeof password !== 'string' || password.length < 8)
      return res.status(400).json({ error: 'Enter your name, a valid email, and a password with at least 8 characters.' });
    const hash = await bcrypt.hash(password, 12);
    const { rows } = await pool.query('INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) RETURNING id,name,email', [name.trim(), email.trim().toLowerCase(), hash]);
    res.status(201).json({ token: issueToken(rows[0]), user: rows[0] });
  } catch (e) { if (e.code === '23505') return res.status(409).json({ error: 'An account with this email already exists.' }); next(e); }
});
app.post('/api/auth/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const { rows } = await pool.query('SELECT id,name,email,password_hash FROM users WHERE email=$1', [normalizedEmail]);
    if (!rows[0] || !await bcrypt.compare(password || '', rows[0].password_hash)) return res.status(401).json({ error: 'Email or password is incorrect.' });
    res.json({ token: issueToken(rows[0]), user: cleanUser(rows[0]) });
  } catch (e) { next(e); }
});

app.get('/api/readings', requireAuth, async (req, res, next) => {
  try {
    const { from, to } = req.query;
    if ((from && !isValidISODate(from)) || (to && !isValidISODate(to)) || (from && to && from > to))
      return res.status(400).json({ error: 'Choose a valid date range.' });
    const { rows } = await pool.query(`SELECT id, reading_date::text AS date, slot, value FROM readings WHERE user_id=$1 AND ($2::date IS NULL OR reading_date >= $2) AND ($3::date IS NULL OR reading_date <= $3) ORDER BY reading_date DESC, slot`, [req.user.id, from || null, to || null]);
    res.json(rows);
  } catch (e) { next(e); }
});
app.post('/api/readings', requireAuth, async (req, res, next) => {
  try {
    const { date, slot, value } = req.body;
    const validationError = validateReading(req.body);
    if (validationError) return res.status(400).json({ error: validationError });
    const { rows: existing } = await pool.query('SELECT 1 FROM readings WHERE user_id=$1 AND reading_date=$2 AND slot=$3', [req.user.id, date, slot]);
    if (existing.length) return res.status(409).json({ error: duplicateSlotMessage(slot) });
    const { rows: count } = await pool.query('SELECT count(*)::int AS n FROM readings WHERE user_id=$1 AND reading_date=$2', [req.user.id, date]);
    if (count[0].n >= 4) return res.status(409).json({ error: 'You can add only 4 readings per day.' });
    const { rows } = await pool.query('INSERT INTO readings(user_id,reading_date,slot,value) VALUES($1,$2,$3,$4) RETURNING id, reading_date::text AS date, slot, value', [req.user.id,date,slot,Number(value)]);
    res.status(201).json(rows[0]);
  } catch (e) { if (e.code === '23505') return res.status(409).json({ error: duplicateSlotMessage(req.body.slot) }); next(e); }
});
app.put('/api/readings/:id', requireAuth, async (req, res, next) => {
  try {
    const { date, slot, value } = req.body;
    const validationError = validateReading(req.body);
    if (validationError) return res.status(400).json({ error: validationError });
    const { rows: existing } = await pool.query('SELECT 1 FROM readings WHERE user_id=$1 AND reading_date=$2 AND slot=$3 AND id<>$4', [req.user.id, date, slot, req.params.id]);
    if (existing.length) return res.status(409).json({ error: duplicateSlotMessage(slot) });
    const { rows: count } = await pool.query('SELECT count(*)::int AS n FROM readings WHERE user_id=$1 AND reading_date=$2 AND id<>$3', [req.user.id,date,req.params.id]);
    if (count[0].n >= 4) return res.status(409).json({ error: 'You can add only 4 readings per day.' });
    const { rows } = await pool.query('UPDATE readings SET reading_date=$1,slot=$2,value=$3 WHERE id=$4 AND user_id=$5 RETURNING id,reading_date::text AS date,slot,value', [date,slot,Number(value),req.params.id,req.user.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Reading not found.' });
    res.json(rows[0]);
  } catch(e) { if(e.code==='23505') return res.status(409).json({ error:duplicateSlotMessage(req.body.slot) }); next(e); }
});
app.delete('/api/readings/:id', requireAuth, async (req,res,next) => {
  try { const result=await pool.query('DELETE FROM readings WHERE id=$1 AND user_id=$2',[req.params.id,req.user.id]); if(!result.rowCount) return res.status(404).json({error:'Reading not found.'}); res.status(204).end(); } catch(e){next(e);}
});
app.get('/api/reports', requireAuth, async (req,res,next) => {
  try {
    const selected = req.query.date || new Date().toISOString().slice(0,10);
    if (!isValidISODate(selected)) return res.status(400).json({error:'Choose a valid date.'});
    const d=new Date(`${selected}T12:00:00Z`), iso=(x)=>x.toISOString().slice(0,10);
    const monthStart=iso(new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1)));
    const previousEnd=iso(new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),0)));
    const previousStart=iso(new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()-1,1)));
    const { rows }=await pool.query(`SELECT reading_date::text AS date,slot,value FROM readings WHERE user_id=$1 AND ((reading_date=$2) OR (reading_date >= $3 AND reading_date <= $2) OR (reading_date >= $4 AND reading_date <= $5)) ORDER BY reading_date,slot`,[req.user.id,selected,monthStart,previousStart,previousEnd]);
    const summarize=(list,from,to)=>{const values=list.map(r=>r.value); return {from,to,count:values.length,highest:values.length?Math.max(...values):null,lowest:values.length?Math.min(...values):null,average:values.length?Math.round(values.reduce((a,b)=>a+b,0)/values.length*10)/10:null};};
    const daily=rows.filter(r=>r.date===selected), mtd=rows.filter(r=>r.date>=monthStart&&r.date<=selected), monthly=rows.filter(r=>r.date>=previousStart&&r.date<=previousEnd);
    res.json({selected,daily:{...summarize(daily,selected,selected),readings:daily},monthToDate:summarize(mtd,monthStart,selected),monthly:summarize(monthly,previousStart,previousEnd)});
  } catch(e){next(e);}
});
app.use((err,_req,res,_next)=>{ console.error(err); res.status(500).json({error:'Something went wrong. Please try again.'}); });
initDb().then(()=>app.listen(PORT,()=>console.log(`Sweety API listening on ${PORT}`))).catch(err=>{console.error('Database setup failed:',err);process.exit(1);});
