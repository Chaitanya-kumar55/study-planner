function stripCodeFences(text) {
  if (!text) return ''
  let cleaned = text.trim()
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```[a-zA-Z]*\s*/, '').replace(/```$/, '').trim()
  }
  return cleaned
}

function extractFirstJson(text) {
  const cleaned = stripCodeFences(text)
  if (!cleaned) return null

  const iObj = cleaned.indexOf('{')
  const iArr = cleaned.indexOf('[')
  const i0 = iArr !== -1 && (iArr < iObj || iObj === -1) ? iArr : iObj
  if (i0 === -1) return null

  const stack = []
  let inString = false
  let escaping = false

  for (let i = i0; i < cleaned.length; i++) {
    const ch = cleaned[i]

    if (inString) {
      if (escaping) {
        escaping = false
        continue
      }
      if (ch === '\\') {
        escaping = true
        continue
      }
      if (ch === '"') inString = false
      continue
    }

    if (ch === '"') {
      inString = true
      continue
    }

    if (ch === '{' || ch === '[') {
      stack.push(ch)
      continue
    }

    if (ch === '}' || ch === ']') {
      const top = stack[stack.length - 1]
      if (!top) break

      const ok =
        (top === '{' && ch === '}') ||
        (top === '[' && ch === ']')

      if (!ok) break

      stack.pop()

      if (stack.length === 0) {
        const candidate = cleaned.slice(i0, i + 1)
        try {
          JSON.parse(candidate)
          return candidate
        } catch {
          continue
        }
      }
    }
  }

  return null
}

// 🔍 Detect truncated responses like: {"days":[{"day":"Wed...
function isLikelyTruncated(text) {
  const t = text.trim()
  return (
    (t.includes('{') || t.includes('[')) &&
    !t.endsWith('}') &&
    !t.endsWith(']')
  )
}

const responseCache = new Map()
const CACHE_DURATION = 5 * 60 * 1000

let requestQueue = []
let isProcessingQueue = false

async function processQueue() {
  if (isProcessingQueue || requestQueue.length === 0) return
  isProcessingQueue = true

  while (requestQueue.length > 0) {
    const { execute, resolve, reject } = requestQueue.shift()
    try {
      resolve(await execute())
    } catch (e) {
      reject(e)
    }
    if (requestQueue.length > 0) {
      await new Promise((r) => setTimeout(r, 150))
    }
  }

  isProcessingQueue = false
}

function queueRequest(execute) {
  return new Promise((resolve, reject) => {
    requestQueue.push({ execute, resolve, reject })
    processQueue()
  })
}

function getApiKey() {
  return import.meta.env.VITE_GEMINI_API_KEY || ''
}

async function geminiGenerate({ apiKey, model, prompt }) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 25000)

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: 2048, // ✅ FIX: prevent truncation
          responseMimeType: 'application/json',
        },
      }),
    }
  )

  clearTimeout(timeout)
  return res
}

export default function useGemini() {
  async function generateJson({ systemHint, userPrompt }) {
    const apiKey = getApiKey()

    if (!apiKey) {
      return { ok: false, error: 'Missing API key' }
    }

    const cacheKey = JSON.stringify({ systemHint, userPrompt })
    const cached = responseCache.get(cacheKey)

    if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
      return cached.result
    }

    return queueRequest(async () => {
      const prompt = [
        'You MUST return strictly valid JSON.',
        'No explanations, no markdown, no extra text.',
        'The JSON must be COMPLETE and properly closed.',
        'Keep the response SHORT and concise.',
        '',
        systemHint || '',
        '',
        userPrompt || '',
      ].join('\n')

      try {
        let res = await geminiGenerate({
          apiKey,
          model: 'gemini-2.5-flash',
          prompt,
        })

        if (!res.ok) {
          const txt = await res.text()
          return { ok: false, error: txt }
        }

        let data = await res.json()
        let text =
          data?.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || '')
            .join('') || ''

        let jsonSlice = extractFirstJson(text)

        // 🚨 FIX: Retry if truncated
        if (!jsonSlice && isLikelyTruncated(text)) {
          const retryPrompt = [
            'Return ONLY valid JSON.',
            'Ensure JSON is COMPLETE.',
            'Make it VERY SHORT.',
            '',
            userPrompt,
          ].join('\n')

          res = await geminiGenerate({
            apiKey,
            model: 'gemini-2.5-flash',
            prompt: retryPrompt,
          })

          if (res.ok) {
            data = await res.json()
            text =
              data?.candidates?.[0]?.content?.parts
                ?.map((p) => p.text || '')
                .join('') || ''

            jsonSlice = extractFirstJson(text)
          }
        }

        // 🔁 Final repair attempt
        if (!jsonSlice) {
          const repairPrompt = [
            'Fix this into valid JSON.',
            'Return ONLY JSON.',
            '',
            text.slice(0, 1000),
          ].join('\n')

          const repairRes = await geminiGenerate({
            apiKey,
            model: 'gemini-2.5-flash',
            prompt: repairPrompt,
          })

          if (repairRes.ok) {
            const repairData = await repairRes.json()
            const repairText =
              repairData?.candidates?.[0]?.content?.parts
                ?.map((p) => p.text || '')
                .join('') || ''

            jsonSlice = extractFirstJson(repairText)
          }
        }

        if (!jsonSlice) {
          return {
            ok: false,
            error: 'Failed to get valid JSON',
            raw: text, // 👈 debug support
          }
        }

        const parsed = JSON.parse(jsonSlice)

        const result = { ok: true, data: parsed }

        responseCache.set(cacheKey, {
          result,
          timestamp: Date.now(),
        })

        return result
      } catch (e) {
        if (e.name === 'AbortError') {
          return { ok: false, error: 'Request timeout' }
        }
        return { ok: false, error: 'Network error' }
      }
    })
  }

  return { generateJson }
}