export function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n))
}

export function getISODateLocal(date) {
  const y = date.getFullYear()
  const m = `${date.getMonth() + 1}`.padStart(2, '0')
  const d = `${date.getDate()}`.padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function lastNDaysISO(n, endDate = new Date()) {
  const out = []
  for (let i = n - 1; i >= 0; i--) {
    const dt = new Date(endDate)
    dt.setDate(dt.getDate() - i)
    out.push(getISODateLocal(dt))
  }
  return out
}

export function computeBurnoutScore(last7Logs) {
  const logs = (last7Logs || []).slice().sort((a, b) => a.date.localeCompare(b.date))
  if (!logs.length) {
    return { score: 0, reasons: [] }
  }

  let score = 0
  const reasons = []

  const completionRates = logs.map((l) => {
    const total = Number(l.plannedTasks) || 0
    const done = Number(l.completedTasks) || 0
    return total > 0 ? done / total : 0
  })

  const daysBelowHalf = completionRates.filter((r) => r < 0.5).length
  if (daysBelowHalf >= 3) {
    score += 30
    reasons.push('Completion rate under 50% on 3+ days')
  }

  let consecutiveFullySkipped = 0
  let maxConsecutiveFullySkipped = 0
  for (const l of logs) {
    const total = Number(l.plannedTasks) || 0
    const skipped = Number(l.skippedTasks) || 0
    const completed = Number(l.completedTasks) || 0
    const fullySkipped = total > 0 && skipped === total && completed === 0
    if (fullySkipped) {
      consecutiveFullySkipped += 1
      maxConsecutiveFullySkipped = Math.max(maxConsecutiveFullySkipped, consecutiveFullySkipped)
    } else {
      consecutiveFullySkipped = 0
    }
  }
  if (maxConsecutiveFullySkipped >= 2) {
    score += 25
    reasons.push('2+ consecutive days fully skipped')
  }

  const last3 = logs.slice(-3)
  const moodVals = last3.map((l) => (typeof l.mood === 'number' ? l.mood : null)).filter((v) => v != null)
  if (moodVals.length >= 2) {
    const avgMood = moodVals.reduce((a, b) => a + b, 0) / moodVals.length
    if (avgMood < 2) {
      score += 25
      reasons.push('Low mood average in last 3 days')
    }
  }

  const hourRates = logs.map((l) => {
    const planned = Number(l.plannedMins) || 0
    const studied = Number(l.studiedMins) || 0
    return planned > 0 ? studied / planned : 0
  })
  const hoursLow = hourRates.filter((r) => r < 0.5).length
  if (hoursLow >= 4) {
    score += 20
    reasons.push('Study time under 50% of planned on most days')
  }

  return { score: clamp(score, 0, 100), reasons }
}

export function riskLabel(score) {
  if (score >= 70) return 'High Risk - Take a Break'
  if (score >= 40) return 'Moderate Risk'
  return 'Low Risk'
}

