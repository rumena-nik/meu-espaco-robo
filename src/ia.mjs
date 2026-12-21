// Leitura dos encartes com o Gemini (cota grátis). Cada imagem é lida duas vezes, de formas diferentes.
import { compararLeituras, limparItens } from './regras.mjs'

const FORMATO = '{"itens":[{"nome": texto, "preco": número, "precoClube": número ou null, "clube": texto ou null, "validade": "AAAA-MM-DD" ou null}]}'
const P1 = (hoje) => `Hoje é ${hoje}. Este é um encarte de supermercado brasileiro. Liste TODOS os produtos com preço. Responda só JSON: ${FORMATO}. "nome" é o produto com marca e tamanho; "preco" é o preço normal à vista em reais; "precoClube" é o preço para membros de clube, cartão ou app de desconto, se houver, e "clube" é o nome dele; "validade" é o último dia da oferta, se o encarte informar. Copie os números exatamente como estão impressos. Se não for um encarte com preços, responda {"itens":[]}.`
const P2 = (hoje) => `Transcreva com precisão cada oferta desta página de folheto de mercado (data de hoje: ${hoje}). Retorne JSON ${FORMATO}: produto + marca + peso ou volume; valor comum em reais; valor exclusivo de clube, cartão fidelidade ou aplicativo (se existir) e o nome do programa; data final da oferta (se existir). Não arredonde. Ignore itens sem preço.`

export const MODELOS = ['gemini-flash-latest', 'gemini-flash-lite-latest'] // o segundo é o reserva
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms))
const erro = (msg, extra) => Object.assign(new Error(msg), extra)

export function criarLeitor({ chave, hoje, buscar = fetch, esperar = dormir, pausa = 6000 }) {
  const semCota = new Set()

  async function pedir(modelo, prompt, mime, dados) {
    let r
    try {
      r = await buscar(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mime, data: dados } }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } }),
        signal: AbortSignal.timeout(180000),
      })
    } catch { throw erro('IA sem conexão', { passageiro: true }) }
    if (!r.ok) throw erro('IA ' + r.status, { status: r.status, passageiro: r.status >= 500 })
    try {
      const c = (await r.json()).candidates?.[0]
      if (c?.finishReason && c.finishReason !== 'STOP') throw 0 // resposta cortada não serve
      return limparItens(JSON.parse(c.content.parts.filter((p) => !p.thought).map((p) => p.text ?? '').join('')))
    } catch { throw erro('IA respondeu fora do formato', { passageiro: true }) }
  }

  async function ler(prompt, mime, dados) {
    let ultimo
    for (const modelo of MODELOS) {
      if (semCota.has(modelo)) continue
      for (let t = 0; t < 3; t++) {
        try {
          const itens = await pedir(modelo, prompt, mime, dados)
          await esperar(pausa) // respeita o limite por minuto da cota grátis
          return itens
        } catch (e) {
          ultimo = e
          if (e.status === 429) {
            // Pode ser só o limite por minuto: espera uma vez. Se repetir, a cota do dia acabou.
            if (t === 0) { await esperar(65000); continue }
            semCota.add(modelo)
            break
          }
          if (!e.passageiro) break
          await esperar(5000 * (t + 1))
        }
      }
    }
    if (semCota.size === MODELOS.length) throw erro('cota grátis da IA acabou por hoje', { semCota: true })
    throw ultimo
  }

  return async (mime, dados) => {
    const a = await ler(P1(hoje), mime, dados)
    const b = await ler(P2(hoje), mime, dados)
    return compararLeituras(a, b)
  }
}
