// Regras de qualidade dos preços. Só funções puras (sem internet e sem disco), fáceis de testar.
export const DIAS_SEM_VER = 3 // sem validade impressa, um preço que não foi mais visto vale no máximo 3 dias
export const PRECO_MIN = 0.1
export const PRECO_MAX = 3000

export const hojeBrasilia = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d)
export const somarDias = (dia, n) => new Date(Date.parse(dia + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10)
export const ehDia = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && somarDias(s, 0) === s

const simples = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export const palavras = (s) => simples(s).replace(/(\d)[.,](\d)/g, '$1p$2').replace(/(\d)\s+(kg|g|mg|l|lt|ml|un|m)\b/g, '$1$2').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((t) => t.length > 1)
/** Identidade do produto dentro de um mercado, sem depender da ordem das palavras. */
export const chaveProduto = (mercadoId, nome) => mercadoId + '|' + [...new Set(palavras(nome))].sort().join(' ')

/** Pesos e volumes do nome, na mesma medida (1kg = 1000g; 1L = 1000ml). */
export const medidas = (s) => [...simples(s).matchAll(/(\d+(?:[.,]\d+)?)\s*(kg|g|ml|lt|l)\b/g)].map(([, n, u]) => {
  const v = Number(n.replace(',', '.')) * (u === 'kg' || u === 'l' || u === 'lt' ? 1000 : 1)
  return Math.round(v) + (u === 'kg' || u === 'g' ? 'g' : 'ml')
})
export function parecido(a, b) {
  const A = new Set(palavras(a)), B = new Set(palavras(b))
  return [...B].filter((t) => A.has(t)).length / Math.max(A.size, B.size, 1)
}
const medidasBatem = (a, b) => {
  const A = medidas(a), B = medidas(b)
  return !A.length || !B.length || A.some((m) => B.includes(m))
}

/** "1.234,56", "R$ 9,90" ou 9.9 viram número. O que não é preço vira undefined. */
export function numero(v) {
  if (v == null || v === '') return undefined
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined
  let s = String(v).replace(/r\$|\s/gi, '')
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : undefined
}
const texto = (v, max) => String(v ?? '').replace(/[\p{C}<>]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
const centavos = (n) => Math.round(n * 100) / 100
const precoPossivel = (n) => n !== undefined && n >= PRECO_MIN && n <= PRECO_MAX

/** Limpa a resposta da IA. Tira o que não tem nome ou tem preço impossível. */
export function limparItens(bruto) {
  const lista = Array.isArray(bruto) ? bruto : bruto?.itens
  if (!Array.isArray(lista)) throw new Error('resposta da IA fora do formato')
  return lista.flatMap((i) => {
    const nome = texto(i?.nome, 120), preco = numero(i?.preco), clube = numero(i?.precoClube)
    if (!nome || !precoPossivel(preco)) return []
    const item = { nome, preco: centavos(preco) }
    if (precoPossivel(clube)) {
      item.precoClube = centavos(clube)
      if (texto(i.clube, 40)) item.clube = texto(i.clube, 40)
    }
    if (ehDia(i.validade)) item.validade = i.validade
    return [item]
  })
}

/** Junta as duas leituras. Só fica "verificado" o preço em que as duas batem; o resto vem com conferir: true. */
export function compararLeituras(a, b) {
  if (!a.length) return b.map((x) => ({ ...x, conferir: true }))
  const livres = new Set(b)
  return a.map((x) => {
    const igual = (y) => y.preco === x.preco && (y.precoClube ?? 0) === (x.precoClube ?? 0)
    const pares = [...livres].map((y) => ({ y, n: parecido(x.nome, y.nome) }))
      .filter((p) => p.n >= 0.5 && medidasBatem(x.nome, p.y.nome))
      .sort((p, q) => q.n - p.n || igual(q.y) - igual(p.y))
    const par = pares[0]?.y
    if (par) livres.delete(par)
    let conferir = !par || !igual(par)
    const item = { ...x }
    // Validade: se as leituras discordam, vale a data mais próxima e o preço fica para conferir.
    const datas = [x.validade, par?.validade].filter(Boolean).sort()
    if (datas.length) item.validade = datas[0]
    if (datas.length === 2 && datas[0] !== datas[1]) conferir = true
    // Preço de clube maior ou igual ao normal não faz sentido.
    if (item.precoClube !== undefined && item.precoClube >= item.preco) { delete item.precoClube; delete item.clube; conferir = true }
    return { ...item, conferir }
  })
}

/** Uma data muito longe de hoje é erro de leitura: some a data e o preço fica para conferir. */
export function conferirValidade(item, dia) {
  if (!item.validade || (item.validade >= somarDias(dia, -60) && item.validade <= somarDias(dia, 90))) return item
  const { validade: _, ...resto } = item
  return { ...resto, conferir: true }
}
/** O mercado às vezes erra o mês na data impressa (21/11 em vez de 21/12). Se a oferta parece vencida, mas outras
 * páginas do mesmo mercado valem até o mesmo dia de outro mês, usa a data delas e deixa o preço para conferir. */
export function corrigirMesErrado(itens, hoje) {
  const conta = new Map()
  for (const i of itens) if (i.validade >= hoje) conta.set(i.validade, (conta.get(i.validade) ?? 0) + 1)
  const datas = [...conta].filter(([, n]) => n >= 10).map(([d]) => d)
  return itens.map((i) => {
    const certa = i.validade && i.validade < hoje && datas.find((d) => d.slice(0, 4) === i.validade.slice(0, 4) && d.slice(8) === i.validade.slice(8))
    return certa ? { ...i, validade: certa, conferir: true } : i
  })
}
/** O preço ainda vale hoje? Respeita a validade do encarte. */
export const aindaVale = (i, hoje) => (i.validade ? i.validade >= hoje : i.vistoEm >= somarDias(hoje, -DIAS_SEM_VER))

/** O mesmo produto repetido no mesmo mercado vira um só. Preços diferentes: fica para conferir. */
export function semRepetir(itens) {
  const mapa = new Map()
  for (const i of itens) {
    const k = chaveProduto(i.mercadoId, i.nome), j = mapa.get(k)
    if (!j) { mapa.set(k, i); continue }
    const igual = j.preco === i.preco && (j.precoClube ?? 0) === (i.precoClube ?? 0)
    if (igual) mapa.set(k, j.conferir ? i : j)
    else if (j.conferir !== i.conferir) mapa.set(k, j.conferir ? i : j)
    else mapa.set(k, { ...(j.preco >= i.preco ? j : i), conferir: true })
  }
  return [...mapa.values()]
}

const mediana = (v) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }

/** Marca mudanças muito grandes em relação ao que já foi visto (mais que o dobro ou menos que a metade). */
export function marcarMudancas(itens, historico, hoje) {
  return itens.map((i) => {
    const pontos = (historico[chaveProduto(i.mercadoId, i.nome)]?.pontos ?? []).filter((p) => p.ate < hoje)
    const ultimo = pontos.at(-1)?.preco
    return ultimo && (i.preco > ultimo * 2 || i.preco < ultimo / 2) ? { ...i, conferir: true, mudancaGrande: true } : i
  })
}

/** Guarda o histórico (só preços verificados). Preço igual só estica a data; guarda 180 dias. */
export function atualizarHistorico(historico, itens, hoje) {
  const novo = structuredClone(historico)
  for (const i of itens) {
    if (i.conferir || i.vistoEm !== hoje) continue
    const h = (novo[chaveProduto(i.mercadoId, i.nome)] ??= { mercadoId: i.mercadoId, nome: i.nome, pontos: [] })
    // Rodar duas vezes no mesmo dia não duplica pontos.
    h.pontos = h.pontos.filter((p) => p.de < hoje)
    const u = h.pontos.at(-1)
    if (u && u.preco === i.preco && u.precoClube === i.precoClube) u.ate = hoje
    else {
      if (u && u.ate >= hoje) u.ate = somarDias(hoje, -1)
      h.pontos.push({ de: hoje, ate: hoje, preco: i.preco, ...(i.precoClube !== undefined ? { precoClube: i.precoClube } : {}) })
    }
  }
  const limite = somarDias(hoje, -180)
  return Object.fromEntries(Object.entries(novo).sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, h]) => [k, { ...h, pontos: h.pontos.filter((p) => p.ate >= limite) }]).filter(([, h]) => h.pontos.length))
}

