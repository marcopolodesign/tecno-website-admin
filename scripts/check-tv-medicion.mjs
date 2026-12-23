#!/usr/bin/env node
// Control de la medición de arranque de los videos (2026-12-23). Abre una estación con el user-agent de las
// Samsung, demora los videos un tiempo conocido y verifica lo que la tele reporta a tv_reportar:
//   A. Desde Supabase: video_inicio con ms ≥ la demora, video_descarga con peso, resumen en contadores.
//   B. Con el server local caído: el video sale de Supabase, con 1 respaldo.
//   C. Con el server local andando: origen "copia local".
// Uso: npx vite build && npm i --no-save playwright-core && node scripts/check-tv-medicion.mjs   (~45 s)
import http from 'node:http'
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { join, extname } from 'node:path'
import { chromium } from 'playwright-core'

const DIST = process.env.DIST || new URL('../dist/', import.meta.url).pathname
const UA = 'Mozilla/5.0 (SMART-TV; Linux; Tizen 3.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/2.0 Chrome/47.0.2526.69 TV safari/537.36'
const CLIP = readFileSync(new URL('./fixtures/tv-clip.mp4', import.meta.url))
const DEMORA = 1500
const raizPw = join(process.env.HOME || '', 'Library/Caches/ms-playwright')
const chrome = process.env.CHROME || (existsSync(raizPw) ? readdirSync(raizPw).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse()
  .map((d) => join(raizPw, d, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')).find(existsSync) : undefined)
const TIPOS = { '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html' }
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0])
  let f = join(DIST, p)
  if (!extname(p) || !existsSync(f)) f = join(DIST, 'index.html')
  res.writeHead(200, { 'Content-Type': TIPOS[extname(f)] || 'application/octet-stream' })
  res.end(readFileSync(f))
})
await new Promise((r) => server.listen(0, r))
const iso = (ms) => new Date(ms).toISOString()
const ejercicios = [0, 1].map((i) => ({
  code: `EJ000${i}`, name: `Ejercicio ${i}`, rondas: 1, formato: 'AMRAP', sets_reps: '12', rest_time: '60s', trabajo_seg: 600, descanso_seg: 0,
  exercise_order: i + 1, processing_status: 'ready', tv_path: `EJ000${i}/v1/tv.mp4`, poster_path: `EJ000${i}/v1/poster.jpg`,
}))
const linea = (locales) => ({
  id: 4, name: 'LINEA A', modo_demo: false, line_number: 1, location_id: 'x', estacion_seg: 600, transicion_seg: 30, explicacion_seg: 60,
  demo_estacion_seg: 600, demo_transicion_seg: 30, videos_locales: locales, videos_locales_base: 'http://192.168.1.109:8000/videos/',
})
const box = (pos, now) => (pos === 2
  ? { kg: 0, socio: 'Prueba', nombre: 'Prueba', status: 'occupied', ejercicio: ejercicios[0], elementos: [], iniciales: 'P', ejercicios, entered_at: iso(now - 63000), ingreso_at: iso(now - 99000), advances_at: iso(now + 627000), line_position: pos }
  : { status: 'free', elementos: [], ejercicios: [], line_position: pos })

const browser = await chromium.launch({ executablePath: chrome })
async function correr({ locales, localAnda }) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, userAgent: UA })
  const eventos = []; let contadores = {}
  const clip = async (r) => { await new Promise((s) => setTimeout(s, DEMORA)); await r.fulfill({ status: 200, contentType: 'video/mp4', headers: { 'access-control-allow-origin': '*' }, body: CLIP }).catch(() => {}) }
  await ctx.route(/\/realtime\/v1\/|sentry\.io/, (r) => r.abort())
  await ctx.route(/exercise-media\/.*\.mp4/, clip)
  await ctx.route(/192\.168\.1\.109/, (r) => (localAnda ? clip(r) : r.abort()))
  await ctx.route(/\/rest\/v1\/rpc\//, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1], now = Date.now()
    if (fn === 'tv_reportar') { const { p } = JSON.parse(r.request().postData()); eventos.push(...p.eventos); contadores = p.estado.contadores; return r.fulfill({ status: 204, body: '' }) }
    const cuerpo = fn === 'ahora' ? iso(now) : fn === 'tv_resolver' ? { sede: 'Palermo', line_id: 4, location_id: 'x' }
      : fn === 'tv_linea' ? { linea: linea(locales), boxes: [1, 2, 3, 4, 5].map((n) => box(n, now)), confirmando: null } : { fila: [], lineas: [] }
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(cuerpo) })
  })
  const page = await ctx.newPage()
  await page.goto(`http://localhost:${server.address().port}/tv/palermo/a/2`)
  await page.waitForTimeout(38000) // el turno del video es de 30 s: hay que ver arrancar al segundo
  await ctx.close()
  return { inicios: eventos.filter((e) => e.tipo === 'video_inicio'), descargas: eventos.filter((e) => e.tipo === 'video_descarga'), contadores }
}

const fallas = []
const exigir = (ok, texto) => { if (!ok) fallas.push(texto) }
try {
  const [a, b, c] = await Promise.all([correr({ locales: false }), correr({ locales: true, localAnda: false }), correr({ locales: true, localAnda: true })])
  for (const [n, r] of [['A Supabase', a], ['B local caído', b], ['C local', c]]) console.log(n, JSON.stringify([...r.inicios, ...r.descargas].map((e) => [e.mensaje, e.datos])), JSON.stringify(r.contadores.arranque))
  const [ia, ib, ic] = [a, b, c].map((r) => r.inicios[0]?.datos)
  exigir(ia && ia.origen === 'Supabase' && ia.ms >= DEMORA && ia.ms < DEMORA + 2500 && ia.respaldos === 0, 'A: el primer video no reportó su demora desde Supabase')
  exigir(a.descargas[0]?.datos.bytes === CLIP.length && a.descargas[0].datos.ms >= DEMORA, 'A: falta la descarga con su peso y tiempo')
  exigir(a.contadores.arranque?.Supabase?.n >= 1, 'A: falta el resumen en contadores')
  exigir(ib && ib.origen === 'Supabase' && ib.respaldos >= 1 && ib.ms_total >= ib.ms, 'B: con el server caído no reportó el paso a Supabase')
  exigir(ic && ic.origen === 'copia local' && ic.respaldos === 0, 'C: no reportó la copia local')
  for (const r of [a, b, c]) exigir(new Set(r.inicios.map((e) => e.datos.codigo)).size >= 2, 'el segundo ejercicio no reportó su arranque')
} finally { await browser.close(); server.close() }
if (fallas.length) { console.error('✗ check-tv-medicion:\n  - ' + fallas.join('\n  - ')); process.exit(1) }
console.log('✓ check-tv-medicion: OK')
