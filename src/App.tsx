import { useEffect, useState } from 'react'
import {
  ThemeProvider, createTheme, CssBaseline, Box, Container, Typography, Button, Tabs, Tab, Chip, Stack,
  TextField, MenuItem, Dialog, DialogTitle, DialogContent, DialogActions, Checkbox, FormControlLabel,
  LinearProgress, ToggleButton, ToggleButtonGroup, Snackbar, Paper, Tooltip,
} from '@mui/material'

const theme = createTheme({
  palette: { primary: { main: '#000' }, background: { default: '#f4f4f4' } },
  shape: { borderRadius: 14 },
  typography: { fontFamily: '"Poppins","Segoe UI",Roboto,sans-serif', button: { textTransform: 'none', fontWeight: 600 } },
  components: { MuiButton: { styleOverrides: { root: { minHeight: 44 } } } },
})

const RANK = { high: 0, medium: 1, low: 2 }
const CATS = ['General', 'Payment', 'Grocery', 'Attendance']
const peso = (n) => '₱' + Number(n).toLocaleString('en-PH', { maximumFractionDigits: 2 })
const blank = { title: '', category: 'General', priority: 'medium', deadline: '', recurrence: 'none', amount: '', installments: 1, itemsText: '' }

async function api(path, method = 'GET', body?) {
  const r = await fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  return r.json()
}

function warn(t, now) {
  if (t.status !== 'active' || !t.deadline) return null
  const h = (new Date(t.deadline).getTime() - now.getTime()) / 36e5
  if (h < 0) return { text: 'Overdue', color: 'error' }
  if (h < 24) return { text: 'Due within 24 hours', color: 'warning' }
  return null
}

