// O navegador de verdade numa página de mercado de mentira.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import sharp from 'sharp'
import { abrirSites } from '../src/sites.mjs'

test('acha os encartes, ignora logotipo e avisa quando a página cai', { timeout: 240000 }, async () => {
  const foto = (cor) => sharp({ create: { width: 800, height: 1000, channels: 3, background: cor } }).jpeg().toBuffer()
  const arquivos = { '/encarte/1.jpg': await foto('red'), '/encarte/2.jpg': await foto('blue'), '/logo.jpg': await foto('white') }
  const srv = createServer((q, r) => {
    if (q.url === '/fora') return r.writeHead(503).end('fora')
    if (q.url === '/lenta') return r.writeHead(404, { 'content-type': 'text/html' }).end('<body><script>setTimeout(() => { const i = new Image(); i.src = "/encarte/1.jpg"; document.body.append(i) }, 9000)</script>')
    if (arquivos[q.url]) return r.writeHead(200, { 'content-type': 'image/jpeg' }).end(arquivos[q.url])
    r.writeHead(q.url === '/404-com-encarte' ? 404 : 200, { 'content-type': 'text/html' }).end('<img src="/logo.jpg"><img src="/encarte/1.jpg"><div style="height:4000px"></div><img loading="lazy" src="/encarte/2.jpg">')
  })
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
  const base = `http://127.0.0.1:${srv.address().port}`
  const sites = await abrirSites({ executablePath: process.env.CHROMIUM || undefined })
  try {
    const r = await sites.visitar({ id: 'x', urls: [base + '/'], incluir: '/encarte/' })
    assert.deepEqual(r.imagens.map((i) => i.origem.slice(base.length)), ['/encarte/1.jpg', '/encarte/2.jpg'])
    assert.match(r.imagens[0].hash, /^[0-9a-f]{12}$/)
    assert.deepEqual(r.erros, [])
    assert.equal((await sites.visitar({ id: 'x', urls: [base + '/404-com-encarte'], incluir: '/encarte/' })).imagens.length, 2)
    await assert.rejects(sites.visitar({ id: 'x', urls: [base + '/fora'], incluir: '/encarte/' }), /503/)
    // página que só mostra o encarte depois de alguns segundos
    assert.equal((await sites.visitar({ id: 'x', urls: [base + '/lenta'], incluir: '/encarte/' })).imagens.length, 1)
  } finally { await sites.fechar(); srv.close() }
})
