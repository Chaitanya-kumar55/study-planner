import { clamp, riskLabel } from '../utils/burnoutScore.js'

function colorForScore(score) {
  if (score >= 70) return 'var(--danger)'
  if (score >= 40) return '#f5c76a'
  return 'var(--success)'
}

export default function BurnoutMeter({ score }) {
  const s = clamp(Number(score) || 0, 0, 100)
  const label = riskLabel(s)
  const stroke = colorForScore(s)

  // Arc gauge from -180° to 0°.
  const size = 240
  const cx = size / 2
  const cy = size / 2
  const r = 92
  const start = Math.PI
  const end = 0
  const angle = start + (end - start) * (s / 100)

  const x = cx + r * Math.cos(angle)
  const y = cy + r * Math.sin(angle)
  const largeArc = s > 50 ? 1 : 0

  const basePath = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`
  const valuePath = `M ${cx - r} ${cy} A ${r} ${r} 0 ${largeArc} 1 ${x} ${y}`

  return (
    <div className="card cardGlow">
      <div className="cardBody">
        <div className="row" style={{ alignItems: 'center' }}>
          <div>
            <h3 className="cardTitle">Burnout risk</h3>
            <div className="subtitle" style={{ marginTop: 6 }}>
              {label}
            </div>
          </div>
          <div className="right" />
          <div style={{ position: 'relative' }}>
            <div
              title="Score combines completion, skips, mood, and planned vs actual study minutes (last 7 days)."
              style={{
                position: 'absolute',
                right: 0,
                top: -6,
                width: 34,
                height: 34,
                borderRadius: 12,
                border: '1px solid rgba(232,230,225,0.12)',
                background: 'rgba(22,25,32,0.55)',
                display: 'grid',
                placeItems: 'center',
                color: 'rgba(232,230,225,0.85)',
                cursor: 'help',
                userSelect: 'none',
              }}
              aria-label="Help"
            >
              ?
            </div>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
              <path d={basePath} stroke="rgba(232,230,225,0.12)" strokeWidth="14" fill="none" strokeLinecap="round" />
              <path d={valuePath} stroke={stroke} strokeWidth="14" fill="none" strokeLinecap="round" />
              <circle cx={x} cy={y} r="7" fill={stroke} />
              <text
                x="50%"
                y="56%"
                dominantBaseline="middle"
                textAnchor="middle"
                fill="rgba(232,230,225,0.92)"
                fontSize="32"
                fontWeight="800"
                fontFamily="DM Sans, system-ui, sans-serif"
              >
                {Math.round(s)}
              </text>
              <text
                x="50%"
                y="72%"
                dominantBaseline="middle"
                textAnchor="middle"
                fill="rgba(232,230,225,0.65)"
                fontSize="12"
                fontFamily="DM Sans, system-ui, sans-serif"
              >
                score / 100
              </text>
            </svg>
          </div>
        </div>
      </div>
    </div>
  )
}

