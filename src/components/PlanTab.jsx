import { useMemo, useState } from 'react'
import useGemini from '../hooks/useGemini.js'
import SubjectCard from './SubjectCard.jsx'
import StudyCalendar from './StudyCalendar.jsx'

function toISO(date) {
  if (!date) return ''
  return new Date(date).toISOString().slice(0, 10)
}

function daysUntil(iso) {
  const today = new Date()
  const target = new Date(iso + 'T00:00:00')
  const ms = target.getTime() - new Date(today.toISOString().slice(0, 10) + 'T00:00:00').getTime()
  return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)))
}

export default function PlanTab({
  subjects,
  setSubjects,
  removeSubject,
  studyPlan,
  setStudyPlan,
  pushToast,
}) {
  const { generateJson } = useGemini()
  const [localKeyDraft, setLocalKeyDraft] = useState('')
  const hasKey = Boolean(import.meta.env.VITE_GEMINI_API_KEY) || Boolean(window.localStorage.getItem('studyflow.geminiKey'))

  const [name, setName] = useState('')
  const [examDate, setExamDate] = useState('')
  const [difficulty, setDifficulty] = useState('Medium')
  const [hoursPerDay, setHoursPerDay] = useState(3)

  const [isGenerating, setIsGenerating] = useState(false)

  const canAdd = name.trim().length > 0 && !!examDate && hoursPerDay >= 1 && hoursPerDay <= 10

  const sortedSubjects = useMemo(() => {
    return (subjects || []).slice().sort((a, b) => a.examDate.localeCompare(b.examDate))
  }, [subjects])

  function addSubject() {
    if (!canAdd) return
    const id = Math.random().toString(16).slice(2) + Date.now().toString(16)
    setSubjects((prev) => [
      ...(prev || []),
      {
        id,
        name: name.trim(),
        examDate: toISO(examDate),
        difficulty,
        hoursPerDay: Number(hoursPerDay),
      },
    ])
    setName('')
    setExamDate('')
    setDifficulty('Medium')
    setHoursPerDay(3)
  }

  async function generatePlan() {
    if (!subjects?.length) return
    setIsGenerating(true)

    const subjectSummary = subjects.map((s) => ({
      subject: s.name,
      examDate: s.examDate,
      difficulty: s.difficulty,
      daysRemaining: daysUntil(s.examDate),
      dailyAvailableHours: s.hoursPerDay,
    }))

    const systemHint = `
Schema:
{
  "days": [
    {
      "day": "Mon",
      "date": "YYYY-MM-DD",
      "tasks": [
        { "subject": "string", "duration": 30, "topic": "string" }
      ]
    }
  ]
}
Rules:
- Return 7 days starting from today (inclusive)
- duration is minutes as integer (e.g. 30, 45, 60, 90)
- Keep total planned minutes per day within the user's daily available hours across all subjects (hours * 60)
- Mix subjects across the week, prioritize closer exam dates and higher difficulty
- Include at least 1 lighter/rest buffer day if the schedule is intense
    `.trim()

    // AI prompt construction:
    // We provide structured subject data (JSON) and strict output rules. This reduces hallucinations and
    // helps Gemini return parseable JSON matching our plan renderer.
    const userPrompt = `
Build a 7-day study plan from these subjects:
${JSON.stringify(subjectSummary)}

Return JSON only in the exact schema.
    `.trim()

    const res = await generateJson({
      systemHint,
      userPrompt,
      options: { maxOutputTokens: 700, temperature: 0.25, timeoutMs: 18000 },
    })
    if (!res.ok) {
      pushToast({ title: 'AI error', message: res.error, variant: 'error' })
      setIsGenerating(false)
      return
    }

    const days = Array.isArray(res.data?.days) ? res.data.days : res.data
    if (!Array.isArray(days) || !days.length) {
      pushToast({
        title: 'AI error',
        message: 'Plan response was missing "days". Try again.',
        variant: 'error',
      })
      setIsGenerating(false)
      return
    }

    setStudyPlan({
      generatedAt: new Date().toISOString(),
      days: days.slice(0, 7).map((d) => ({
        day: d.day,
        date: d.date,
        tasks: Array.isArray(d.tasks) ? d.tasks : [],
      })),
    })

    pushToast({ title: 'Plan ready', message: 'AI study plan generated.', variant: 'success' })
    setIsGenerating(false)
  }

  return (
    <div>
      <div className="row" style={{ alignItems: 'baseline' }}>
        <div>
          <h2 className="h1" style={{ fontSize: 22 }}>
            Plan
          </h2>
          <p className="subtitle">Add subjects, then generate a week plan with Gemini.</p>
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
            <div style={{ marginTop: 10, display: 'grid', gap: 10 }}>
              <div className="hint">
                Add your key to <span className="mono">studyflow/.env</span>, then restart <span className="mono">npm run dev</span>.
                If env loading is blocked on your machine, you can use this safe fallback (stored locally on this device):
              </div>
              <div className="row" style={{ gap: 10 }}>
                <input
                  className="input"
                  style={{ maxWidth: 520 }}
                  type="password"
                  placeholder="Paste Gemini API key (stored locally)"
                  value={localKeyDraft}
                  onChange={(e) => setLocalKeyDraft(e.target.value)}
                />
                <button
                  className="btn btnPrimary"
                  type="button"
                  disabled={!localKeyDraft.trim()}
                  onClick={() => {
                    window.localStorage.setItem('studyflow.geminiKey', localKeyDraft.trim())
                    setLocalKeyDraft('')
                    pushToast({ title: 'Saved', message: 'Gemini key saved locally for this browser.', variant: 'success' })
                  }}
                >
                  Save key
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="divider" />

      <div className="grid2">
        <div className="field">
          <div className="label">Subject name</div>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Organic Chemistry"
          />
        </div>
        <div className="field">
          <div className="label">Exam date</div>
          <input className="input" type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} />
        </div>
        <div className="field">
          <div className="label">Difficulty</div>
          <div className="toggleGroup">
            {['Easy', 'Medium', 'Hard'].map((d) => (
              <button
                key={d}
                className={`toggleBtn ${difficulty === d ? 'toggleBtnActive' : ''}`}
                onClick={() => setDifficulty(d)}
                type="button"
              >
                {d}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <div className="label">Daily available hours (1–10)</div>
          <input
            className="input"
            type="number"
            min={1}
            max={10}
            value={hoursPerDay}
            onChange={(e) => setHoursPerDay(e.target.value)}
          />
          <div className="hint">Used to keep each day’s total plan realistic.</div>
        </div>
      </div>

      <div className="spacer12" />
      <div className="row">
        <button className="btn btnPrimary" onClick={addSubject} disabled={!canAdd} type="button">
          Add Subject
        </button>
        <div className="hint">
          Tip: Add multiple subjects. The AI will balance by exam proximity + difficulty.
        </div>
      </div>

      <div className="divider" />

      {(sortedSubjects || []).length === 0 ? (
        <div className="emptyState">
          <div className="emptyArt" />
          <div>
            <div className="h1" style={{ fontSize: 18 }}>
              Add your first subject
            </div>
            <div className="subtitle">Then generate an AI-powered, burnout-aware weekly plan.</div>
          </div>
        </div>
      ) : (
        <div className="gridAuto">
          {sortedSubjects.map((s) => (
            <SubjectCard key={s.id} subject={s} onRemove={removeSubject} />
          ))}
        </div>
      )}

      <div className="spacer16" />

      <div className="row">
        <button className="btn btnBlue" disabled={!subjects?.length || isGenerating} onClick={generatePlan} type="button">
          Generate Study Plan with AI
        </button>
        {studyPlan?.generatedAt ? (
          <div className="hint">
            Last generated: <span className="mono">{new Date(studyPlan.generatedAt).toLocaleString()}</span>
          </div>
        ) : (
          <div className="hint">No plan generated yet.</div>
        )}
      </div>

      <div className="spacer12" />

      {isGenerating ? (
        <div className="calendarGrid">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="dayCol">
              <div className="dayHead">
                <div className="skeleton" style={{ height: 14, width: 80 }} />
                <div className="skeleton" style={{ height: 12, width: 56 }} />
              </div>
              {Array.from({ length: 3 }).map((__, j) => (
                <div key={j} className="skeleton" style={{ height: 54, borderRadius: 14, marginBottom: 10 }} />
              ))}
            </div>
          ))}
        </div>
      ) : studyPlan?.days?.length ? (
        <StudyCalendar days={studyPlan.days} />
      ) : null}
    </div>
  )
}

