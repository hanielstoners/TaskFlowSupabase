import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'

const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env

if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  const msg = 'Missing Supabase settings: set SUPABASE_URL and SUPABASE_SECRET_KEY.'
  if (process.env.VERCEL) throw new Error(msg) // shows up in Vercel's logs
  console.error('\n' + msg)
  console.error('Copy .env.example to .env, then fill in both values.\n')
  process.exit(1)
}

// Server-side only. The secret key bypasses Row Level Security, so it must never reach the browser.
export const db = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
})

// Fields a user is allowed to set from the app. Everything else (id, status, earned,
// createdAt, completedAt, versions) is managed by the server only.
const EDITABLE = ['title', 'category', 'priority', 'deadline', 'recurrence', 'amount', 'installments', 'items']

// App uses camelCase, the database uses snake_case.
const COLUMN = { createdAt: 'created_at', completedAt: 'completed_at' }

const pick = (o, keys) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]))

// Keep only editable fields and coerce them to the column types.
export function clean(body) {
  const o = pick(body, EDITABLE)
  if ('amount' in o) o.amount = o.amount === '' || o.amount == null ? null : Number(o.amount)
  if ('installments' in o) o.installments = Math.max(1, parseInt(o.installments, 10) || 1)
  return o
}

// App object -> database row.
export const toDb = (o) =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [COLUMN[k] || k, v === undefined ? null : v]))

// Database row -> the exact object shape the frontend already expects.
export function fromRow(r) {
  const t = {
    id: r.id,
    title: r.title,
    category: r.category,
    priority: r.priority,
    deadline: r.deadline,
    recurrence: r.recurrence,
    amount: r.amount ?? '',
    installments: r.installments,
    items: r.items,
    status: r.status,
    createdAt: r.created_at,
    earned: Number(r.earned),
    versions: r.versions,
  }
  if (r.completed_at) t.completedAt = r.completed_at
  return t
}
