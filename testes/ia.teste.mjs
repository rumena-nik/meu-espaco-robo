import { test } from 'node:test'
import assert from 'node:assert/strict'
import { criarLeitor, MODELOS } from '../src/ia.mjs'
import { buscarTempo } from '../src/tempo.mjs'

const esperar = async () => {}
const ok = (itens, extra) => Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ itens }) }] }, ...extra }] })
const cafe = [{ nome: 'Café 500g', preco: 19.9 }]
const leitor = (buscar) => criarLeitor({ chave: 'x', hoje: '2026-12-21', buscar, esperar })

test('lê duas vezes e verifica', async () => {
  let n = 0
  assert.deepEqual(await leitor(async () => (n++, ok(cafe)))('image/jpeg', ''), [{ nome: 'Café 500g', preco: 19.9, conferir: false }])
  assert.equal(n, 2)
})
test('cota acabou: usa o modelo reserva', async () => {
  const usados = []
  const r = await leitor(async (u) => { const m = MODELOS.find((x) => u.includes(x + ':')); usados.push(m); return m === MODELOS[0] ? new Response('', { status: 429 }) : ok(cafe) })('image/jpeg', '')
  assert.equal(r.length, 1)
  assert.deepEqual(usados, [MODELOS[0], MODELOS[0], MODELOS[1], MODELOS[1]])
})
test('as duas cotas acabaram: avisa', async () => {
  await assert.rejects(leitor(async () => new Response('', { status: 429 }))('image/jpeg', ''), (e) => e.semCota === true)
})
test('falha passageira: tenta de novo', async () => {
  let n = 0
  assert.equal((await leitor(async () => (++n === 1 ? new Response('', { status: 503 }) : ok(cafe)))('image/jpeg', '')).length, 1)
})
test('resposta cortada não é aceita', async () => {
  await assert.rejects(leitor(async () => ok(cafe, { finishReason: 'MAX_TOKENS' }))('image/jpeg', ''))
})
test('tempo: aceita o bom e recusa o estranho', async () => {
  const daily = (max) => ({ time: ['2026-12-21'], weather_code: [1], temperature_2m_max: [max], temperature_2m_min: [22], sunrise: ['2026-12-21T05:05'], sunset: ['2026-12-21T18:35'] })
  const t = (max) => buscarTempo({ hoje: '2026-12-21', esperar, buscar: async () => Response.json({ daily: daily(max) }) })
  const [d] = await t(30)
  assert.equal(d.max, 30); assert.equal(d.nascerSol, '05:05')
  await assert.rejects(t(300)); await assert.rejects(t(null))
})
