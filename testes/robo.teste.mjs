// O robô inteiro, com mercado, IA e tempo de mentira, em vários dias seguidos.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { executar } from '../src/coletar.mjs'
import { validar } from '../src/validar.mjs'

const mercados = [{ id: 'a', urls: ['https://a'] }, { id: 'b', urls: ['https://b'] }]
const img = (hash, origem = 'https://x/' + hash) => ({ hash, origem, mime: 'image/jpeg', dados: hash })
const falha = (m) => { throw new Error(m) }

async function mundo() {
  const pasta = (await mkdtemp(tmpdir() + '/robo-')) + '/'
  const lidas = []
  const abrir = async (n) => JSON.parse(await readFile(pasta + n, 'utf8'))
  const dia = async (d, sites, textos, tempo = async () => [{ dia: d }]) => {
    lidas.length = 0
    const status = await executar({
      mercados, pasta, tempo, agora: new Date(d + 'T11:00:00Z'),
      visitar: async (m) => (typeof sites[m.id] === 'function' ? sites[m.id]() : { imagens: sites[m.id], erros: [] }),
      ler: textos && (async (_, h) => { lidas.push(h); return typeof textos[h] === 'function' ? textos[h]() : textos[h] }),
    })
    assert.deepEqual(await validar(pasta, mercados), [])
    return status
  }
  return { pasta, lidas, abrir, dia }
}
const cafe = (preco, validade) => ({ nome: 'Café Pilão 500g', preco, conferir: false, ...(validade ? { validade } : {}) })
const arroz = { nome: 'Arroz 5kg', preco: 27, conferir: false }

test('dias seguidos: reaproveita, atualiza, avisa promoção', async () => {
  const w = await mundo()
  let s = await w.dia('2026-12-21', { a: [img('h1')], b: [img('h2')] }, { h1: [cafe(20)], h2: [arroz] })
  assert.ok(s.fontes.a.ok && s.fontes.b.ok && s.fontes.tempo.ok)
  assert.equal((await w.abrir('promocoes.json')).itens.length, 0)

  s = await w.dia('2026-12-22', { a: [img('h3')], b: [img('h2')] }, { h3: [cafe(15), { nome: 'Leite 1L', preco: 5, conferir: false }] })
  assert.deepEqual(w.lidas, ['h3'], 'só o encarte novo gasta IA')
  assert.equal(s.fontes.b.reaproveitadas, 1)
  assert.deepEqual((await w.abrir('promocoes.json')).itens.map((p) => [p.nome, p.tipo]), [['Café Pilão 500g', 'baixou'], ['Leite 1L', 'entrou']])
  assert.equal((await w.abrir('precos.json')).itens.find((i) => i.nome === 'Arroz 5kg').desde, '2026-12-21')
})

test('site fora do ar: mantém os preços bons só enquanto valem', async () => {
  const w = await mundo(), fora = () => falha('caiu')
  await w.dia('2026-12-21', { a: [img('h1')], b: [img('h2')] }, { h1: [cafe(20, '2026-12-22')], h2: [arroz] })
  const s = await w.dia('2026-12-22', { a: fora, b: fora }, {}, fora)
  assert.equal(s.fontes.a.ok, false); assert.equal(s.fontes.tempo.ok, false)
  assert.equal((await w.abrir('precos.json')).itens.length, 2)
  assert.equal((await w.abrir('precos.json')).encartes.a.imagens.length, 1)
  assert.equal((await w.abrir('tempo.json')).dias[0].dia, '2026-12-21', 'mantém a última previsão')
  await w.dia('2026-12-23', { a: fora, b: fora }, {})
  assert.deepEqual((await w.abrir('precos.json')).itens.map((i) => i.nome), ['Arroz 5kg'], 'o café venceu')
  await w.dia('2026-12-25', { a: fora, b: fora }, {})
  assert.equal((await w.abrir('precos.json')).itens.length, 0, 'sem validade: no máximo 3 dias')
})

test('cota acaba no meio: guarda o que leu e continua no dia seguinte', async () => {
  const w = await mundo(), semCota = () => { throw Object.assign(new Error('cota'), { semCota: true }) }
  let s = await w.dia('2026-12-21', { a: [img('h1'), img('h2')], b: [img('h3')] }, { h1: [cafe(20)], h2: semCota })
  assert.equal(s.fontes.a.pendentes, 1); assert.equal(s.fontes.b.pendentes, 1)
  assert.deepEqual(w.lidas, ['h1', 'h2'], 'depois da cota não insiste')
  s = await w.dia('2026-12-22', { a: [img('h1'), img('h2')], b: [img('h3')] }, { h2: [arroz], h3: [arroz] })
  assert.deepEqual(w.lidas, ['h2', 'h3']); assert.ok(s.fontes.a.ok)
  assert.equal((await w.abrir('promocoes.json')).itens.length, 0, 'página antiga lida depois não é promoção nova')
})

test('leitura fraca ganha uma segunda chance, uma vez só', async () => {
  const w = await mundo(), sites = { a: [img('h1')], b: [img('h2')] }
  await w.dia('2026-12-21', sites, { h1: [{ ...cafe(20), conferir: true }], h2: [arroz] })
  await w.dia('2026-12-22', sites, { h1: () => falha('caiu') })
  assert.equal((await w.abrir('precos.json')).itens.length, 2, 'se a releitura falha, fica a antiga')
  await w.dia('2026-12-23', sites, { h1: [cafe(20)] })
  assert.deepEqual(w.lidas, ['h1'])
  assert.ok((await w.abrir('precos.json')).itens.every((i) => !i.conferir))
  await w.dia('2026-12-24', sites, {})
  assert.deepEqual(w.lidas, [])
})

test('encarte trocado no mesmo endereço substitui o antigo', async () => {
  const w = await mundo()
  await w.dia('2026-12-21', { a: [img('h1', 'https://x/pg1')], b: [img('h9')] }, { h1: [cafe(20)], h9: [] })
  await w.dia('2026-12-22', { a: [img('h2', 'https://x/pg1')], b: [img('h9')] }, { h2: [arroz] })
  assert.deepEqual((await w.abrir('precos.json')).itens.map((i) => i.nome), ['Arroz 5kg'])
})

test('sem chave: tempo e encartes funcionam, preços ficam pendentes', async () => {
  const w = await mundo()
  const s = await w.dia('2026-12-21', { a: [img('h1')], b: [img('h2')] }, undefined)
  assert.equal(s.fontes.a.pendentes, 1); assert.ok(s.fontes.tempo.ok)
})

test('a conferência final recusa dados estragados', async () => {
  const w = await mundo()
  await w.dia('2026-12-21', { a: [img('h1')], b: [img('h2')] }, { h1: [cafe(20)], h2: [arroz] })
  const p = await w.abrir('precos.json')
  p.itens[0].preco = 0
  await writeFile(w.pasta + 'precos.json', JSON.stringify(p))
  assert.ok((await validar(w.pasta, mercados)).length)
  await writeFile(w.pasta + 'historico.json', '{estragado')
  assert.ok((await validar(w.pasta, mercados)).length)
  await assert.rejects(w.dia('2026-12-22', { a: [], b: [] }, {}), 'não sobrescreve histórico estragado')
})
