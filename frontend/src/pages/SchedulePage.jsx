import { useEffect, useState } from 'react'
import {
  clockIn,
  createSchedule,
  deleteSchedule,
  listProjects,
  listSchedules,
  patchSchedule,
} from '../api'
import AlertDialog from '../components/AlertDialog'
import ViewSwitcher from '../components/ViewSwitcher'

const VIEW_OPTIONS = [
  { id: 'list', label: 'List' },
  { id: 'board', label: 'Board' },
  { id: 'calendar', label: 'Calendar' },
]

const BOARD_COLUMNS = [
  { id: 'planned', label: 'Planned', dot: 'bg-[#6b6b6b]' },
  { id: 'in_progress', label: 'In Progress', dot: 'bg-[#2563eb]' },
  { id: 'done', label: 'Done', dot: 'bg-[#16a34a]' },
]

function getWeekDays(anchorISO) {
  const [y, m, d] = anchorISO.split('-').map(Number)
  const base = new Date(y, m - 1, d)
  const day = base.getDay()
  const diffToMon = day === 0 ? -6 : 1 - day
  const monday = new Date(base)
  monday.setDate(base.getDate() + diffToMon)
  return Array.from({ length: 7 }, (_, i) => {
    const cur = new Date(monday)
    cur.setDate(monday.getDate() + i)
    const yy = cur.getFullYear()
    const mm = String(cur.getMonth() + 1).padStart(2, '0')
    const dd = String(cur.getDate()).padStart(2, '0')
    return {
      iso: `${yy}-${mm}-${dd}`,
      dayName: cur.toLocaleDateString('id-ID', { weekday: 'short' }),
      dayNum: dd,
    }
  })
}

function todayISO() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const TAG_STYLES = {
  feature: 'bg-[#dbeafe] text-[#1d4ed8]',
  bugfix: 'bg-[#fee2e2] text-[#b91c1c]',
  refactor: 'bg-[#ffedd5] text-[#c2410c]',
  docs: 'bg-[#f3f4f6] text-[#374151]',
  ops: 'bg-[#ede9fe] text-[#5b21b6]',
  design: 'bg-[#dcfce7] text-[#166534]',
}

const STATUS_TABS = [
  { id: 'all', label: 'Semua' },
  { id: 'planned', label: 'Planned' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'done', label: 'Done' },
  { id: 'skipped', label: 'Skipped' },
]