export default function App() {
  const [data, setData] = useState({ tasks: [], audit: [], points: 0 })
  const [tab, setTab] = useState('active')
  const [sort, setSort] = useState('entry')
  const [form, setForm] = useState(null)
  const [msg, setMsg] = useState('')
  const [now, setNow] = useState(new Date())
  const [showLog, setShowLog] = useState(false)

  useEffect(() => { api('/state').then(setData); const i = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(i) }, [])
  const run = async (path, method, body, ok) => { setData(await api(path, method, body)); if (ok) setMsg(ok) }

  const upcoming = data.tasks.filter((t) => t.status === 'active' && t.deadline && (new Date(t.deadline).getTime() - now.getTime()) / 36e5 < 168)
  const late = upcoming.filter((t) => new Date(t.deadline) < now).length
  const soon = upcoming.length - late
  const list = (tab === 'upcoming' ? upcoming : data.tasks.filter((t) => t.status === tab)).sort((a, b) =>
    tab === 'upcoming' ? a.deadline.localeCompare(b.deadline) : sort === 'priority' ? RANK[a.priority] - RANK[b.priority] || a.createdAt.localeCompare(b.createdAt) : a.createdAt.localeCompare(b.createdAt))
  const count = (s) => data.tasks.filter((t) => t.status === s).length

  const save = async () => {
    const { itemsText, ...rest } = form
    const old = form.id ? data.tasks.find((t) => t.id === form.id) : null
    const items = itemsText.split('\n').map((s) => s.trim()).filter(Boolean).map((text) => ({ text, done: old?.items?.find((i) => i.text === text)?.done || false }))
    const body = { ...rest, items }
    await run(form.id ? `/tasks/${form.id}` : '/tasks', form.id ? 'PUT' : 'POST', body, form.id ? 'Changes saved' : 'Task added')
    setForm(null)
  }
  const toggleItem = (t, idx) => run(`/tasks/${t.id}`, 'PUT', { items: t.items.map((i, n) => (n === idx ? { ...i, done: !i.done } : i)) })
  const ask = (q, fn) => window.confirm(q) && fn()
  const valid = form && form.title.trim() && (form.category !== 'Payment' || (Number(form.amount) > 0 && Number(form.installments) >= 1))

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box component="header" sx={{ bgcolor: '#000', color: '#fff', pt: 3, pb: 9, borderRadius: '0 0 44px 44px' }}>
        <Container maxWidth="md">
          <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={2}>
            <Box>
              <Typography variant="h4" fontWeight={600}>[ ] taskflow</Typography>
              <Typography sx={{ opacity: .85 }} aria-live="off">{now.toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} · {now.toLocaleTimeString('en-PH')}</Typography>
            </Box>
            <Box sx={{ width: 96, height: 96, borderRadius: '50%', border: '4px solid #fff', display: 'grid', placeItems: 'center', textAlign: 'center' }}>
              <Box><Typography variant="h5" fontWeight={700} lineHeight={1}>{data.points}</Typography><Typography variant="caption">points</Typography></Box>
            </Box>
          </Stack>
        </Container>
      </Box>

      <Container maxWidth="md" sx={{ mt: -5, pb: 8 }}>
        <Paper elevation={3} sx={{ p: 2, mb: 3 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} gap={2} justifyContent="space-between" alignItems={{ sm: 'center' }}>
            <Tooltip title="Create a new task" arrow><Button variant="contained" size="large" onClick={() => setForm(blank)}>+ Add a task</Button></Tooltip>
            {tab === 'upcoming' && <Typography variant="body2">Sorted by soonest due date</Typography>}
            <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap" sx={{ display: tab === 'upcoming' ? 'none' : 'flex' }}>
              <Typography variant="body2">Sort by:</Typography>
              <ToggleButtonGroup exclusive size="small" value={sort} onChange={(_, v) => v && setSort(v)} aria-label="Sort tasks">
                <ToggleButton value="entry" title="Show the oldest tasks first">Date added</ToggleButton>
                <ToggleButton value="priority" title="Show high priority tasks first">Priority</ToggleButton>
              </ToggleButtonGroup>
            </Stack>
          </Stack>
          {upcoming.length > 0 && tab !== 'upcoming' && (
            <Stack direction={{ xs: 'column', sm: 'row' }} gap={1} alignItems={{ sm: 'center' }} justifyContent="space-between" role="status" sx={{ mt: 2, p: 1.5, bgcolor: '#fff3e0', borderRadius: 2 }}>
              <Typography>⚠ {[late > 0 && `${late} overdue`, soon > 0 && `${soon} due within 7 days`].filter(Boolean).join(' and ')}</Typography>
              <Tooltip title="Show everything that is overdue or due within 7 days" arrow><Button variant="contained" size="small" onClick={() => setTab('upcoming')}>See upcoming tasks</Button></Tooltip>
            </Stack>
          )}
        </Paper>

        <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="fullWidth" textColor="inherit" TabIndicatorProps={{ sx: { bgcolor: '#000', height: 3 } }} sx={{ mb: 2 }}>
          <Tab value="active" label={`To do (${count('active')})`} />
          <Tab value="upcoming" label={`Upcoming (${upcoming.length})`} />
          <Tab value="completed" label={`Done (${count('completed')})`} />
          <Tab value="aborted" label={`Cancelled (${count('aborted')})`} />
        </Tabs>

        {list.length === 0 && <Paper sx={{ p: 4, textAlign: 'center' }}><Typography>{tab === 'active' ? 'Nothing to do yet. Press “+ Add a task” to start.' : tab === 'upcoming' ? 'Nothing is overdue or due in the next 7 days. You are all caught up.' : 'No tasks here yet.'}</Typography></Paper>}

        <Stack gap={2}>
          {list.map((t) => {
            const w = warn(t, now)
            const done = (t.items || []).filter((i) => i.done).length
            return (
              <Paper key={t.id} variant="outlined" sx={{ p: 2.5, borderColor: '#000', borderWidth: 1.5 }}>
                <Stack direction="row" justifyContent="space-between" gap={1} flexWrap="wrap">
                  <Typography variant="h6" fontWeight={600}>{t.title}</Typography>
                  <Stack direction="row" gap={1} flexWrap="wrap">
                    {w && <Chip color={w.color} label={w.text} />}
                    <Chip label={t.category} variant="outlined" />
                    <Chip label={`${t.priority[0].toUpperCase() + t.priority.slice(1)} priority`} sx={t.priority === 'high' ? { bgcolor: '#000', color: '#fff' } : {}} variant={t.priority === 'high' ? 'filled' : 'outlined'} />
                    {t.recurrence !== 'none' && <Chip label={`Repeats ${t.recurrence}`} variant="outlined" />}
                  </Stack>
                </Stack>
                {t.deadline && <Typography variant="body2" sx={{ mt: .5 }}>Due: {new Date(t.deadline).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })}</Typography>}
                {t.category === 'Payment' && t.amount > 0 && <Typography sx={{ mt: 1 }}>{peso(t.amount)} in {t.installments} payment{t.installments > 1 ? 's' : ''}: <b>{peso(t.amount / t.installments)} each</b></Typography>}
                {t.items?.length > 0 && (
                  <Box sx={{ mt: 1 }}>
                    <LinearProgress variant="determinate" value={(done / t.items.length) * 100} sx={{ height: 8, borderRadius: 4, bgcolor: '#ddd', '& .MuiLinearProgress-bar': { bgcolor: '#000' } }} aria-label="Checklist progress" />
                    <Typography variant="caption">{done} of {t.items.length} ticked</Typography>
                    <Stack>{t.items.map((i, n) => <FormControlLabel key={n} disabled={t.status !== 'active'} control={<Checkbox checked={i.done} onChange={() => toggleItem(t, n)} color="default" />} label={<span style={{ textDecoration: i.done ? 'line-through' : 'none' }}>{i.text}</span>} />)}</Stack>
                  </Box>
                )}
                {t.status === 'completed' && <Typography sx={{ mt: 1 }}><b>+{t.earned} points earned</b></Typography>}
                <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mt: 2 }}>
                  {t.status === 'active' && <>
                    <Tooltip title="Finish this task and earn points (1 on time, 0.5 if overdue)" arrow><Button variant="contained" onClick={() => run(`/tasks/${t.id}/complete`, 'POST', null, 'Nice work! Task marked as done')}>Mark as done</Button></Tooltip>
                    <Tooltip title="Change the details of this task" arrow><Button variant="outlined" color="inherit" onClick={() => setForm({ ...t, itemsText: (t.items || []).map((i) => i.text).join('\n') })}>Edit</Button></Tooltip>
                    <Tooltip title="Stop this task. You can bring it back with Undo" arrow><Button variant="outlined" color="inherit" onClick={() => ask('Cancel this task? You can bring it back with Undo.', () => run(`/tasks/${t.id}/abort`, 'POST', null, 'Task cancelled'))}>Cancel task</Button></Tooltip>
                  </>}
                  {t.versions.length > 0 && <Tooltip title="Go back to how this task was before its last change" arrow><Button variant="outlined" color="inherit" onClick={() => run(`/tasks/${t.id}/undo`, 'POST', null, 'Last change undone')}>Undo last change</Button></Tooltip>}
                  <Tooltip title="Remove this task permanently" arrow><Button color="error" onClick={() => ask('Delete this task for good? This cannot be undone.', () => run(`/tasks/${t.id}`, 'DELETE', null, 'Task deleted'))}>Delete</Button></Tooltip>
                </Stack>
              </Paper>
            )
          })}
        </Stack>

        <Tooltip title="See a list of everything you have done in TaskFlow" arrow><Button sx={{ mt: 4 }} color="inherit" onClick={() => setShowLog(!showLog)}>{showLog ? 'Hide' : 'Show'} activity history</Button></Tooltip>
        {showLog && <Paper variant="outlined" sx={{ p: 2, mt: 1 }}>{data.audit.length === 0 ? 'No activity yet.' : data.audit.slice(0, 50).map((a, n) => <Typography key={n} variant="body2">{new Date(a.at).toLocaleString('en-PH')} — {a.action}: {a.task}</Typography>)}</Paper>}
      </Container>

      <Dialog open={!!form} onClose={() => setForm(null)} fullWidth maxWidth="sm">
        <DialogTitle>{form?.id ? 'Edit task' : 'Add a task'}</DialogTitle>
        {form && <DialogContent>
          <Stack gap={2} sx={{ mt: 1 }}>
            <TextField autoFocus required label="What do you need to do?" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <Stack direction={{ xs: 'column', sm: 'row' }} gap={2}>
              <TextField select fullWidth label="Type of task" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{CATS.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}</TextField>
              <TextField select fullWidth label="How important?" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}><MenuItem value="high">High</MenuItem><MenuItem value="medium">Medium</MenuItem><MenuItem value="low">Low</MenuItem></TextField>
            </Stack>
            <TextField type="datetime-local" label="Due date and time" InputLabelProps={{ shrink: true }} value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
            <TextField select label="Repeat" value={form.recurrence} onChange={(e) => setForm({ ...form, recurrence: e.target.value })} helperText="A new task is created when you mark this one as done."><MenuItem value="none">Does not repeat</MenuItem><MenuItem value="daily">Every day</MenuItem><MenuItem value="weekly">Every week</MenuItem><MenuItem value="monthly">Every month</MenuItem></TextField>
            {form.category === 'Payment' && <Stack direction="row" gap={2}>
              <TextField fullWidth type="number" label="Total amount (₱)" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
              <TextField fullWidth type="number" label="Number of payments" inputProps={{ min: 1 }} value={form.installments} onChange={(e) => setForm({ ...form, installments: Math.max(1, Number(e.target.value)) })} helperText={Number(form.amount) > 0 ? `${peso(form.amount / form.installments)} each` : ''} />
            </Stack>}
            {(form.category === 'Grocery' || form.itemsText) && <TextField multiline minRows={4} label="Checklist (one item per line)" value={form.itemsText} onChange={(e) => setForm({ ...form, itemsText: e.target.value })} />}
          </Stack>
        </DialogContent>}
        <DialogActions sx={{ p: 2 }}>
          <Tooltip title="Close this window and discard your changes" arrow><Button color="inherit" onClick={() => setForm(null)}>Close without saving</Button></Tooltip>
          <Tooltip title={valid ? 'Save this task' : 'Enter a task name first (and the amount for payments)'} arrow><span><Button variant="contained" disabled={!valid} onClick={save}>Save task</Button></span></Tooltip>
        </DialogActions>
      </Dialog>
      <Snackbar open={!!msg} autoHideDuration={3000} onClose={() => setMsg('')} message={msg} />
    </ThemeProvider>
  )
}
