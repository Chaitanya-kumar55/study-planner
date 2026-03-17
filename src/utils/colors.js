export const SUBJECT_COLORS = [
  { bg: 'rgba(200, 169, 110, 0.16)', border: 'rgba(200, 169, 110, 0.35)', dot: '#c8a96e' },
  { bg: 'rgba(91, 141, 238, 0.16)', border: 'rgba(91, 141, 238, 0.35)', dot: '#5b8dee' },
  { bg: 'rgba(74, 222, 128, 0.14)', border: 'rgba(74, 222, 128, 0.3)', dot: '#4ade80' },
  { bg: 'rgba(224, 92, 92, 0.13)', border: 'rgba(224, 92, 92, 0.3)', dot: '#e05c5c' },
  { bg: 'rgba(232, 230, 225, 0.10)', border: 'rgba(232, 230, 225, 0.22)', dot: '#e8e6e1' },
  { bg: 'rgba(164, 107, 255, 0.14)', border: 'rgba(164, 107, 255, 0.3)', dot: '#a46bff' },
  { bg: 'rgba(255, 175, 81, 0.13)', border: 'rgba(255, 175, 81, 0.3)', dot: '#ffaf51' },
]

export function stableHash(str) {
  let h = 0
  for (let i = 0; i < str.length; i++) {
    h = (h << 5) - h + str.charCodeAt(i)
    h |= 0
  }
  return Math.abs(h)
}

export function colorForSubject(subjectName) {
  const idx = stableHash(subjectName || '') % SUBJECT_COLORS.length
  return SUBJECT_COLORS[idx]
}

