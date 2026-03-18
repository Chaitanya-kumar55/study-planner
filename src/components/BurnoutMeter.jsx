import { clamp, riskLabel } from '../utils/burnoutScore.js'

function colorForScore(score) {
  if (score >= 70) return 'var(--danger)'
  if (score >= 40) return '#f5c76a'
  return 'var(--success)'
}

export default function BurnoutMeter({ score }) {
  const s = clamp(Number(score) || 0, 0, 100)
  const label = riskLabel(s)
  const col = colorForScore(s)
  const needleDeg = -90 + (s / 100) * 180

  return (
    <div className="card cardGlow">
      <div className="cardBody">
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div style={{ minWidth: 0 }}>
            <h3 className="cardTitle">Burnout risk</h3>
            <div className="subtitle" style={{ marginTop: 6 }}>
              {label}
            </div>
            <div className="spacer8" />
            <div className="burnoutMeta">
              <span className="badge">
                <span className="muted">Score</span>
                <span className="mono" style={{ color: 'rgba(232,230,225,0.92)' }}>
                  {Math.round(s)}/100
                </span>
              </span>
              <div className="burnoutHelp">
                <button className="iconBtn" type="button" aria-label="How burnout is computed">
                  ?
                </button>
                <div className="burnoutTooltip" role="tooltip">
                  Score combines: completion %, consecutive skips, recent mood, and studied vs planned minutes (last 7
                  days).
                </div>
              </div>
            </div>
          </div>

          <div className="right" />

          <div className="burnoutGauge" style={{ ['--needleDeg']: `${needleDeg}deg`, ['--riskColor']: col }}>
            <div className="burnoutSegments" aria-hidden="true">
              <div className="burnoutSeg burnoutSegLow" />
              <div className="burnoutSeg burnoutSegMid" />
              <div className="burnoutSeg burnoutSegHigh" />
            </div>
            <div className="burnoutNeedle" aria-hidden="true" />
            <div className="burnoutCenter" aria-hidden="true" />
          </div>
        </div>
      </div>
    </div>
  )
}

