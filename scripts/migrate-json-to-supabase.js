// One-time import of database.json (tasks, activity log, points) into Supabase.
// Usage:  npm run migrate
import fs from 'fs'
import { db, clean, toDb } from '../db.js'

const FILE = 'database.json'
if (!fs.existsSync(FILE)) {
  console.error(`${FILE} not found. Run this from the TaskFlow folder.`)
  process.exit(1)
}
const src = JSON.parse(fs.readFileSync(FILE, 'utf8'))

const fail = (what, error) => {
  console.error(`\n${what} failed: ${error.message}`)
  console.error('Did you run supabase/schema.sql in the Supabase SQL Editor first?\n')
  process.exit(1)
}

// Refuse to import twice (it would duplicate your activity log).
for (const table of ['tasks', 'audit']) {
  const { count, error } = await db.from(table).select('*', { count: 'exact', head: true })
  if (error) fail(`Checking "${table}"`, error)
  if (count > 0) {
    console.error(`\nThe "${table}" table already has data, so nothing was imported.`)
    console.error('If you want to re-import, empty the tables in the Supabase dashboard first.\n')
    process.exit(1)
  }
}

const tasks = src.tasks.map((t) => ({
  id: t.id,
  ...toDb(clean(t)),
  status: t.status,
  earned: t.earned || 0,
  versions: t.versions || [],
  created_at: t.createdAt,
  completed_at: t.completedAt ?? null,
}))
if (tasks.length) {
  const { error } = await db.from('tasks').insert(tasks)
  if (error) fail('Importing tasks', error)
}

// database.json keeps the newest entry first; insert oldest-first so ids stay in time order.
const audit = [...src.audit].reverse().map((a) => ({ at: a.at, action: a.action, task: a.task }))
if (audit.length) {
  const { error } = await db.from('audit').insert(audit)
  if (error) fail('Importing activity log', error)
}

const { error } = await db.from('stats').update({ points: src.points || 0 }).eq('id', 1)
if (error) fail('Importing points', error)

console.log(`\nDone. Imported ${tasks.length} tasks, ${audit.length} activity entries and ${src.points || 0} points.`)
console.log('You can keep database.json as a backup, TaskFlow no longer reads it.\n')
