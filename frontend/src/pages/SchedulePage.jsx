import { useEffect, useState } from 'react'
import {
  clockIn,
  createSchedule,
  deleteSchedule,
  listProjects,
  listSchedules,
  patchSchedule,
} from '../api'

function todayISO() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export default function SchedulePage({ onClockIn }) {
  const [date, setDate] = useState(todayISO())
  const [projects, setProjects] = useState([])
  const [schedules, setSchedules] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const [projectId, setProjectId] = useState('')
  const [title, setTitle] = useState('')
  const [targetMinutes, setTargetMinutes] = useState('60')
  const [tag, setTag] = useState('feature')
  const [standupNote, setStandupNote] = useState('')

  async function loadAll(targetDate = date) {
    setError('')
    try {
      const [prjData, schData] = await Promise.all([
        listProjects('active'),
        listSchedules(targetDate),
      ])
      const activeProjects = prjData.projects || []
      setProjects(activeProjects)
      setSchedules(schData.schedules || [])
      if (!projectId && activeProjects.length > 0) {
        setProjectId(String(activeProjects[0].id))
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAll(date)
  }, [date])

  async function handleSubmit(e) {
    e.preventDefault()
    if (!projectId) {
      setError('Buat project aktif dulu di menu Projects.')
      return
    }
    setError('')
    setSaving(true)
    try {
      await createSchedule({
        project_id: Number(projectId),
        title,
        target_minutes: Number(targetMinutes || 60),
        tag,
        standup_note: standupNote,
        scheduled_date: date,
      })
      setTitle('')
      setStandupNote('')
      setTargetMinutes('60')
      setTag('feature')
      await loadAll(date)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleStatusChange(item, status) {
    setError('')
    try {
      await patchSchedule(item.id, { status })
      await loadAll(date)
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleClockIn(item) {
    setError('')
    try {
      await clockIn({
        project_id: item.project_id,
        schedule_id: item.id,
        standup_note: item.standup_note || '',
      })
      if (onClockIn) {
        onClockIn()
      } else {
        await loadAll(date)
      }
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`Hapus jadwal "${item.title}"?`)) return
    setError('')
    try {
      await deleteSchedule(item.id)
      await loadAll(date)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <section className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold">Daily Schedule & Check-in</h1>
          <p className="mt-1 text-sm text-neutral-600">
            Catat target harian dan 1-2 kalimat standup sebelum mulai ngoding.
          </p>
        </div>

        <div>
          <label htmlFor="sch-date" className="block text-sm">Tanggal</label>
          <input
            id="sch-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="mt-1 border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 border border-neutral-300 p-4">
        <h2 className="text-sm font-semibold">Tambah Jadwal Task</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="sch-title" className="block text-sm">Judul Task</label>
            <input
              id="sch-title"
              type="text"
              required
              placeholder="Beresin endpoint auth..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="sch-project" className="block text-sm">Project</label>
            <select
              id="sch-project"
              required
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
            >
              {projects.length === 0 ? (
                <option value="">(Belum ada project aktif)</option>
              ) : (
                projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} - {p.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label htmlFor="sch-minutes" className="block text-sm">Target Durasi (menit)</label>
            <input
              id="sch-minutes"
              type="number"
              min="1"
              required
              value={targetMinutes}
              onChange={(e) => setTargetMinutes(e.target.value)}
              className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="sch-tag" className="block text-sm">Kategori / Tag</label>
            <select
              id="sch-tag"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
            >
              <option value="feature">feature</option>
              <option value="bugfix">bugfix</option>
              <option value="refactor">refactor</option>
              <option value="docs">docs</option>
              <option value="ops">ops</option>
              <option value="design">design</option>
            </select>
          </div>

          <div>
            <label htmlFor="sch-standup" className="block text-sm">Daily Standup Singkat</label>
            <input
              id="sch-standup"
              type="text"
              placeholder="Target hari ini beresin X"
              value={standupNote}
              onChange={(e) => setStandupNote(e.target.value)}
              className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-700">{error}</p>
        )}

        <button
          type="submit"
          disabled={saving || projects.length === 0}
          className="border border-neutral-900 bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-50"
        >
          {saving ? 'Menyimpan...' : 'Tambah Jadwal'}
        </button>
      </form>

      <div>
        <h2 className="text-sm font-semibold">
          Jadwal {date} ({schedules.length})
        </h2>

        {loading ? (
          <p className="mt-2 text-sm text-neutral-600">Memuat...</p>
        ) : schedules.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-600">Belum ada jadwal di tanggal ini.</p>
        ) : (
          <ul className="mt-3 divide-y divide-neutral-300 border border-neutral-300">
            {schedules.map((item) => (
              <li key={item.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="text-sm">
                    <span className="font-semibold">{item.title}</span>{' '}
                    <span className="text-neutral-600">
                      [{item.tag || 'feature'}] ({item.project_code} - {item.project_name}, {item.target_minutes} menit)
                    </span>
                  </div>
                  {item.standup_note && (
                    <p className="text-sm text-neutral-700">Standup: {item.standup_note}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <select
                    aria-label={`Status untuk ${item.title}`}
                    value={item.status}
                    onChange={(e) => handleStatusChange(item, e.target.value)}
                    className="border border-neutral-300 px-2 py-1"
                  >
                    <option value="planned">planned</option>
                    <option value="in_progress">in_progress</option>
                    <option value="done">done</option>
                    <option value="skipped">skipped</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => handleClockIn(item)}
                    disabled={item.status === 'done' || item.status === 'skipped'}
                    className="border border-neutral-900 px-3 py-1 disabled:opacity-50"
                  >
                    Clock-in
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDelete(item)}
                    className="border border-neutral-300 px-3 py-1 text-red-700"
                  >
                    Hapus
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
