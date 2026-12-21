// O robô: junta tudo e grava a pasta dados/. Uma fonte que falha não derruba as outras.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { criarLeitor } from './ia.mjs'
import { buscarTempo } from './tempo.mjs'
import { acharPromocoes, aindaVale, atualizarHistorico, conferirValidade, corrigirMesErrado, hojeBrasilia, marcarDesde, marcarMudancas, semRepetir, somarDias } from './regras.mjs'

const msg = (e) => String(e?.message ?? e).split('\n')[0].slice(0, 160)

export async function executar({ mercados, visitar, ler, tempo, pasta, agora = new Date(), prazoMs = 35 * 60000 }) {
  const hoje = hojeBrasilia(agora), carimbo = agora.toISOString(), comeco = Date.now()
  await mkdir(pasta, { recursive: true })
  const abrir = async (nome, padrao) => {
    let t
    try { t = await readFile(pasta + nome, 'utf8') } catch (e) { if (e.code === 'ENOENT') return padrao; throw e }
    return JSON.parse(t) // arquivo estragado: para tudo, sem apagar o histórico
  }
  const gravar = async (nome, v, espaco = 1) => { await writeFile(pasta + nome + '.tmp', JSON.stringify(v, null, espaco) + '\n'); await rename(pasta + nome + '.tmp', pasta + nome) }

  const antes = await abrir('precos.json', { itens: [], encartes: {} })
  const leituras = await abrir('leituras.json', {})
  const histAntes = await abrir('historico.json', { inicio: {}, produtos: {} })
  const statusAntes = await abrir('status.json', { fontes: {} })
  const status = { versao: 1, atualizadoEm: carimbo, dia: hoje, fontes: {} }
  const encartes = {}, itens = [], inicio = { ...histAntes.inicio }
  // Desde quando a página está no ar: página antiga lida só hoje (cota) não é promoção nova.
  const diaAntes = antes.atualizadoEm ? hojeBrasilia(new Date(antes.atualizadoEm)) : hoje
  const paginaDesde = (id, hash) => { const p = antes.encartes?.[id]?.imagens.find((i) => i.hash === hash); return p ? p.desde ?? diaAntes : hoje }
  let iaParada = ler ? '' : 'sem a chave da IA'

  for (const m of mercados) {
    const s = (status.fontes[m.id] = { ok: true, imagens: 0, lidasHoje: 0, reaproveitadas: 0, pendentes: 0, itens: 0, ultimaColeta: statusAntes.fontes[m.id]?.ultimaColeta ?? null, erros: [] })
    const doMercado = []
    let completo = false
    try {
      const { imagens, erros } = await visitar(m)
      s.erros.push(...erros)
      s.imagens = imagens.length
      s.ultimaColeta = carimbo
      encartes[m.id] = { fonte: m.urls[0], atualizadoEm: carimbo, imagens: imagens.map(({ origem, hash }) => ({ origem, hash, desde: paginaDesde(m.id, hash) })) }
      inicio[m.id] ??= hoje
      for (const img of imagens) {
        const velha = leituras[img.hash]
        // Leitura fraca (vazia ou com a maioria para conferir) ganha uma segunda chance em outro dia.
        const fraca = velha && !velha.relida && velha.lidaEm < hoje && velha.itens.filter((i) => !i.conferir).length <= velha.itens.length / 2
        if (velha && !fraca) s.reaproveitadas++
        else {
          if (!iaParada && Date.now() - comeco > prazoMs) iaParada = 'tempo do robô acabou por hoje'
          if (iaParada && !velha) { s.pendentes++; continue }
          if (!iaParada) try {
            const itens = await ler(img.mime, img.dados), boas = (l) => l.filter((i) => !i.conferir).length
            leituras[img.hash] = velha && boas(velha.itens) >= boas(itens) ? { ...velha, relida: true } : { lidaEm: hoje, itens, ...(velha ? { relida: true } : {}) }
            s.lidasHoje++
          } catch (e) {
            if (!velha) s.pendentes++
            if (e.semCota) iaParada = msg(e)
            else if (!velha) s.erros.push(msg(e))
            if (!velha) continue
          }
        }
        const l = leituras[img.hash]
        l.vistaEm = hoje
        for (const i of l.itens) doMercado.push({ mercadoId: m.id, ...conferirValidade(i, l.lidaEm), fonte: img.origem, vistoEm: hoje, paginaDesde: paginaDesde(m.id, img.hash) })
      }
      completo = !erros.length && !s.pendentes
    } catch (e) { s.erros.push(msg(e)) }
    if (s.pendentes && iaParada) s.erros.push(iaParada)
    const novos = semRepetir(corrigirMesErrado(doMercado, hoje).filter((i) => aindaVale(i, hoje)))
    // Se algo faltou, os preços bons de antes continuam, enquanto estiverem na validade.
    let guardados = []
    if (!completo) {
      guardados = (antes.itens ?? []).filter((i) => i.mercadoId === m.id && aindaVale(i, hoje) && !novos.some((n) => n.fonte === i.fonte))
      encartes[m.id] ??= antes.encartes?.[m.id] ?? { fonte: m.urls[0], atualizadoEm: null, imagens: [] }
    }
    const nomes = new Set(novos.map((n) => n.nome.toLowerCase()))
    itens.push(...novos, ...guardados.filter((g) => !nomes.has(g.nome.toLowerCase())).map(({ desde: _, mudancaGrande: _m, ...g }) => g))
    s.ok = completo
  }

  const prontos = marcarDesde(marcarMudancas(semRepetir(itens), histAntes.produtos, hoje), antes.itens ?? [], hoje)
  for (const i of prontos) status.fontes[i.mercadoId].itens++
  const produtos = atualizarHistorico(histAntes.produtos, prontos, hoje)

  try {
    await gravar('tempo.json', { versao: 1, atualizadoEm: carimbo, lugar: 'Iguaba Grande, RJ', credito: 'Open-Meteo.com (CC BY 4.0)', dias: await tempo(hoje) })
    status.fontes.tempo = { ok: true, ultimaColeta: carimbo, erros: [] }
  } catch (e) { status.fontes.tempo = { ok: false, ultimaColeta: statusAntes.fontes.tempo?.ultimaColeta ?? null, erros: [msg(e)] } }

  const limite = somarDias(hoje, -30)
  await gravar('leituras.json', Object.fromEntries(Object.entries(leituras).filter(([, l]) => (l.vistaEm ?? l.lidaEm) >= limite)))
  await gravar('historico.json', { versao: 1, atualizadoEm: carimbo, inicio, produtos })
  await gravar('promocoes.json', { versao: 1, atualizadoEm: carimbo, itens: acharPromocoes(prontos, produtos, inicio, hoje) })
  await gravar('precos.json', { versao: 1, atualizadoEm: carimbo, encartes, itens: prontos })
  await gravar('status.json', status)
  return status
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const raiz = fileURLToPath(new URL('../', import.meta.url))
  const mercados = JSON.parse(await readFile(raiz + 'mercados.json', 'utf8'))
  const chave = process.env.GEMINI_API_KEY?.trim()
  const { abrirSites } = await import('./sites.mjs')
  const sites = await abrirSites({ executablePath: process.env.CHROMIUM || undefined })
  try {
    const status = await executar({
      mercados, pasta: raiz + 'dados/', visitar: sites.visitar,
      ler: chave ? criarLeitor({ chave, hoje: hojeBrasilia() }) : undefined,
      tempo: (hoje) => buscarTempo({ hoje }),
    })
    for (const [nome, s] of Object.entries(status.fontes)) {
      console.log(`${s.ok ? 'OK' : 'ATENÇÃO'} ${nome}: ${JSON.stringify(s)}`)
      if (!s.ok && process.env.GITHUB_ACTIONS) console.log(`::warning::${nome}: ${s.erros.join('; ') || 'incompleto'}`)
    }
  } finally { await sites.fechar() }
}
