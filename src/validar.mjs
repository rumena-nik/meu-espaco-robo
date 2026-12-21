// Última conferência antes de publicar. Qualquer problema aqui impede a publicação, e os dados de ontem continuam no ar.
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { aindaVale, ehDia, PRECO_MAX, PRECO_MIN } from './regras.mjs'

export async function validar(pasta, mercados) {
  const ids = new Set(mercados.map((m) => m.id)), erros = []
  const ler = async (n) => { try { return JSON.parse(await readFile(pasta + n, 'utf8')) } catch { erros.push(n + ' não abre'); return undefined } }
  const [precos, promocoes, historico, status, leituras] = await Promise.all(['precos.json', 'promocoes.json', 'historico.json', 'status.json', 'leituras.json'].map(ler))
  if (erros.length) return erros
  const preco = (n) => typeof n === 'number' && n >= PRECO_MIN && n <= PRECO_MAX
  if (!ehDia(status.dia)) erros.push('status sem dia')
  for (const i of precos.itens) {
    const q = `${i.mercadoId}/${i.nome}`
    if (!ids.has(i.mercadoId) || !i.nome) erros.push('item sem mercado ou nome: ' + q)
    if (!preco(i.preco)) erros.push('preço impossível: ' + q)
    if (i.precoClube !== undefined && !(preco(i.precoClube) && i.precoClube < i.preco)) erros.push('preço de clube errado: ' + q)
    if (typeof i.conferir !== 'boolean' || !ehDia(i.desde) || !ehDia(i.vistoEm)) erros.push('item incompleto: ' + q)
    if (!aindaVale(i, status.dia)) erros.push('oferta vencida: ' + q)
  }
  for (const p of promocoes.itens) if (!preco(p.preco) || !['entrou', 'baixou'].includes(p.tipo)) erros.push('promoção errada: ' + p.nome)
  for (const [k, h] of Object.entries(historico.produtos)) if (!h.pontos.length || h.pontos.some((p) => !preco(p.preco) || p.de > p.ate)) erros.push('histórico errado: ' + k)
  // Nenhuma chave pode aparecer nos dados.
  if (/AIza[\w-]{30}|AQ\.[\w-]{30}|x-goog-api-key/.test(JSON.stringify([precos, promocoes, historico, status, leituras]))) erros.push('parece haver uma chave nos dados')
  return erros
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const raiz = fileURLToPath(new URL('../', import.meta.url))
  const erros = await validar(raiz + 'dados/', JSON.parse(await readFile(raiz + 'mercados.json', 'utf8')))
  if (erros.length) { console.error('Dados recusados:\n- ' + erros.slice(0, 30).join('\n- ')); process.exit(1) }
  console.log('Dados conferidos: tudo certo.')
}