export default function SchedulePage({ searchQuery = '', newTaskSignal = 0, onOpenCheckpoint, onSessionChange }) {
  const [date, setDate] = useState(todayISO())
  const [projects, setProjects] = useState([])
  const [schedules, setSchedules] = useState([])
  const [statusFilter, setStatusFilter] = useState('all')
  const [viewMode, setViewMode] = useState('list')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [projectId, setProjectId] = useState('')
  const [title, setTitle] = useState('')
  const [targetMinutes, setTargetMinutes] = useState('60')
  const [tag, setTag] = useState('feature')
  const [standupNote, setStandupNote] = useState('')

  async function loadAll(targetDate = date, mode = viewMode) {
    setError('')
    try {
      const [prjData, schData] = await Promise.all([
        listProjects('active'),
        mode === 'calendar' ? listSchedules() : listSchedules(targetDate),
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
    loadAll(date, viewMode)
  }, [date, viewMode])

  useEffect(() => {
    if (newTaskSignal > 0) {
      setModalOpen(true)
    }
  }, [newTaskSignal])

  useEffect(() => {
    if (!modalOpen) return
    function onKey(e) {
      if (e.key === 'Escape') setModalOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [modalOpen])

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
      setModalOpen(false)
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
      await onSessionChange?.()
      if (onOpenCheckpoint) {
        onOpenCheckpoint(item.project_id, item.id)
      } else {
        await loadAll(date)
      }
    } catch (err) {
      setError(err.message)
    }
  }

  function handleDelete(item) {
    setConfirmDelete(item)
  }

  async function confirmDeleteSchedule() {
    if (!confirmDelete) return
    setDeleting(true)
    setError('')
    try {
      await deleteSchedule(confirmDelete.id)
      setConfirmDelete(null)
      await loadAll(date)
    } catch (err) {
      setError(err.message)
      setConfirmDelete(null)
    } finally {
      setDeleting(false)
    }
  }

  const q = searchQuery.trim().toLowerCase()
  const weekDays = getWeekDays(date)
  const weekSet = new Set(weekDays.map((d) => d.iso))
  const scopedSchedules =
    viewMode === 'calendar'
      ? schedules.filter((item) => weekSet.has(item.scheduled_date))
      : schedules

  const statusCounts = {
    all: scopedSchedules.length,
    planned: scopedSchedules.filter((s) => s.status === 'planned').length,
    in_progress: scopedSchedules.filter((s) => s.status === 'in_progress').length,
    done: scopedSchedules.filter((s) => s.status === 'done').length,
    skipped: scopedSchedules.filter((s) => s.status === 'skipped').length,
  }

  const visibleSchedules = scopedSchedules.filter((item) => {
    if (statusFilter !== 'all' && item.status !== statusFilter) return false
    if (!q) return true
    return (
      item.title.toLowerCase().includes(q) ||
      (item.project_code || '').toLowerCase().includes(q) ||
      (item.tag || '').toLowerCase().includes(q)
    )
  })

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--taste-ink)]">
            Schedule
          </h1>
          <p className="mt-0.5 text-[12px] text-[var(--taste-ink-soft)]">
            Daftar tugas harian, target durasi, dan standup singkat sebelum Clock-in.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ViewSwitcher options={VIEW_OPTIONS} value={viewMode} onChange={setViewMode} label="Tampilan jadwal" />
          <input
            aria-label="Tanggal jadwal"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-[34px] rounded-[8px] border border-[var(--taste-line)] bg-white px-2.5 text-[12px] text-[var(--taste-ink)] outline-none focus:border-[var(--taste-blue)]"
          />
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="h-[34px] rounded-[8px] bg-[var(--taste-blue)] px-3.5 text-[12px] font-medium text-white transition-colors hover:bg-[var(--taste-blue-hover)] hover:shadow-[0_2px_8px_rgba(37,99,235,0.22)] active:scale-[0.97]"
          >
            + New task
          </button>
        </div>
      </div>

      {error && <p role="alert" className="text-[13px] text-[#b91c1c]">{error}</p>}

      <div className="flex items-center justify-between border-b border-[var(--taste-line)]">
        <div className="flex gap-5 overflow-x-auto" role="tablist">
          {STATUS_TABS.map((t) => {
            const active = statusFilter === t.id
            const count = statusCounts[t.id] ?? 0
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(t.id)}
                className={`-mb-px flex shrink-0 items-center gap-1.5 border-b-2 pb-2.5 text-[13px] font-medium transition-colors ${
                  active
                    ? 'border-[var(--taste-ink)] text-[var(--taste-ink)]'
                    : 'border-transparent text-[var(--taste-ink-soft)] hover:text-[var(--taste-ink)]'
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                    active
                      ? 'bg-[var(--taste-ink)] text-white'
                      : 'bg-[var(--taste-surface)] text-[var(--taste-ink-muted)]'
                  }`}
                >
                  {count}
                </span>
              </button>
            )
          })}
        </div>
        <span className="hidden pb-2 text-[12px] text-[var(--taste-ink-muted)] tabular-nums sm:inline">
          {visibleSchedules.length} tugas
        </span>
      </div>

      {loading ? (
        <p className="text-[13px] text-[var(--taste-ink-soft)]">Memuat...</p>
      ) : viewMode === 'board' ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {BOARD_COLUMNS.map((col) => {
            const colItems = visibleSchedules.filter((item) => item.status === col.id)
            return (
              <div
                key={col.id}
                className="flex flex-col rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-surface)]/50 p-3"
              >
                <div className="mb-2.5 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${col.dot}`} aria-hidden="true" />
                    <span className="text-[12px] font-semibold text-[var(--taste-ink)]">
                      {col.label}
                    </span>
                  </div>
                  <span className="rounded-full bg-[var(--taste-ground)] px-2 py-0.5 text-[11px] font-medium text-[var(--taste-ink-muted)] tabular-nums">
                    {colItems.length}
                  </span>
                </div>

                {colItems.length === 0 ? (
                  <p className="rounded-[8px] border border-dashed border-[var(--taste-line)] p-4 text-center text-[12px] text-[var(--taste-ink-muted)]">
                    Kosong
                  </p>
                ) : (
                  <div className="space-y-2">
                    {colItems.map((item) => {
                      const itemTag = item.tag || 'feature'
                      const tagClass = TAG_STYLES[itemTag] || 'bg-[#f3f4f6] text-[#374151]'
                      return (
                        <div
                          key={item.id}
                          className="space-y-2 rounded-[10px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--taste-ink-soft)]">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: item.project_color || '#2563eb' }}
                                aria-hidden="true"
                              />
                              {item.project_code}
                            </span>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${tagClass}`}>
                              {itemTag}
                            </span>
                          </div>
                          <p className="text-[13px] font-medium text-[var(--taste-ink)]">
                            {item.title}
                          </p>
                          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 text-[11px]">
                            <span className="text-[var(--taste-ink-muted)] tabular-nums">
                              {item.target_minutes}m
                            </span>
                            <div className="flex items-center gap-1">
                              {col.id === 'planned' && (
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(item, 'in_progress')}
                                  className="rounded border border-[var(--taste-line)] px-2 py-0.5 text-[11px] font-medium text-[var(--taste-ink)] hover:bg-[var(--taste-surface)]"
                                >
                                  Mulai
                                </button>
                              )}
                              {col.id === 'in_progress' && (
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(item, 'done')}
                                  className="rounded border border-[var(--taste-line)] px-2 py-0.5 text-[11px] font-medium text-[#166534] hover:bg-[#dcfce7]"
                                >
                                  Selesai
                                </button>
                              )}
                              {col.id !== 'done' && (
                                <button
                                  type="button"
                                  onClick={() => handleClockIn(item)}
                                  className="rounded bg-[var(--taste-blue)] px-2 py-0.5 text-[11px] font-medium text-white hover:bg-[var(--taste-blue-hover)]"
                                >
                                  Clock-in
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      ) : viewMode === 'calendar' ? (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-7">
          {weekDays.map((wd) => {
            const isSelected = wd.iso === date
            const dayItems = visibleSchedules.filter((item) => item.scheduled_date === wd.iso)
            return (
              <div
                key={wd.iso}
                className={`flex min-h-[180px] flex-col rounded-[12px] border bg-[var(--taste-ground)] p-2.5 ${
                  isSelected ? 'border-[var(--taste-blue)]' : 'border-[var(--taste-line)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setDate(wd.iso)}
                  className="mb-2 flex items-center justify-between border-b border-[var(--taste-line)] pb-1.5 text-left"
                >
                  <span className="text-[11px] font-medium text-[var(--taste-ink-soft)] uppercase">
                    {wd.dayName}
                  </span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                      isSelected
                        ? 'bg-[var(--taste-blue)] text-white'
                        : 'text-[var(--taste-ink)]'
                    }`}
                  >
                    {wd.dayNum}
                  </span>
                </button>
                <div className="flex-1 space-y-1.5">
                  {dayItems.length === 0 ? (
                    <p className="py-4 text-center text-[11px] text-[var(--taste-ink-muted)]">—</p>
                  ) : (
                    dayItems.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-[8px] border border-[var(--taste-line)] bg-[var(--taste-surface)]/40 p-2 text-[11px]"
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: item.project_color || '#2563eb' }}
                            aria-hidden="true"
                          />
                          <span className="truncate font-semibold text-[var(--taste-ink)]">
                            {item.title}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-[var(--taste-ink-muted)] tabular-nums">
                          <span>{item.project_code} · {item.target_minutes}m</span>
                          <span>{item.status}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )
          })}
        </div>
      ) : visibleSchedules.length === 0 ? (
        <div className="rounded-[12px] border border-[var(--taste-line)] p-6 text-[13px] text-[var(--taste-ink-soft)]">
          Belum ada jadwal di tanggal dan filter ini. Klik <b>+ New task</b> untuk menambahkan.
        </div>
      ) : (
        <ul className="divide-y divide-[var(--taste-line)] overflow-hidden rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)]">
          {visibleSchedules.map((item, idx) => {
            const itemTag = item.tag || 'feature'
            const tagClass = TAG_STYLES[itemTag] || 'bg-[#f3f4f6] text-[#374151]'
            const canClockIn = item.status !== 'done' && item.status !== 'skipped'
            return (
              <li
                key={item.id}
                className="flex flex-col gap-3 px-4 py-3 transition-colors duration-150 hover:bg-[var(--taste-surface)] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 border-[var(--taste-line)] text-[11px] font-semibold tabular-nums text-[var(--taste-ink)]"
                    style={{ borderTopColor: item.project_color || '#2563eb' }}
                  >
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-[var(--taste-ink)]">
                      {item.title}
                    </p>
                    {item.standup_note && (
                      <p className="mt-0.5 text-[12px] text-[var(--taste-ink-soft)]">
                        {item.standup_note}
                      </p>
                    )}
                    <p className="mt-0.5 text-[11px] text-[var(--taste-ink-muted)] tabular-nums">
                      {item.project_code} · {item.project_name} · {item.target_minutes} menit
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${tagClass}`}>
                    {itemTag}
                  </span>

                  <select
                    aria-label={`Status untuk ${item.title}`}
                    value={item.status}
                    onChange={(e) => handleStatusChange(item, e.target.value)}
                    className="rounded-[8px] border border-[var(--taste-line)] bg-white px-2 py-1 text-[12px] text-[var(--taste-ink)] outline-none"
                  >
                    <option value="planned">planned</option>
                    <option value="in_progress">in_progress</option>
                    <option value="done">done</option>
                    <option value="skipped">skipped</option>
                  </select>

                  {canClockIn && (
                    <button
                      type="button"
                      onClick={() => handleClockIn(item)}
                      className="rounded-[8px] bg-[var(--taste-blue)] px-2.5 py-1 text-[12px] font-medium text-white transition-colors hover:bg-[var(--taste-blue-hover)] hover:shadow-[0_2px_8px_rgba(37,99,235,0.22)] active:scale-[0.97]"
                    >
                      Clock-in
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDelete(item)}
                    className="rounded-[8px] border border-[var(--taste-line)] bg-white px-2.5 py-1 text-[12px] font-medium text-[#b91c1c] hover:bg-[#fee2e2]"
                  >
                    Hapus
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-40 grid place-items-center bg-black/15 p-4"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] space-y-3.5 rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-5 shadow-[0_12px_32px_rgba(0,0,0,0.08)]"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[var(--taste-ink)]">
                New task ({date})
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup"
                className="rounded-[6px] px-2 py-0.5 text-[18px] text-[var(--taste-ink-muted)] hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)]"
              >
                ×
              </button>
            </div>

            <select
              required
              aria-label="Project"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-2 text-[13px] outline-none focus:border-[var(--taste-blue)]"
            >
              {projects.length === 0 ? (
                <option value="">(Belum ada project aktif)</option>
              ) : (
                projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name}
                  </option>
                ))
              )}
            </select>

            <input
              type="text"
              required
              placeholder="Judul task (misal: Beresin endpoint auth)"
              aria-label="Judul task"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-2 text-[13px] outline-none focus:border-[var(--taste-blue)]"
            />

            <div className="flex flex-wrap gap-1.5">
              {['30', '60', '90', '120'].map((mOpt) => {
                const active = String(targetMinutes) === mOpt
                return (
                  <button
                    key={mOpt}
                    type="button"
                    onClick={() => setTargetMinutes(mOpt)}
                    className={`rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--taste-blue)] text-white'
                        : 'bg-[var(--taste-surface)] text-[var(--taste-ink-soft)] hover:text-[var(--taste-ink)]'
                    }`}
                  >
                    {mOpt}m
                  </button>
                )
              })}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {['feature', 'bugfix', 'refactor', 'docs', 'ops', 'design'].map((tOpt) => {
                const active = tag === tOpt
                return (
                  <button
                    key={tOpt}
                    type="button"
                    onClick={() => setTag(tOpt)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--taste-blue)] text-white'
                        : 'bg-[var(--taste-surface)] text-[var(--taste-ink-soft)] hover:text-[var(--taste-ink)]'
                    }`}
                  >
                    {tOpt}
                  </button>
                )
              })}
            </div>

            <input
              type="text"
              placeholder="Standup / kriteria selesai (opsional)"
              aria-label="Standup singkat"
              value={standupNote}
              onChange={(e) => setStandupNote(e.target.value)}
              className="w-full rounded-[8px] border border-[var(--taste-line)] bg-white px-3 py-2 text-[13px] outline-none focus:border-[var(--taste-blue)]"
            />

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-[8px] border border-[var(--taste-line)] bg-white px-3.5 py-1.5 text-[13px] font-medium text-[var(--taste-ink)] hover:bg-[var(--taste-surface)]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving || projects.length === 0}
                className="rounded-[8px] bg-[var(--taste-blue)] px-3.5 py-1.5 text-[13px] font-medium text-white hover:bg-[var(--taste-blue-hover)] hover:shadow-[0_2px_8px_rgba(37,99,235,0.22)] disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}

      <AlertDialog
        open={Boolean(confirmDelete)}
        title="Hapus jadwal?"
        description={
          confirmDelete
            ? `Jadwal "${confirmDelete.title}" akan dihapus dari daftar tanggal ${date}.`
            : ''
        }
        confirmLabel="Hapus"
        cancelLabel="Batal"
        tone="danger"
        loading={deleting}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={confirmDeleteSchedule}
      />
    </section>
  )
}
