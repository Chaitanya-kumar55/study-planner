function extractFirstJson(text) {
  if (!text) return null
  
  // Remove common markdown wrappers first
  let cleaned = text
  if (cleaned.includes('```json')) {
    cleaned = cleaned.split('```json')[1]?.split('```')[0] || cleaned
  } else if (cleaned.includes('```')) {
    cleaned = cleaned.split('```')[1]?.split('```')[0] || cleaned
  }
  
  cleaned = cleaned.trim()
  const start = cleaned.indexOf('{')
  const startArr = cleaned.indexOf('[')
  const i0 = startArr !== -1 && (startArr < start || start === -1) ? startArr : start
  if (i0 === -1) {
    console.warn('No JSON brackets found in text:', cleaned.slice(0, 100))
    return null
  }

  // Defensive bracket matching to recover complete JSON
  const open = cleaned[i0]
  const close = open === '[' ? ']' : '}'
  let depth = 0
  let inString = false
  
  for (let i = i0; i < cleaned.length; i++) {
    const ch = cleaned[i]
    
    // Count preceding backslashes to determine if this quote is escaped
    if (ch === '"') {
      let backslashCount = 0
      for (let j = i - 1; j >= 0 && cleaned[j] === '\\'; j--) {
        backslashCount++
      }
      // If even number of backslashes, the quote is not escaped
      if (backslashCount % 2 === 0) {
        inString = !inString
      }
    }
    
    // Only count brackets outside of strings
    if (!inString) {
      if (ch === open) depth += 1
      if (ch === close) depth -= 1
      if (depth === 0) {
        const result = cleaned.slice(i0, i + 1)
        console.log('Extracted JSON:', result.slice(0, 150))
        return result
      }
    }
  }
  
  // If we get here, JSON was incomplete. Return what we found
  console.warn('Warning: Incomplete JSON bracket matching.')
  if (depth > 0) {
    console.warn('Returning partial JSON with auto-closing brackets...')
    // Auto-close the JSON
    const partial = cleaned.slice(i0)
    const closer = close === '}' ? '}' : ']'
    return partial + closer.repeat(depth)
  }
  return null
}

function sanitizeJson(jsonStr) {
  let result = jsonStr.trim()
  console.log('SANITIZE START - input length:', result.length)
  console.log('SANITIZE START - first 100 chars:', JSON.stringify(result.slice(0, 100)))
  
  // Remove any BOM if present
  if (result.charCodeAt(0) === 0xFEFF) {
    console.log('Removing BOM')
    result = result.slice(1)
  }
  
  // CRITICAL: Remove all literal newlines, tabs, and carriage returns OUTSIDE of strings first
  // This is the root cause - the regex below will handle the cleanup
  
  // Protect all string values by replacing them with placeholders FIRST
  // This regex handles multi-line strings (use 's' flag for . to match newlines)
  const strings = []
  let stringIndex = 0
  
  // Match all double-quoted strings, including those with literal newlines inside
  const stringRegex = /"(?:[^"\\]|\\.|[\n\r])*"/gs // Added 's' flag to match newlines
  let lastIndex = 0
  const parts = []
  
  result = result.replace(stringRegex, (match) => {
    console.log(`Found string ${stringIndex}: length=${match.length}, preview=${JSON.stringify(match.slice(0, 40))}`)
    
    // Clean up the string content: remove literal newlines/tabs but keep escaped ones
    let cleaned = match
      .slice(1, -1) // Remove outer quotes
      .replace(/\n/g, ' ') // Replace literal newlines with spaces
      .replace(/\r/g, ' ') // Replace literal carriage returns with spaces
      .replace(/\t/g, ' ') // Replace literal tabs with spaces
    
    strings.push('"' + cleaned + '"')
    const placeholder = `__STR_${stringIndex}__`
    stringIndex++
    return placeholder
  })
  
  console.log(`Found and protected ${stringIndex} strings`)
  console.log('After string replacement:', JSON.stringify(result.slice(0, 100)))
  
  // Now remove all remaining literal newlines/tabs/carriage returns (these are outside strings)
  result = result
    .replace(/\n/g, ' ')
    .replace(/\r/g, ' ')
    .replace(/\t/g, ' ')
  
  console.log('After removing control chars:', JSON.stringify(result.slice(0, 100)))
  
  // Remove any leading text before { or [
  if (!result.startsWith('{') && !result.startsWith('[')) {
    const start = result.search(/[{\[]/)
    if (start > 0) {
      console.log(`Removing ${start} leading characters before JSON: '${result.slice(0, start)}'`)
      result = result.slice(start)
    }
  }
  
  // Fix unquoted property names: word: -> "word":
  const beforePropFix = result
  result = result.replace(/([{,]\s*)([a-zA-Z_$][a-zA-Z0-9_$]*)\s*:/g, (match, p1, p2) => {
    console.log(`Fixing unquoted property: '${match}' -> '${p1}"${p2}":'`)
    return p1 + '"' + p2 + '":'
  })
  
  // Remove excess whitespace
  result = result.replace(/\s+/g, ' ')
  result = result.replace(/\s*:\s*/g, ':')
  result = result.replace(/\s*,\s*/g, ',')
  result = result.replace(/\s*([{}\[\]])\s*/g, '$1')
  
  // Fix missing commas between values
  result = result.replace(/([}\]])\s*([{\[])/g, '$1,$2')
  
  // Remove trailing commas
  result = result.replace(/,([}\]])/g, '$1')
  
  console.log('Before string restoration:', JSON.stringify(result.slice(0, 100)))
  
  // Restore all string placeholders
  result = result.replace(/__STR_(\d+)__/g, (match, index) => {
    const idx = parseInt(index)
    const restored = strings[idx]
    if (!restored) {
      console.error(`ERROR: String ${idx} not found!`)
      return match
    }
    console.log(`Restoring [${idx}]: length=${restored.length}`)
    return restored
  })
  
  console.log('SANITIZE END - output length:', result.length)
  console.log('SANITIZE END - first 100 chars:', JSON.stringify(result.slice(0, 100)))
  return result
}

