import { useEffect, useState } from 'react'
import {
  clockIn,
  getProject,
  getProjectGitWorklog,
  listProjectSchedules,
  patchSchedule,
} from '../api'

export default function CheckpointWorkspacePage({
  projectId,
  checkpointId,
  activeSession,
  onSessionChange,
  onBackToProject,
  onOpenCheckpoint,
  onFinishSession,
}) {
  const [project, setProject] = useState(null)
  const [checkpoints, setCheckpoints] = useState([])
  const [checkpoint, setCheckpoint] = useState(null)
  const [noteDraft, setNoteDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [savingNote, setSavingNote] = useState(false)
  const [error, setError] = useState('')
  const [gitCommits, setGitCommits] = useState(null)
  const [loadingGit, setLoadingGit] = useState(false)

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [projRes, schRes] = await Promise.all([
        getProject(projectId),
        listProjectSchedules(projectId),
      ])
      const list = schRes.schedules || []
      const current = list.find((s) => Number(s.id) === Number(checkpointId)) || null
      setProject(projRes.project)
      setCheckpoints(list)
      setCheckpoint(current)
      setNoteDraft(current?.standup_note || '')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [projectId, checkpointId])

  const currentIndex = checkpoints.findIndex((s) => Number(s.id) === Number(checkpointId))
  const nextCheckpoint = currentIndex >= 0 && currentIndex + 1 < checkpoints.length
    ? checkpoints[currentIndex + 1]
    : null
  const prevCheckpoint = currentIndex > 0 ? checkpoints[currentIndex - 1] : null

  const isRunningThis =
    activeSession &&
    Number(activeSession.project_id) === Number(projectId) &&
    Number(activeSession.schedule_id) === Number(checkpointId)

  async function handleStartFocus() {
    setBusy(true)
    setError('')
    try {
      await clockIn({
        project_id: Number(projectId),
        schedule_id: Number(checkpointId),
        standup_note: noteDraft,
      })
      if (checkpoint?.status === 'planned') {
        await patchSchedule(checkpointId, { status: 'in_progress' })
      }
      await Promise.all([onSessionChange?.(), load()])
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleSaveNote() {
    setSavingNote(true)
    setError('')
    try {
      await patchSchedule(checkpointId, { standup_note: noteDraft })
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingNote(false)
    }
  }

  async function handleLoadGitWorklog() {
    setLoadingGit(true)
    setError('')
    try {
      const data = await getProjectGitWorklog(projectId)
      setGitCommits(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoadingGit(false)
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-[720px] py-8 text-[13px] text-[var(--taste-ink-soft)]">
        Memuat checkpoint...
      </div>
    )
  }

  if (!project || !checkpoint) {
    return (
      <div className="mx-auto max-w-[720px] space-y-3 py-8">
        <p className="text-[13px] text-red-600">{error || 'Checkpoint tidak ditemukan.'}</p>
        <button
          type="button"
          onClick={onBackToProject}
          className="rounded-[8px] border border-[var(--taste-line)] px-3 py-1.5 text-[12px] font-medium"
        >
          &larr; Kembali ke Project
        </button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-[720px] space-y-5 pb-24">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToProject}
          className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--taste-line)] bg-[var(--taste-ground)] px-3 py-1.5 text-[12px] font-medium text-[var(--taste-ink-soft)] transition-colors hover:bg-[var(--taste-surface)] hover:text-[var(--taste-ink)]"
        >
          &larr; {project.code} · {project.name}
        </button>
        <span className="rounded-[6px] border border-[var(--taste-line)] bg-[var(--taste-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--taste-ink-soft)] tabular-nums">
          Checkpoint {currentIndex + 1} of {checkpoints.length}
        </span>
      </div>

      {error && (
        <div className="rounded-[8px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12px] text-red-700">
          {error}
        </div>
      )}

      <section className="rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="rounded-[6px] bg-[#eff6ff] px-2 py-0.5 text-[11px] font-medium text-[var(--taste-blue)]">
                {checkpoint.tag || 'feature'}
              </span>
              <span className="text-[12px] text-[var(--taste-ink-soft)] tabular-nums">
                Target {checkpoint.target_minutes || 60} menit
              </span>
              <span
                className={`rounded-[6px] px-2 py-0.5 text-[11px] font-medium ${
                  checkpoint.status === 'done'
                    ? 'bg-[var(--taste-green-bg)] text-[#166534]'
                    : checkpoint.status === 'in_progress'
                    ? 'bg-[#eff6ff] text-[var(--taste-blue)]'
                    : 'bg-[var(--taste-surface)] text-[var(--taste-ink-soft)]'
                }`}
              >
                {checkpoint.status}
              </span>
            </div>
            <h1 className="mt-2.5 text-[20px] leading-[26px] font-semibold tracking-[-0.02em] text-[var(--taste-ink)]">
              {checkpoint.title}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {isRunningThis ? (
              <button
                type="button"
                onClick={() => onFinishSession?.(activeSession)}
                className="rounded-[8px] bg-[var(--taste-ink)] px-4 py-2 text-[13px] font-medium text-white transition-opacity hover:opacity-90"
              >
                Selesai Checkpoint
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStartFocus}
                disabled={busy || Boolean(activeSession)}
                className="rounded-[8px] bg-[var(--taste-blue)] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[var(--taste-blue-hover)] disabled:opacity-50"
              >
                {busy
                  ? 'Memulai...'
                  : activeSession
                  ? 'Ada sesi aktif lain'
                  : 'Mulai Fokus'}
              </button>
            )}
          </div>
        </div>

        <div className="mt-5 border-t border-[var(--taste-line)] pt-5">
          <div className="mb-2 flex items-center justify-between">
            <label
              htmlFor="cp-standup-note"
              className="text-[12px] font-medium text-[var(--taste-ink-soft)]"
            >
              Catatan Kerja / Standup Checkpoint
            </label>
            <button
              type="button"
              onClick={handleSaveNote}
              disabled={savingNote}
              className="rounded-[6px] border border-[var(--taste-line)] px-2.5 py-1 text-[11px] font-medium text-[var(--taste-ink)] hover:bg-[var(--taste-surface)] disabled:opacity-50"
            >
              {savingNote ? 'Menyimpan...' : 'Simpan Catatan'}
            </button>
          </div>
          <textarea
            id="cp-standup-note"
            rows={4}
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="Catat scope teknis, blocker, atau hasil kerja checkpoint ini..."
            className="w-full rounded-[8px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-3 text-[13px] leading-[19px] text-[var(--taste-ink)] focus:border-[var(--taste-blue)]"
          />
        </div>
      </section>

      {project.repo_path && (
        <section className="rounded-[12px] border border-[var(--taste-line)] bg-[var(--taste-ground)] p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-[14px] font-semibold text-[var(--taste-ink)]">
                Git Worklog Digest
              </h2>
              <p className="text-[12px] text-[var(--taste-ink-soft)]">
                Tarik riwayat commit terbaru dari {project.repo_path}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLoadGitWorklog}
              disabled={loadingGit}
              className="rounded-[8px] border border-[var(--taste-line)] bg-[var(--taste-ground)] px-3 py-1.5 text-[12px] font-medium text-[var(--taste-ink)] hover:bg-[var(--taste-surface)] disabled:opacity-50"
            >
              {loadingGit ? 'Membaca...' : 'Tarik Commits'}
            </button>
          </div>

          {gitCommits && (
            <div className="mt-3.5 space-y-1.5 border-t border-[var(--taste-line)] pt-3.5">
              {(gitCommits.commits || []).length === 0 ? (
                <p className="text-[12px] text-[var(--taste-ink-soft)]">
                  Belum ada commit dalam 7 hari terakhir.
                </p>
              ) : (
                gitCommits.commits.slice(0, 6).map((c) => (
                  <div
                    key={c.hash}
                    className="flex items-baseline gap-2.5 rounded-[6px] bg-[var(--taste-surface)] px-2.5 py-1.5 text-[12px]"
                  >
                    <span className="font-mono text-[11px] font-semibold text-[var(--taste-blue)]">
                      {c.hash}
                    </span>
                    <span className="flex-1 text-[var(--taste-ink)]">{c.message}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </section>
      )}

      <div className="flex items-center justify-between border-t border-[var(--taste-line)] pt-4">
        {prevCheckpoint ? (
          <button
            type="button"
            onClick={() => onOpenCheckpoint(projectId, prevCheckpoint.id)}
            className="text-[12px] font-medium text-[var(--taste-ink-soft)] hover:text-[var(--taste-ink)]"
          >
            &larr; {prevCheckpoint.title}
          </button>
        ) : (
          <span />
        )}
        {nextCheckpoint && (
          <button
            type="button"
            onClick={() => onOpenCheckpoint(projectId, nextCheckpoint.id)}
            className="text-[12px] font-medium text-[var(--taste-blue)] hover:underline"
          >
            {nextCheckpoint.title} &rarr;
          </button>
        )}
      </div>
    </div>
  )
}
