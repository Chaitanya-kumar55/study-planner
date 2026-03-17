import fs from 'node:fs'
import path from 'node:path'

function readKey() {
  const envPath = path.join(process.cwd(), '.env')
  const env = fs.readFileSync(envPath, 'utf8')
  const m = env.match(/^VITE_GEMINI_API_KEY=(.+)$/m)
  if (!m || !m[1] || !m[1].trim()) return null
  return m[1].trim()
}

const key = readKey()
if (!key) {
  console.error('Missing VITE_GEMINI_API_KEY in .env')
  process.exit(1)
}

const url =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' +
  encodeURIComponent(key)

const prompt = 'Return ONLY valid JSON exactly: {"ping":"pong"}'

let res
let attempts = 0
const maxAttempts = 3

while (attempts < maxAttempts) {
  attempts++
  console.log(`Attempt ${attempts}/${maxAttempts}...`)
  
  res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0, maxOutputTokens: 32 },
    }),
  })

  if (res.status === 429) {
    if (attempts < maxAttempts) {
      const waitTime = 2000 * attempts // exponential backoff
      console.log(`Rate limited. Waiting ${waitTime}ms...`)
      await new Promise(resolve => setTimeout(resolve, waitTime))
      continue
    }
  }
  break
}

const raw = await res.text()
if (!res.ok) {
  console.error(`HTTP ${res.status}`)
  console.error(raw.slice(0, 500))
  process.exit(2)
}

let data
try {
  data = JSON.parse(raw)
} catch (e) {
  console.error('Gemini returned non-JSON wrapper')
  console.error('Error:', e.message)
  console.error('Raw response:')
  console.error(raw)
  process.exit(3)
}

const out = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || ''
console.log('OK')
console.log(out.slice(0, 200))