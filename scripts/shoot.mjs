// Скриншоты через Chrome DevTools Protocol, без внешних зависимостей.
//
//   node scripts/shoot.mjs --w 1440 --h 900 --out shots/1440.png
//   node scripts/shoot.mjs --w 390 --h 844 --full --out shots/390-full.png
//   node scripts/shoot.mjs --pdf resume.pdf
//   node scripts/shoot.mjs --click "[data-state=tobe]" --out shots/tobe.png
//
// Размер задаётся флагом --window-size при запуске браузера: эмуляция метрик
// через Emulation.setDeviceMetricsOverride в headless ломает захват поверхности.
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'

const args = process.argv.slice(2)
const getArg = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i === -1 ? fallback : args[i + 1]
}
const hasFlag = (name) => args.includes(`--${name}`)

const root = resolve(process.cwd())
const port = Number(getArg('port', 8200 + (process.pid % 600)))
const width = Number(getArg('w', 1440))
const height = Number(getArg('h', 900))
const out = getArg('out', `shots/${width}.png`)
const fullPage = hasFlag('full')
const scrollTo = getArg('scroll', null)
const pdfPath = getArg('pdf', null)
const waitMs = Number(getArg('wait', 500))
const clipArg = getArg('clip', null)
const clickSel = getArg('click', null)
const evalJs = getArg('js', null)

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
}

const server = createServer(async (req, res) => {
  try {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0])
    const filePath = join(root, urlPath === '/' ? 'index.html' : urlPath)
    if (!filePath.startsWith(root)) return res.writeHead(403).end('forbidden')
    const body = await readFile(filePath)
    res.writeHead(200, {
      'Content-Type': TYPES[extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    })
    res.end(body)
  } catch {
    res.writeHead(404).end('not found')
  }
})
await new Promise((r) => server.listen(port, '127.0.0.1', r))

const candidates = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
]
const browser = candidates.find((p) => existsSync(p))
if (!browser) {
  console.error('Браузер не найден')
  process.exit(1)
}

const profile = join(tmpdir(), `cdp-shoot-${process.pid}`)
const child = spawn(
  browser,
  [
    '--headless',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--hide-scrollbars',
    '--enable-unsafe-swiftshader',
    '--force-device-scale-factor=1',
    `--window-size=${width + 26},${height + 93}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
)

let wsUrl
for (let i = 0; i < 200 && !wsUrl; i++) {
  try {
    const txt = await readFile(join(profile, 'DevToolsActivePort'), 'utf8')
    const p = txt.split('\n')[0]
    const j = await (await fetch(`http://127.0.0.1:${p}/json/version`)).json()
    wsUrl = j.webSocketDebuggerUrl
  } catch {}
  if (!wsUrl) await new Promise((r) => setTimeout(r, 200))
}
if (!wsUrl) throw new Error('CDP не поднялся')

const ws = new WebSocket(wsUrl)
await new Promise((r, j) => {
  ws.addEventListener('open', r, { once: true })
  ws.addEventListener('error', j, { once: true })
})

let seq = 0
const pending = new Map()
const events = []
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data)
  if (msg.id && pending.has(msg.id)) {
    const { resolve: res, reject: rej } = pending.get(msg.id)
    pending.delete(msg.id)
    msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result)
  } else if (msg.method) events.push(msg)
})
const send = (method, params = {}, sessionId) =>
  new Promise((res, rej) => {
    const id = ++seq
    pending.set(id, { resolve: res, reject: rej })
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }))
  })

const targets = await send('Target.getTargets')
const pageTarget = targets.targetInfos.find((t) => t.type === 'page')
const { sessionId } = await send('Target.attachToTarget', {
  targetId: pageTarget.targetId,
  flatten: true,
})
const call = (m, p) => send(m, p, sessionId)

await call('Page.enable')
await call('Runtime.enable')
await call('Log.enable')
// Снимаем при выключенной анимации: headless может не перерисовать в кадр слои,
// попавшие в композитор из-за анимации входа.
await call('Emulation.setEmulatedMedia', {
  features: [{ name: 'prefers-reduced-motion', value: hasFlag('motion') ? 'no-preference' : 'reduce' }],
})

// Окно headless не сжимается ниже ~492px: для узких ширин переключаемся на
// мобильную эмуляцию метрик (для десктопных ширин она ломает захват — потому
// только здесь).
if (width < 500) {
  await call('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
    screenWidth: width,
    screenHeight: height,
  })
  await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
}

