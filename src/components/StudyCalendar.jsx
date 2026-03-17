import { colorForSubject } from '../utils/colors.js'

export default function StudyCalendar({ days }) {
  const cols = (days || []).slice(0, 7)

  return (
    <div className="calendarGrid">
      {cols.map((d) => {
        const dt = new Date(d.date + 'T00:00:00')
        const dayName = dt.toLocaleDateString(undefined, { weekday: 'short' })
        const dateLabel = dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
        return (
          <div key={d.date} className="dayCol">
            <div className="dayHead">
              <p className="dayName">{dayName}</p>
              <div className="dayDate">{dateLabel}</div>
            </div>
            {(d.tasks || []).length === 0 ? (
              <div className="muted" style={{ fontSize: 12 }}>
                Rest / buffer day
              </div>
            ) : (
              (d.tasks || []).map((t, idx) => {
                const c = colorForSubject(t.subject)
                return (
                  <div
                    key={`${d.date}-${idx}-${t.subject}`}
                    className="taskChip"
                    style={{
                      background: c.bg,
                      borderColor: c.border,
                    }}
                  >
                    <div className="taskTop">
                      <div className="row" style={{ gap: 8 }}>
                        <span className="chipDot" style={{ background: c.dot }} />
                        <div style={{ fontWeight: 750, fontSize: 12 }}>{t.subject}</div>
                      </div>
                      <div className="mono" style={{ fontSize: 12, color: 'rgba(232,230,225,0.9)' }}>
                        {t.duration}m
                      </div>
                    </div>
                    <div className="taskSub">{t.topic}</div>
                  </div>
                )
              })
            )}
          </div>
        )
      })}
    </div>
  )
}

