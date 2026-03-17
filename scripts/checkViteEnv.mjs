const res = await fetch('http://localhost:5173/@vite/env')
const t = await res.text()
console.log('status', res.status)
console.log('contains_name', t.includes('VITE_GEMINI_API_KEY'))