// Относительный путь обслуживается локальным сервером, абсолютный URL
// открывается как есть — так проверяется уже опубликованная страница.
const targetArg = getArg('url', 'index.html')
const url = /^https?:\/\//.test(targetArg)
  ? targetArg
  : `http://127.0.0.1:${port}/${targetArg.replace(/^\/+/, '')}`
await call('Page.navigate', { url })
await new Promise((r) => {
  const started = Date.now()
  const t = setInterval(() => {
    if (events.some((e) => e.method === 'Page.loadEventFired') || Date.now() - started > 9000) {
      clearInterval(t)
      r()
    }
  }, 100)
})

const ready = await call('Runtime.evaluate', {
  expression: `(async () => {
    if (document.fonts) await document.fonts.ready;
    await Promise.all([...document.images].map(img => img.complete ? null : new Promise(r => { img.onload = img.onerror = r })));
    await new Promise(r => setTimeout(r, 250));
    if (document.getAnimations) document.getAnimations().forEach(a => { try { a.finish() } catch {} });
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { fonts: document.fonts.status, imgs: [...document.images].map(i => i.naturalWidth), vw: innerWidth, vh: innerHeight };
  })()`,
  awaitPromise: true,
  returnByValue: true,
})
console.log('ready:', JSON.stringify(ready.result.value))

if (evalJs) {
  await call('Runtime.evaluate', { expression: evalJs, awaitPromise: true })
  await new Promise((r) => setTimeout(r, waitMs))
}
if (clickSel) {
  await call('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(clickSel)})?.click()` })
  await new Promise((r) => setTimeout(r, 450))
}
if (scrollTo) {
  await call('Runtime.evaluate', {
    expression: `(() => { const el = document.querySelector('${scrollTo}'); if (!el) return 'no el'; const y = el.getBoundingClientRect().top + window.scrollY - 72; window.scrollTo({ top: y, behavior: 'instant' }); return window.scrollY })()`,
  })
  await new Promise((r) => setTimeout(r, waitMs))
  await call('Runtime.evaluate', { expression: 'new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))', awaitPromise: true })
  await new Promise((r) => setTimeout(r, 250))
}

await mkdir(resolve(out, '..'), { recursive: true })

if (pdfPath) {
  const { data } = await call('Page.printToPDF', {
    printBackground: true,
    preferCSSPageSize: true,
  })
  await writeFile(pdfPath, Buffer.from(data, 'base64'))
  console.log(`PDF: ${pdfPath}`)
} else {
  let clip
  if (clipArg) {
    const [cx, cy, cw, ch] = clipArg.split(",").map(Number)
    clip = { x: cx, y: cy, width: cw, height: ch, scale: 1 }
  } else if (fullPage) {
    const metrics = await call('Page.getLayoutMetrics')
    const cs = metrics.cssContentSize
    clip = { x: 0, y: 0, width: Math.ceil(cs.width), height: Math.ceil(cs.height), scale: 1 }
  }
  const viewClip = clip || { x: 0, y: 0, width, height, scale: 1 }
  const shot = await call('Page.captureScreenshot', {
    format: 'png',
    clip: viewClip,
    captureBeyondViewport: !!clip,
  })
  await writeFile(out, Buffer.from(shot.data, 'base64'))
  console.log(`PNG: ${out} — ${width}×${fullPage ? 'full' : height}`)
}

const probe = await call('Runtime.evaluate', {
  expression: `JSON.stringify({
    vw: innerWidth, vh: innerHeight,
    scrollW: document.documentElement.scrollWidth,
    docH: document.documentElement.scrollHeight,
    jsErrors: (window.__errs || []),
    overflow: [...document.querySelectorAll('body *')].filter(el => {
      const r = el.getBoundingClientRect()
      const p = getComputedStyle(el).position
      return r.width > 0 && p !== 'fixed' && p !== 'absolute' &&
        (r.right > document.documentElement.clientWidth + 2 || r.left < -2)
    }).slice(0, 8).map(el => el.tagName + '.' + String(el.className).slice(0, 30) + ' →' + Math.round(el.getBoundingClientRect().right))
  })`,
  returnByValue: true,
})
console.log(probe.result.value)

ws.close()
child.kill()
server.close()
process.exit(0)
