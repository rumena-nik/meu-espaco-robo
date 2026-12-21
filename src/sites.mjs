// Visita as páginas públicas dos mercados e encontra as imagens dos encartes.
// As imagens ficam só na memória, para a leitura: não são gravadas nem publicadas.
import { createHash } from 'node:crypto'
import { chromium } from 'playwright'
import sharp from 'sharp'

const MAX_IMAGENS = 24
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

export async function abrirSites({ executablePath } = {}) {
  const navegador = await chromium.launch({ executablePath })
  const ctx = await navegador.newContext({ viewport: { width: 1280, height: 900 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', userAgent: UA })

  async function enderecos(m) {
    const page = await ctx.newPage()
    try {
      const incluir = new RegExp(m.incluir, 'i'), excluir = m.excluir && new RegExp(m.excluir, 'i')
      const achadas = new Set()
      let aviso = ''
      for (const url of m.urls) {
        const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
        if (resp && !resp.ok()) aviso = 'o site respondeu ' + resp.status() // há sites que respondem erro e mostram a página mesmo assim
        await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {})
        // Há sites que demoram a montar os encartes: olha de novo até 5 vezes antes de desistir.
        for (let vez = 0; vez < 5 && (vez === 0 || !achadas.size); vez++) {
        if (vez) { await page.waitForTimeout(5000); await page.evaluate(() => scrollTo(0, 0)).catch(() => {}) }
        for (let y = 0; y < 12; y++) { await page.mouse.wheel(0, 900); await page.waitForTimeout(400) }
        await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
        for (const f of page.frames()) {
          const imgs = await f.evaluate(() => [...document.images].map((i) => ({ src: i.currentSrc || i.src, w: i.naturalWidth }))).catch(() => [])
          for (const i of imgs) if (i.src.startsWith('http') && i.w >= 300 && !/\.svg($|\?)/i.test(i.src) && incluir.test(i.src) && !excluir?.test(i.src)) achadas.add(i.src)
        }
        }
      }
      if (!achadas.size && aviso) throw new Error(aviso)
      return [...achadas]
    } finally { await page.close() }
  }

  async function baixar(src) {
    let ultimo
    for (let t = 0; t < 3; t++) {
      try {
        const r = await ctx.request.get(src, { timeout: 30000 })
        if (!r.ok()) throw new Error('imagem ' + r.status())
        const original = await r.body()
        const imagem = await sharp(original).resize({ width: 1600, withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer()
        return { origem: src, hash: createHash('sha1').update(original).digest('hex').slice(0, 12), mime: 'image/jpeg', dados: imagem.toString('base64') }
      } catch (e) { ultimo = e; await new Promise((ok) => setTimeout(ok, 2000 * (t + 1))) }
    }
    throw ultimo
  }

  return {
    /** { imagens, erros }: "erros" diz que faltou baixar alguma página. */
    async visitar(m) {
      let lista = [], ultimo
      for (let t = 0; t < 2 && !lista.length; t++) {
        try { lista = await enderecos(m); ultimo = undefined } catch (e) { ultimo = e }
      }
      if (!lista.length) throw ultimo ?? new Error('nenhum encarte encontrado na página')
      const imagens = [], erros = []
      if (lista.length > MAX_IMAGENS) erros.push(`${lista.length} páginas; lidas só as primeiras ${MAX_IMAGENS}`)
      for (const src of lista.slice(0, MAX_IMAGENS)) {
        try { const i = await baixar(src); if (!imagens.some((x) => x.hash === i.hash)) imagens.push(i) } catch (e) { erros.push(e.message.split('\n')[0]) }
      }
      if (!imagens.length) throw new Error('nenhuma imagem baixada')
      return { imagens, erros }
    },
    fechar: () => navegador.close(),
  }
}
