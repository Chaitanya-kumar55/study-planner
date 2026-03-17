import { useMemo } from 'react'
import { colorForSubject } from '../utils/colors.js'

function ProgressRing({ value, size = 96, stroke = 10 }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = Math.max(0, Math.min(1, value || 0))
  const offset = c * (1 - pct)

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(232,230,225,0.12)" strokeWidth={stroke} fill="none" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke="var(--accent)"
        strokeWidth={stroke}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text
        x="50%"
        y="50%"
        dominantBaseline="middle"
        textAnchor="middle"
        fill="rgba(232,230,225,0.92)"
        fontSize="16"
        fontWeight="800"
        fontFamily="DM Sans, system-ui, sans-serif"
      >
        {Math.round(pct * 100)}%
      </text>
    </svg>
  )
}

export default function TrackTab({
  todayISO,
  todaysPlanDay,
  trackDraft,
  setTrackDrafts,
  onSave,
  pushToast,
}) {
  const tasks = trackDraft?.tasks || []

  const counts = useMemo(() => {
    const total = tasks.length
    const completed = tasks.filter((t) => t.status === 'completed').length
    return { total, completed }
  }, [tasks])

  const completionPct = counts.total > 0 ? counts.completed / counts.total : 0

  function updateTask(taskId, patch) {
    setTrackDrafts((prev) => {
      const next = { ...(prev || {}) }
      const current = next[todayISO] || { date: todayISO, mood: null, tasks: [] }
      const nextTasks = (current.tasks || []).map((t) => (t.id === taskId ? { ...t, ...patch } : t))
      next[todayISO] = { ...current, tasks: nextTasks }
      return next
    })
  }

  function setMood(m) {
    setTrackDrafts((prev) => {
      const next = { ...(prev || {}) }
      const current = next[todayISO] || trackDraft
      next[todayISO] = { ...current, mood: m }
      return next
    })
  }

  return (
    <div>
      <div className="row" style={{ alignItems: 'baseline' }}>
        <div>
          <h2 className="h1" style={{ fontSize: 22 }}>
            Track
          </h2>
          <p className="subtitle">Today’s focus. Mark complete, skip, and log your minutes + mood.</p>
        </div>
      </div>

      <div className="divider" />

      {!todaysPlanDay ? (
        <div className="emptyState">
          <div className="emptyArt" />
          <div>
            <div className="h1" style={{ fontSize: 18 }}>
              No tasks for today yet
            </div>
            <div className="subtitle">Generate a plan in Plan tab to start tracking.</div>
          </div>
        </div>
      ) : (
        <div className="grid2" style={{ alignItems: 'start' }}>
          <div style={{ display: 'grid', gap: 12 }}>
            {(tasks || []).map((t) => {
              const c = colorForSubject(t.subject)
              const checked = t.status === 'completed'
              const skipped = t.status === 'skipped'
              return (
                <div key={t.id} className="taskRow" style={{ borderColor: skipped ? 'rgba(224,92,92,0.25)' : c.border }}>
                  <input
                    className="check"
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => updateTask(t.id, { status: e.target.checked ? 'completed' : 'pending' })}
                    aria-label="Mark complete"
                  />
                  <div style={{ minWidth: 0 }}>
                    <p className="taskTitle">
                      <span className="chipDot" style={{ background: c.dot, display: 'inline-block', marginRight: 8 }} />
                      {t.subject} — {t.topic}
                    </p>
                    <div className="taskMeta">
                      <span className="badge">
                        <span className="muted">Planned</span>
                        <span className="mono">{t.duration}m</span>
                      </span>
                      <span className="pillInput" style={{ borderColor: 'rgba(232,230,225,0.12)' }}>
                        <span className="muted" style={{ fontSize: 12 }}>
                          I studied
                        </span>
                        <input
                          className="minsInput"
                          type="number"
                          min={0}
                          placeholder="mins"
                          value={t.studiedMins}
                          onChange={(e) => updateTask(t.id, { studiedMins: e.target.value })}
                        />
                      </span>
                      {skipped ? (
                        <span className="badge badgeDanger">Skipped</span>
                      ) : (
                        <button
                          className="btn btnDanger"
                          style={{ padding: '8px 10px', borderRadius: 999 }}
                          type="button"
                          onClick={() => updateTask(t.id, { status: 'skipped' })}
                        >
                          Skipped
                        </button>
                      )}
                    </div>
                  </div>
                  <div />
                </div>
              )
            })}
          </div>

          <div className="card" style={{ position: 'sticky', top: 14 }}>
            <div className="cardBody">
              <div className="row" style={{ alignItems: 'center' }}>
                <div>
                  <h3 className="cardTitle">Daily summary</h3>
                  <div className="subtitle" style={{ marginTop: 6 }}>
                    {counts.completed} completed / {counts.total} total
                  </div>
                </div>
                <div className="right" />
                <ProgressRing value={completionPct} />
              </div>

              <div className="spacer12" />
              <div className="label">Mood check-in</div>
              <div className="spacer8" />
              <div className="moodRow">
                {[
                  { v: 4, e: '😄' },
                  { v: 3, e: '🙂' },
                  { v: 2, e: '😐' },
                  { v: 1, e: '😓' },
                  { v: 0, e: '😩' },
                ].map((m) => {
                  const active = trackDraft?.mood === m.v
                  return (
                    <button
                      key={m.v}
                      className={`moodBtn ${active ? 'moodBtnActive' : ''}`}
                      onClick={() => setMood(m.v)}
                      type="button"
                      aria-label={`Mood ${m.v}`}
                    >
                      {m.e}
                    </button>
                  )
                })}
              </div>

              <div className="spacer16" />
              <button
                className="btn btnPrimary"
                onClick={() => {
                  if (!todaysPlanDay) {
                    pushToast({
                      title: 'Nothing to save',
                      message: 'Generate a plan first.',
                      variant: 'error',
                    })
                    return
                  }
                  onSave()
                }}
                type="button"
              >
                Save Today’s Log
              </button>

              <div className="spacer12" />
              <div className="hint">
                Saved logs power Insights. Everything stays on this device (<span className="mono">{todayISO}</span>).
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

