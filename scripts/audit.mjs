// Аудит страницы: контраст WCAG, тап-таргеты, заголовки, alt.
//   node scripts/audit.mjs --w 1440
//   node scripts/audit.mjs --w 390
// Поднимает локальный сервер, открывает страницу в headless-браузере через CDP
// и считает всё по вычисленным стилям. Без внешних зависимостей.
import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { join, resolve, extname } from 'node:path'
import { tmpdir } from 'node:os'
import { createServer } from 'node:http'
import { existsSync } from 'node:fs'

const args = process.argv.slice(2)
const getArg = (n, d) => { const i = args.indexOf(`--${n}`); return i === -1 ? d : args[i + 1] }
const width = Number(getArg('w', 1440))
const root = resolve(process.cwd())

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff': 'font/woff', '.woff2': 'font/woff2' }
const server = createServer(async (req, res) => {
  try {
    const p = decodeURIComponent((req.url || '/').split('?')[0])
    const f = join(root, p === '/' ? 'index.html' : p)
    if (!f.startsWith(root)) return res.writeHead(403).end('forbidden')
    const b = await readFile(f)
    res.writeHead(200, { 'Content-Type': TYPES[extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' })
    res.end(b)
  } catch { res.writeHead(404).end('not found') }
})
const port = 8400 + (process.pid % 400)
await new Promise(r => server.listen(port, '127.0.0.1', r))

const browser = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(p => existsSync(p))
if (!browser) { console.error('Браузер не найден'); process.exit(1) }

const profile = join(tmpdir(), `cdp-audit-${process.pid}`)
const winW = width < 500 ? width : width + 26
const child = spawn(browser, ['--headless', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', `--window-size=${winW},1000`, 'about:blank'], { stdio: 'ignore' })

let wsUrl
for (let i = 0; i < 200 && !wsUrl; i++) {
  try { const t = await readFile(join(profile, 'DevToolsActivePort'), 'utf8'); const p = t.split('\n')[0]; const j = await (await fetch(`http://127.0.0.1:${p}/json/version`)).json(); wsUrl = j.webSocketDebuggerUrl } catch {}
  if (!wsUrl) await new Promise(r => setTimeout(r, 200))
}
const ws = new WebSocket(wsUrl)
await new Promise((r, j) => { ws.addEventListener('open', r, { once: true }); ws.addEventListener('error', j, { once: true }) })
let seq = 0
const pend = new Map()
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const { res, rej } = pend.get(m.id); pend.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result) } })
const send = (method, params = {}, sid) => new Promise((res, rej) => { const id = ++seq; pend.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params, ...(sid ? { sessionId: sid } : {}) })) })
const tg = await send('Target.getTargets')
const pt = tg.targetInfos.find(t => t.type === 'page')
const { sessionId } = await send('Target.attachToTarget', { targetId: pt.targetId, flatten: true })
const call = (m, p) => send(m, p, sessionId)

await call('Page.enable')
await call('Runtime.enable')
if (width < 500) {
  await call('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false })
  await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
}
await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
await call('Page.navigate', { url: `http://127.0.0.1:${port}/index.html` })
await new Promise(r => setTimeout(r, 2200))

const script = await readFile(join(root, 'scripts', 'audit-body.js'), 'utf8')
const r = await call('Runtime.evaluate', { expression: script, awaitPromise: true, returnByValue: true })
if (r.exceptionDetails) { console.error('JS error:', r.exceptionDetails.exception?.description); process.exit(1) }
const d = JSON.parse(r.result.value)

const pad = (s, n) => String(s).padEnd(n)
console.log(`\n  Ширина: ${d.vw}px · scrollW ${d.scrollW} · высота ${d.docH}`)
console.log(`  Контраст ниже AA: ${d.contrastCount}`)
d.contrastIssues.forEach(x => console.log(`    ${x[0]} ${x[1]} → ${x[2]}:1 (нужно ${x[3]}) ${x[4]} «${x[5]}»`))
console.log(`  Тап-таргеты < 44px: ${d.tapIssues.length}`)
d.tapIssues.forEach(x => console.log(`    ${x[0]}×${x[1]} «${x[2]}» .${x[3]}`))
console.log(`  h1: ${d.h1Count} · пропуски уровней: ${d.headingSkips.length ? d.headingSkips.join(', ') : 'нет'}`)
console.log(`  Изображений без alt: ${d.imgsWithoutAlt} из ${d.imgCount}`)
console.log(`  Ошибки JS: ${d.jsErrors.length ? d.jsErrors.join('; ') : 'нет'}\n`)

ws.close(); child.kill(); server.close()
process.exit(d.contrastCount > 0 || d.tapIssues.length > 0 || d.headingSkips.length ? 1 : 0)
