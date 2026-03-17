import { colorForSubject } from '../utils/colors.js'

function daysBetween(startISO, endISO) {
  const s = new Date(startISO + 'T00:00:00')
  const e = new Date(endISO + 'T00:00:00')
  const ms = e.getTime() - s.getTime()
  return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)))
}

export default function SubjectCard({ subject, onRemove }) {
  const todayISO = new Date().toISOString().slice(0, 10)
  const daysRemaining = subject?.examDate ? daysBetween(todayISO, subject.examDate) : 0
  const color = colorForSubject(subject.name)

  const badgeClass =
    subject.difficulty === 'Hard'
      ? 'badgeDanger'
      : subject.difficulty === 'Medium'
        ? 'badgeBlue'
        : 'badgeGold'

  return (
    <div className="card cardGlow">
      <div className="cardBody">
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div style={{ display: 'grid', gap: 8, minWidth: 0 }}>
            <h3 className="cardTitle" style={{ marginRight: 10 }}>
              {subject.name}
            </h3>
            <div className="row" style={{ gap: 10 }}>
              <span className={`badge ${badgeClass}`}>
                <span className="chipDot" style={{ background: color.dot }} />
                {subject.difficulty}
              </span>
              <span className="badge">
                <span className="muted">Days left</span>
                <span className="mono">{daysRemaining}</span>
              </span>
              <span className="badge">
                <span className="muted">Daily</span>
                <span className="mono">{subject.hoursPerDay}h</span>
              </span>
            </div>
          </div>
          <div className="right" />
          <button className="iconBtn" onClick={() => onRemove(subject.id)} aria-label="Remove subject">
            ✕
          </button>
        </div>
      </div>
    </div>
  )
}

