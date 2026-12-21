import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as R from '../src/regras.mjs'

const H = '2026-12-21'
const item = (o) => ({ mercadoId: 'm', nome: 'Café Pilão 500g', preco: 20, conferir: false, vistoEm: H, desde: H, ...o })

test('números em português', () => {
  assert.equal(R.numero('R$ 1.234,56'), 1234.56)
  assert.equal(R.numero('9,90'), 9.9)
  assert.equal(R.numero(9.9), 9.9)
  assert.equal(R.numero('2 por 10'), undefined)
  assert.equal(R.numero(NaN), undefined)
})
test('dia certo em Brasília', () => assert.equal(R.hojeBrasilia(new Date('2026-12-21T01:00:00Z')), '2026-12-20'))
test('data impossível não passa', () => { assert.equal(R.ehDia('2026-02-30'), false); assert.equal(R.ehDia('2026-13-01'), false); assert.equal(R.ehDia(H), true) })
test('tira preço zero, absurdo e código no nome', () => {
  const r = R.limparItens({ itens: [{ nome: 'A', preco: 0 }, { nome: 'B', preco: 99999 }, { nome: '', preco: 5 }, { nome: '<b>Arroz</b>', preco: '27,90' }] })
  assert.equal(r.length, 1)
  assert.ok(!/[<>]/.test(r[0].nome))
  assert.throws(() => R.limparItens({ erro: 1 }))
})
test('leitura dupla: só verifica quando as duas batem', () => {
  const a = [{ nome: 'Arroz Tio João 5kg', preco: 27.9 }, { nome: 'Café Pilão 500g', preco: 19.9 }]
  assert.deepEqual(R.compararLeituras(a, [{ nome: 'Tio João arroz 5 kg', preco: 27.9 }, { nome: 'Café Pilão 500g', preco: 16.9 }]).map((i) => i.conferir), [false, true])
  assert.equal(R.compararLeituras([a[0]], [{ nome: 'Arroz Tio João 1kg', preco: 27.9 }])[0].conferir, true, 'tamanho diferente')
  assert.equal(R.compararLeituras([], a).every((i) => i.conferir), true)
})
test('duas marcas não usam o mesmo par', () => {
  const r = R.compararLeituras([{ nome: 'Biscoito Piraquê 200g', preco: 5 }, { nome: 'Biscoito Piraquê 200g', preco: 5 }], [{ nome: 'Biscoito Piraquê 200g', preco: 5 }])
  assert.deepEqual(r.map((i) => i.conferir), [false, true])
})
test('clube mais caro que o normal sai', () => {
  const x = { nome: 'Leite 1L', preco: 5, precoClube: 6, clube: 'X' }, r = R.compararLeituras([x], [x])[0]
  assert.equal(r.precoClube, undefined); assert.equal(r.conferir, true)
})
test('validade: discordância fica para conferir; data absurda some', () => {
  const r = R.compararLeituras([{ nome: 'Leite 1L', preco: 5, validade: '2026-12-25' }], [{ nome: 'Leite 1L', preco: 5, validade: '2026-12-24' }])[0]
  assert.equal(r.validade, '2026-12-24'); assert.equal(r.conferir, true)
  assert.deepEqual(R.conferirValidade(item({ validade: '2023-12-25' }), H), item({ conferir: true }))
})
test('oferta vence', () => {
  assert.equal(R.aindaVale(item({ validade: H }), H), true)
  assert.equal(R.aindaVale(item({ validade: '2026-12-20' }), H), false)
  assert.equal(R.aindaVale(item({ vistoEm: '2026-12-18' }), H), true)
  assert.equal(R.aindaVale(item({ vistoEm: '2026-12-17' }), H), false)
})
test('mês errado na data impressa', () => {
  const boas = Array.from({ length: 10 }, () => item({ validade: '2026-12-23' }))
  const r = R.corrigirMesErrado([...boas, item({ validade: '2026-11-23' }), item({ validade: '2026-12-20' })], H)
  assert.deepEqual(r.slice(10).map((i) => [i.validade, i.conferir]), [['2026-12-23', true], ['2026-12-20', false]])
})
test('repetido vira um só', () => {
  assert.equal(R.semRepetir([item(), item({ nome: 'Pilão café 500 g' })]).length, 1)
  assert.equal(R.semRepetir([item(), item({ preco: 22 })])[0].conferir, true)
})
test('mudança enorme fica para conferir e não entra no histórico', () => {
  const h = R.atualizarHistorico({}, [item({ vistoEm: '2026-12-10' })], '2026-12-10')
  const [i] = R.marcarMudancas([item({ preco: 5 })], h, H)
  assert.equal(i.conferir, true)
  assert.deepEqual(R.atualizarHistorico(h, [i], H), h)
})
test('histórico estica, muda e não duplica no mesmo dia', () => {
  let h = R.atualizarHistorico({}, [item({ vistoEm: '2026-12-19' })], '2026-12-19')
  h = R.atualizarHistorico(h, [item()], H)
  const pontos = () => Object.values(h)[0].pontos
  assert.deepEqual(pontos(), [{ de: '2026-12-19', ate: H, preco: 20 }])
  for (let k = 0; k < 2; k++) h = R.atualizarHistorico(h, [item({ preco: 18 })], H)
  assert.deepEqual(pontos(), [{ de: '2026-12-19', ate: '2026-12-20', preco: 20 }, { de: H, ate: H, preco: 18 }])
})
test('promoções: baixou, entrou e primeiro dia', () => {
  const h = R.atualizarHistorico({}, [item({ vistoEm: '2026-12-10' })], '2026-12-10')
  const [p] = R.acharPromocoes([item({ preco: 15 })], R.atualizarHistorico(h, [item({ preco: 15 })], H), { m: '2026-12-10' }, H)
  assert.equal(p.tipo, 'baixou'); assert.equal(p.quedaPct, 25)
  assert.equal(R.acharPromocoes([item({ nome: 'Novo 1kg' })], h, { m: '2026-12-10' }, H)[0].tipo, 'entrou')
  assert.equal(R.acharPromocoes([item()], {}, { m: H }, H).length, 0)
  assert.equal(R.acharPromocoes([item({ preco: 15, conferir: true })], h, { m: '2026-12-10' }, H).length, 0)
})