/** Desde quando este produto está com este preço neste mercado. */
export function marcarDesde(itens, anteriores, hoje) {
  const antes = new Map(anteriores.map((i) => [chaveProduto(i.mercadoId, i.nome), i]))
  return itens.map(({ paginaDesde, ...i }) => {
    const a = antes.get(chaveProduto(i.mercadoId, i.nome))
    return { ...i, desde: a?.desde && a.preco === i.preco && (a.precoClube ?? 0) === (i.precoClube ?? 0) ? a.desde : paginaDesde ?? hoje }
  })
}

/** Promoções dos últimos 3 dias (só preços verificados): "baixou" (10% ou mais abaixo do costume) ou "entrou" no encarte. */
export function acharPromocoes(itens, historico, inicio, hoje) {
  return itens.flatMap((i) => {
    if (i.conferir || i.desde < somarDias(hoje, -2)) return []
    const antigos = (historico[chaveProduto(i.mercadoId, i.nome)]?.pontos ?? []).filter((p) => p.ate < i.desde && p.ate >= somarDias(hoje, -90))
    const base = { mercadoId: i.mercadoId, nome: i.nome, preco: i.preco, precoClube: i.precoClube, clube: i.clube, validade: i.validade, desde: i.desde }
    if (antigos.length) {
      const costume = centavos(mediana(antigos.map((p) => p.preco)))
      if (i.preco <= costume * 0.9) return [{ ...base, tipo: 'baixou', precoCostume: costume, quedaPct: Math.round((1 - i.preco / costume) * 100) }]
      if (antigos.at(-1).ate >= somarDias(i.desde, -7)) return [] // já estava no encarte, sem queda importante
    }
    // No primeiro dia de um mercado tudo é novidade; aí não é promoção nova.
    return inicio[i.mercadoId] && i.desde > inicio[i.mercadoId] ? [{ ...base, tipo: 'entrou' }] : []
  }).sort((a, b) => (b.quedaPct ?? 0) - (a.quedaPct ?? 0))
}
