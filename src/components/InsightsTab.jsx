import { useMemo, useState } from 'react'
import useGemini from '../hooks/useGemini.js'
import BurnoutMeter from './BurnoutMeter.jsx'
import { computeBurnoutScore, lastNDaysISO, riskLabel } from '../utils/burnoutScore.js'

function completionPct(log) {
  const total = Number(log?.plannedTasks) || 0
  const done = Number(log?.completedTasks) || 0
  return total > 0 ? done / total : 0
}

function moodVal(log) {
  return typeof log?.mood === 'number' ? log.mood : null
}

function MoodTrend({ points }) {
  const w = 420
  const h = 110
  const pad = 14
  const xs = points.map((_, i) => pad + (i * (w - pad * 2)) / Math.max(1, points.length - 1))
  const ys = points.map((p) => {
    const v = p == null ? 2 : p
    // mood is 0..4 -> map to low/high
    const t = 1 - v / 4
    return pad + t * (h - pad * 2)
  })

  const d = xs
    .map((x, i) => {
      const y = ys[i]
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(' ')

  return (
    <svg width="100%" viewBox={`0 0 ${w} ${h}`}>
      <path d={d} fill="none" stroke="rgba(91,141,238,0.85)" strokeWidth="3" strokeLinecap="round" />
      {xs.map((x, i) => (
        <circle
          key={i}
          cx={x}
          cy={ys[i]}
          r="6"
          fill={points[i] == null ? 'rgba(232,230,225,0.18)' : 'rgba(91,141,238,0.95)'}
          stroke="rgba(0,0,0,0.35)"
        />
      ))}
    </svg>
  )
}

function BarChart({ values }) {
  const max = 1
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${values.length}, 1fr)`, gap: 10, alignItems: 'end' }}>
      {values.map((v, i) => {
        const h = Math.round((Math.max(0, Math.min(max, v)) / max) * 100)
        const col = v >= 0.7 ? 'var(--success)' : v >= 0.4 ? '#f5c76a' : 'var(--danger)'
        return (
          <div key={i} style={{ display: 'grid', gap: 8 }}>
            <div
              style={{
                height: 86,
                borderRadius: 14,
                border: '1px solid rgba(232,230,225,0.10)',
                background: 'rgba(22,25,32,0.45)',
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'flex-end',
              }}
            >
              <div
                style={{
                  height: `${h}%`,
                  width: '100%',
                  background: `linear-gradient(180deg, ${col}, rgba(22,25,32,0.15))`,
                }}
              />
            </div>
            <div className="mono" style={{ fontSize: 11, color: 'rgba(232,230,225,0.7)', textAlign: 'center' }}>
              {Math.round(v * 100)}%
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default function InsightsTab({ logs, studyPlan, pushToast }) {
  const { generateJson } = useGemini()
  const hasKey =
    Boolean(import.meta.env.VITE_GEMINI_API_KEY) || Boolean(window.localStorage.getItem('studyflow.geminiKey'))
  const [isLoadingAI, setIsLoadingAI] = useState(false)
  const [aiResult, setAiResult] = useState(null)

  const last7Days = useMemo(() => {
    const dates = lastNDaysISO(7, new Date())
    const map = new Map((logs || []).map((l) => [l.date, l]))
    return dates.map((d) => map.get(d) || { date: d, plannedTasks: 0, completedTasks: 0, skippedTasks: 0, plannedMins: 0, studiedMins: 0, mood: null })
  }, [logs])

  const burnout = useMemo(() => computeBurnoutScore(last7Days), [last7Days])
  const label = useMemo(() => riskLabel(burnout.score), [burnout.score])

  const completionSeries = useMemo(() => last7Days.map((l) => completionPct(l)), [last7Days])
  const moodSeries = useMemo(() => last7Days.map((l) => moodVal(l)), [last7Days])

  async function getRecommendations() {
    setIsLoadingAI(true)
    setAiResult(null)

    const systemHint = `
Schema:
{
  "assessment": "string",
  "tips": ["string","string","string"],
  "lighterPlanNext3Days": [
    { "date": "YYYY-MM-DD", "focus": "string", "timeboxMins": 30, "notes": "string" }
  ]
}
Rules:
- JSON only. No markdown/backticks.
- tips must be 3 specific actions (not generic motivational quotes)
- keep lighterPlanNext3Days gentle and realistic
    `.trim()

    // AI prompt construction:
    // We send only the last 7 days (already normalized) + the computed burnout score.
    // That keeps prompt stable and prevents the model from relying on missing fields.
    const userPrompt = `
Here are my last 7 days of study logs (each day includes planned vs studied minutes, tasks completion, skips, and mood 0-4):
${JSON.stringify(last7Days)}

Computed burnout score (0-100): ${burnout.score}
Burnout reasons: ${JSON.stringify(burnout.reasons)}

Also: if no plan exists yet, assume next 3 days should focus on recovery, light review, and setup.
Return JSON in the schema.
    `.trim()

    const res = await generateJson({
      systemHint,
      userPrompt,
      options: { maxOutputTokens: 650, temperature: 0.3, timeoutMs: 20000 },
    })
    if (!res.ok) {
      pushToast({ title: 'AI error', message: res.error, variant: 'error' })
      setIsLoadingAI(false)
      return
    }

    setAiResult(res.data)
    setIsLoadingAI(false)
  }

  return (
    <div>
      <div className="row" style={{ alignItems: 'baseline' }}>
        <div>
          <h2 className="h1" style={{ fontSize: 22 }}>
            Insights
          </h2>
          <p className="subtitle">Burnout detection based on your last 7 days (local logs).</p>
        </div>
      </div>

      <div className="spacer12" />
      <div
        className="card"
        style={{
          borderColor: hasKey ? 'rgba(74,222,128,0.22)' : 'rgba(224,92,92,0.22)',
          background: hasKey
            ? 'linear-gradient(180deg, rgba(74,222,128,0.08), rgba(22,25,32,0.45))'
            : 'linear-gradient(180deg, rgba(224,92,92,0.08), rgba(22,25,32,0.45))',
        }}
      >
        <div className="cardBody">
          <div className="row" style={{ gap: 10 }}>
            <span className="chipDot" style={{ background: hasKey ? 'var(--success)' : 'var(--danger)' }} />
            <div style={{ fontWeight: 800 }}>
              {hasKey ? 'Gemini is connected' : 'Gemini key not detected'}
            </div>
            <div className="right" />
            <div className="hint mono">VITE_GEMINI_API_KEY</div>
          </div>
          {!hasKey ? (
            <div className="hint" style={{ marginTop: 8 }}>
              Add your key to <span className="mono">studyflow/.env</span>, then restart <span className="mono">npm run dev</span>.
            </div>
          ) : null}
        </div>
      </div>

      <div className="divider" />

      <div className="grid2" style={{ alignItems: 'start' }}>
        <BurnoutMeter score={burnout.score} />

        <div className="card">
          <div className="cardBody">
            <h3 className="cardTitle">Why this score?</h3>
            <div className="spacer8" />
            {(burnout.reasons || []).length ? (
              <div style={{ display: 'grid', gap: 10 }}>
                {burnout.reasons.map((r) => (
                  <div key={r} className="chip">
                    <span className="chipDot" style={{ background: label.startsWith('High') ? 'var(--danger)' : 'var(--accent)' }} />
                    {r}
                  </div>
                ))}
              </div>
            ) : (
              <div className="hint">Not enough signals yet. Keep tracking for a few days.</div>
            )}

            <div className="spacer16" />
            <div className="hint">
              Plan loaded: <span className="mono">{studyPlan?.days?.length ? 'yes' : 'no'}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="spacer16" />

      <div className="grid2">
        <div className="card">
          <div className="cardBody">
            <h3 className="cardTitle">Completion (last 7 days)</h3>
            <div className="spacer12" />
            <BarChart values={completionSeries} />
          </div>
        </div>
        <div className="card">
          <div className="cardBody">
            <h3 className="cardTitle">Mood trend</h3>
            <div className="spacer12" />
            <MoodTrend points={moodSeries} />
            <div className="spacer8" />
            <div className="hint">Dots reflect your saved mood check-ins (0–4). Missing days appear dim.</div>
          </div>
        </div>
      </div>

      <div className="spacer16" />
      <div className="row">
        <button className="btn btnBlue" onClick={getRecommendations} disabled={isLoadingAI} type="button">
          Get AI Recommendations
        </button>
        <div className="hint">Uses Gemini and your last 7 days of local logs.</div>
      </div>

      <div className="spacer12" />

      {isLoadingAI ? (
        <div className="card">
          <div className="cardBody" style={{ display: 'grid', gap: 12 }}>
            <div className="skeleton" style={{ height: 18, width: 220 }} />
            <div className="skeleton" style={{ height: 12, width: '92%' }} />
            <div className="skeleton" style={{ height: 12, width: '86%' }} />
            <div className="skeleton" style={{ height: 12, width: '88%' }} />
            <div className="skeleton" style={{ height: 14, width: 180, marginTop: 8 }} />
            <div className="skeleton" style={{ height: 12, width: '90%' }} />
          </div>
        </div>
      ) : aiResult ? (
        <div className="card cardGlow">
          <div className="cardBody" style={{ display: 'grid', gap: 14 }}>
            <div>
              <div className="badge badgeBlue">Assessment</div>
              <div className="spacer8" />
              <div style={{ color: 'rgba(232,230,225,0.9)' }}>{aiResult.assessment}</div>
            </div>

            <div>
              <div className="badge badgeGold">3 actionable tips</div>
              <div className="spacer8" />
              <div style={{ display: 'grid', gap: 10 }}>
                {(aiResult.tips || []).slice(0, 3).map((t, i) => (
                  <div key={i} className="chip">
                    <span className="chipDot" style={{ background: 'var(--accent)' }} />
                    {t}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="badge">Next 3 days (lighter)</div>
              <div className="spacer8" />
              <div style={{ display: 'grid', gap: 10 }}>
                {(aiResult.lighterPlanNext3Days || []).slice(0, 3).map((d) => (
                  <div
                    key={d.date}
                    className="taskChip"
                    style={{ background: 'rgba(91,141,238,0.12)', borderColor: 'rgba(91,141,238,0.28)' }}
                  >
                    <div className="taskTop">
                      <div style={{ fontWeight: 800 }}>{d.date}</div>
                      <div className="mono">{d.timeboxMins}m</div>
                    </div>
                    <div className="taskSub">{d.focus}</div>
                    <div className="taskSub" style={{ color: 'rgba(232,230,225,0.72)' }}>
                      {d.notes}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