export default function useGemini() {
  // Simple response cache to reduce API calls
  const responseCache = new Map()
  const CACHE_DURATION = 5 * 60 * 1000 // 5 minutes

  // Request queue to prevent concurrent API calls
  let requestQueue = []
  let isProcessingQueue = false

  function getApiKey() {
    const fromEnv = import.meta.env.VITE_GEMINI_API_KEY
    if (fromEnv) return fromEnv
    try {
      const fromLocal = window.localStorage.getItem('studyflow.geminiKey')
      return fromLocal || ''
    } catch {
      return ''
    }
  }

  // Create a cache key from the prompt
  function getCacheKey(systemHint, userPrompt) {
    return JSON.stringify({ systemHint, userPrompt })
  }

  // Process the request queue to handle one request at a time
  async function processQueue() {
    if (isProcessingQueue || requestQueue.length === 0) return

    isProcessingQueue = true
    while (requestQueue.length > 0) {
      const { execute, resolve, reject } = requestQueue.shift()
      try {
        const result = await execute()
        resolve(result)
      } catch (error) {
        reject(error)
      }
      // Small delay between requests to avoid rate limiting
      if (requestQueue.length > 0) {
        await new Promise((r) => setTimeout(r, 500))
      }
    }
    isProcessingQueue = false
  }

  // Queue a request to be processed sequentially
  async function queueRequest(execute) {
    return new Promise((resolve, reject) => {
      requestQueue.push({ execute, resolve, reject })
      processQueue()
    })
  }

  async function generateJson({ systemHint, userPrompt }) {
    const apiKey = getApiKey()
    if (!apiKey) {
      return {
        ok: false,
        error:
          'Missing VITE_GEMINI_API_KEY. Add it to studyflow/.env and restart dev server (or set key in-app as a fallback).',
      }
    }

    // Check cache first
    const cacheKey = getCacheKey(systemHint, userPrompt)
    const cached = responseCache.get(cacheKey)
    if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
      console.log('Returning cached response')
      return cached.result
    }

    // Queue the request to avoid rate limiting
    return queueRequest(async () => {
      // AI prompt construction:
      // - We give Gemini the app context + strict output contract (JSON only).
      // - We include a schema-like hint to reduce hallucinated keys.
      // - We instruct it to avoid markdown/backticks to keep parsing safe.
      const fullPrompt = [
        'You are StudyFlow, an AI study planner and burnout-aware coach.',
        'Return ONLY valid JSON. No markdown. No backticks. No commentary.',
        systemHint?.trim(),
        '',
        userPrompt?.trim(),
        '',
        'Reminder: output must be JSON only.',
      ]
        .filter(Boolean)
        .join('\n')

      const url =
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' +
        encodeURIComponent(apiKey)

      // Increased retries and more aggressive backoff for rate limiting
      const maxRetries = 5
      let retryCount = 0
      while (retryCount <= maxRetries) {
        try {
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: fullPrompt }] }],
              generationConfig: {
                temperature: 0.4,
                maxOutputTokens: 4096,
              },
            }),
          })

          if (!res.ok) {
            // Handle rate limiting (429) and server errors (502, 503, 504) with exponential backoff
            const isRetryable =
              res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504
            if (isRetryable && retryCount < maxRetries) {
              // More aggressive backoff: 2s, 4s, 8s, 16s, 32s
              const delayMs = Math.pow(2, retryCount + 1) * 1000
              const reason =
                res.status === 429 ? 'rate limited (429)' : `server error (${res.status})`
              console.warn(
                `Request ${reason}. Retrying in ${delayMs}ms... (attempt ${retryCount + 1}/${maxRetries})`
              )
              await new Promise((resolve) => setTimeout(resolve, delayMs))
              retryCount++
              continue
            }
            const msg =
              res.status === 429
                ? 'API rate limit exceeded. Please try again in a few moments.'
                : res.status === 503
                  ? 'Gemini API is temporarily unavailable. Please try again in a moment.'
                  : res.status === 502 || res.status === 504
                    ? 'Network error. Please try again.'
                    : 'Please try again.'
            return { ok: false, error: `Gemini request failed (${res.status}). ${msg}` }
          }

          let data
          try {
            data = await res.json()
          } catch (e) {
            console.error('Failed to parse API response as JSON:', e.message)
            return { ok: false, error: 'API response was invalid. Try again.' }
          }

          // Check for API errors (safety filters, etc.)
          if (data.error) {
            console.error('API error:', data.error)
            return { ok: false, error: `API error: ${data.error.message || 'Unknown error'}` }
          }

          if (!data.candidates || !data.candidates[0]) {
            console.error('No candidates in response:', JSON.stringify(data).slice(0, 200))
            return { ok: false, error: 'AI did not generate a response. Try again.' }
          }

          const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || ''
          
          if (!text) {
            console.error('Empty text in response:', JSON.stringify(data).slice(0, 200))
            return { ok: false, error: 'AI response was empty. Try again.' }
          }

          console.log('Raw AI response:', text)
          console.log('Raw AI response length:', text.length)
          
          // Extract JSON (markdown wrapping is handled in extractFirstJson now)
          let jsonSlice = extractFirstJson(text)
          
          if (!jsonSlice) {
            console.error('No JSON found in response:', text.slice(0, 500))
            return { ok: false, error: 'AI response contained no JSON. Check browser console for details.' }
          }
          
          jsonSlice = jsonSlice.trim()
          console.log('Extracted JSON before sanitize:', jsonSlice)
          console.log('Extracted JSON before sanitize length:', jsonSlice.length)
          console.log('First 100 chars:', JSON.stringify(jsonSlice.slice(0, 100)))
          
          // Log character codes for debugging
          console.log('Char codes 0-10:')
          for (let i = 0; i < Math.min(10, jsonSlice.length); i++) {
            const ch = jsonSlice[i]
            console.log(`  [${i}] = '${ch}' (code ${ch.charCodeAt(0)})`)
          }
          
          // Sanitize the JSON before parsing
          jsonSlice = sanitizeJson(jsonSlice)
          console.log('Sanitized JSON:', jsonSlice)
          console.log('Sanitized JSON length:', jsonSlice.length)
          
          // Debug the exact error position
          if (!jsonSlice.startsWith('{') && !jsonSlice.startsWith('[')) {
            console.error('ERROR: Sanitized JSON does not start with { or [')
            console.error('First 10 chars:', JSON.stringify(jsonSlice.slice(0, 10)))
            for (let i = 0; i < Math.min(10, jsonSlice.length); i++) {
              console.error(`  [${i}] = '${jsonSlice[i]}' (code ${jsonSlice.charCodeAt(i)})`)
            }
          }
          
          let parsed
          try {
            console.log('Attempting JSON.parse...')
            parsed = JSON.parse(jsonSlice)
            console.log('JSON parse successful!')
          } catch (parseErr) {
            console.error('JSON parse error:', parseErr.message)
            const pos = parseInt(parseErr.message.match(/position (\d+)/)?.[1] || '0')
            console.error(`Error at position ${pos}`)
            
            // Show detailed context around error
            const start = Math.max(0, pos - 10)
            const end = Math.min(jsonSlice.length, pos + 10)
            console.error('Context around error:')
            for (let i = start; i < end; i++) {
              const marker = i === pos ? ' <-- ERROR' : ''
              console.error(`  [${i}] = '${jsonSlice[i]}' (code ${jsonSlice.charCodeAt(i)})${marker}`)
            }
            console.error('Context string:', JSON.stringify(jsonSlice.slice(start, end)))
            console.error('Full JSON:', jsonSlice)
            
            // Try removing BOM if present
            if (jsonSlice.charCodeAt(0) === 0xFEFF) {
              console.log('Detected BOM at position 0, removing...')
              jsonSlice = jsonSlice.slice(1)
              try {
                parsed = JSON.parse(jsonSlice)
                console.log('Parse succeeded after removing BOM!')
              } catch (bomErr) {
                console.error('Still failed after BOM removal:', bomErr.message)
                return { ok: false, error: `Invalid JSON: ${parseErr.message}` }
              }
            } else {
              // Try ultra-clean as fallback
              try {
                const ultraClean = jsonSlice
                  .replace(/[\n\r\t]/g, ' ')
                  .replace(/\s+/g, ' ')
                console.log('Attempting ultra-clean parse...')
                parsed = JSON.parse(ultraClean)
                console.log('Ultra-clean parse succeeded!')
              } catch (ultraErr) {
                console.error('Ultra-clean parse also failed:', ultraErr.message)
                return { ok: false, error: `Invalid JSON: ${parseErr.message}` }
              }
            }
          }
          
          // Cache the successful result
          const result = { ok: true, data: parsed }
          responseCache.set(cacheKey, { result, timestamp: Date.now() })
          return result
        } catch (e) {
          console.error('Unexpected error in generateJson:', e)
          return { ok: false, error: 'An unexpected error occurred. Try again.' }
        }
      }
      
      return { ok: false, error: 'Max retries exceeded. Try again later.' }
    })
  }

  return { generateJson }
}

