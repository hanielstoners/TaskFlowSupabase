import express from 'express'
import fs from 'fs'
import { randomUUID as uid } from 'crypto'
import { db, clean, toDb, fromRow } from './db.js'

const app = express()
app.use(express.json())

const now = () => new Date().toISOString()
const local = (dt) => new Date(dt - dt.getTimezoneOffset() * 6e4).toISOString().slice(0, 16)
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Supabase returns { data, error } instead of throwing. This unwraps it.
const must = ({ data, error }) => {
  if (error) throw error
  return data
}

function nextDeadline(iso, rec) {
  const dt = new Date(iso)
  if (rec === 'daily') dt.setDate(dt.getDate() + 1)
  if (rec === 'weekly') dt.setDate(dt.getDate() + 7)
  if (rec === 'monthly') dt.setMonth(dt.getMonth() + 1)
  return local(dt)
}

// ───────────── Storage layer (Supabase) ─────────────

async function getState() {
  const [tasks, audit, stats] = await Promise.all([
    db.from('tasks').select('*').order('created_at', { ascending: true }),
    db.from('audit').select('at, action, task').order('id', { ascending: false }).limit(100),
    db.from('stats').select('points').eq('id', 1).single(),
  ])
  return {
    tasks: must(tasks).map(fromRow),
    audit: must(audit),
    points: Number(must(stats).points),
  }
}

async function getTask(id) {
  if (!UUID.test(id)) return null
  const row = must(await db.from('tasks').select('*').eq('id', id).maybeSingle())
  return row ? fromRow(row) : null
}

const updateTask = async (id, patch) => must(await db.from('tasks').update(toDb(patch)).eq('id', id))
const addPoints = async (delta) => must(await db.rpc('add_points', { delta }))
const log = async (action, title) => must(await db.from('audit').insert({ action, task: title }))
const snapshot = (t) => {
  const { versions, ...data } = t
  return { at: now(), data }
}

// ───────────── Routes ─────────────

const route = (fn) => async (req, res) => {
  try {
    const t = req.params.id ? await getTask(req.params.id) : null
    if (req.params.id && !t) return res.status(404).json({ error: 'Task not found' })
    await fn(t, req.body || {})
    res.json(await getState())
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: e.message || 'Server error' })
  }
}

app.get('/api/state', async (_q, res) => {
  try {
    res.json(await getState())
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: e.message || 'Server error' })
  }
})

app.post('/api/tasks', route(async (_t, b) => {
  const t = { ...clean(b), id: uid(), status: 'active', createdAt: now(), earned: 0, versions: [] }
  must(await db.from('tasks').insert(toDb(t)))
  await log('Created', t.title)
}))

app.put('/api/tasks/:id', route(async (t, b) => {
  const patch = clean(b)
  await updateTask(t.id, { ...patch, versions: [...t.versions, snapshot(t)] })
  await log('Edited', patch.title ?? t.title)
}))

app.delete('/api/tasks/:id', route(async (t) => {
  must(await db.from('tasks').delete().eq('id', t.id))
  await log('Deleted', t.title)
}))

app.post('/api/tasks/:id/complete', route(async (t) => {
  const overdue = t.deadline && new Date(t.deadline) < new Date()
  const earned = overdue ? 0.5 : 1 // 1 point on time, half a point if overdue

  // Only succeeds if the task is still active, so a double-click can't award points twice.
  const claimed = must(
    await db
      .from('tasks')
      .update(toDb({ status: 'completed', completedAt: now(), earned, versions: [...t.versions, snapshot(t)] }))
      .eq('id', t.id)
      .eq('status', 'active')
      .select('id'),
  )
  if (!claimed.length) return

  await addPoints(earned)
  await log(`Completed (+${earned} points)`, t.title)

  if (t.recurrence && t.recurrence !== 'none' && t.deadline) {
    const next = {
      ...clean(t),
      deadline: nextDeadline(t.deadline, t.recurrence),
      items: (t.items || []).map((i) => ({ ...i, done: false })),
      id: uid(), status: 'active', createdAt: now(), earned: 0, versions: [],
    }
    must(await db.from('tasks').insert(toDb(next)))
  }
}))

app.post('/api/tasks/:id/abort', route(async (t) => {
  await updateTask(t.id, { status: 'aborted', versions: [...t.versions, snapshot(t)] })
  await log('Aborted', t.title)
}))

app.post('/api/tasks/:id/undo', route(async (t) => {
  const versions = [...t.versions]
  const v = versions.pop()
  if (!v) return
  const prev = v.data
  await updateTask(t.id, {
    ...clean(prev),
    status: prev.status,
    earned: prev.earned ?? 0,
    completedAt: prev.completedAt ?? null,
    versions,
  })
  if (t.earned) await addPoints(-t.earned)
  await log('Undid last change', prev.title)
}))

// ───────────── Start ─────────────

export default app // Vercel imports this

// Only run as a standalone server on your own computer, not on Vercel
if (!process.env.VERCEL) {
  try {
    await getState() // fail early with a clear message if setup is incomplete
  } catch (e) {
    console.error('\nCould not read from Supabase: ' + (e.message || e))
    console.error('  - Did you run supabase/schema.sql in the Supabase SQL Editor?')
    console.error('  - Are SUPABASE_URL and SUPABASE_SECRET_KEY in .env correct?\n')
    process.exit(1)
  }

  if (fs.existsSync('dist')) app.use(express.static('dist'))
  app.listen(3001, () => console.log('TaskFlow API running on http://localhost:3001 (Supabase)'))
}