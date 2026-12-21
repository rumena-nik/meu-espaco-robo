import sharp from 'sharp'
import { mkdir, writeFile } from 'node:fs/promises'
const busca = {
 fundo: ['Albert Bierstadt Yosemite Falls', 'Bierstadt Bridal Veil Falls', 'Thomas Cole Kaaterskill Falls', 'Frederic Church Tequendama Falls', 'Turner Falls of the Rhine Schaffhausen'],
 peixes: ['Van Gogh Fishing Boats on the Beach at Saintes-Maries', 'Manet Still Life with Fish'],
 carnes: ['Rosa Bonheur Labourage nivernais', 'Aelbert Cuyp cows river'],
 massas: ['Van Gogh Wheat Field with Cypresses', 'Van Gogh The Harvest 1888'],
 doces: ['Monet Galettes'],
 mineiras: ['Almeida Júnior Cozinha caipira', 'Almeida Júnior caipira'],
 brasileiras: ['Estêvão Silva natureza morta', 'Benedito Calixto praia', 'Antônio Parreiras paisagem'],
}
const UA = { 'User-Agent': 'art-downloader/1.0 (public domain paintings; GitHub Actions)' }
const { readFile } = await import('node:fs/promises')
const cred = JSON.parse(await readFile('fotos/creditos.json', 'utf8'))
const pegar = async (u) => { for (let n = 0; ; n++) { const r = await fetch(u, { headers: UA }); if (r.ok || n > 3) return r; await new Promise(k => setTimeout(k, 15000 * (n + 1))) } }
await mkdir('fotos', { recursive: true })
for (const [nome, termos] of Object.entries(busca)) for (const [t, termo] of termos.entries()) {
  await new Promise(r => setTimeout(r, 6000))
  try {
    const u = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=2&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1280&gsrsearch=' + encodeURIComponent(termo + ' filetype:bitmap')
    const pgs = Object.values((await (await pegar(u)).json()).query?.pages ?? {}).sort((a, b) => a.index - b.index)
    for (const [n, pg] of pgs.entries()) {
      const id = `${nome}-${t + 1}${'ab'[n]}`, info = pg.imageinfo[0], m = info.extmetadata ?? {}
      try {
        const r = await pegar(info.thumburl || info.url)
        if (!r.ok) throw Error('HTTP ' + r.status)
        await writeFile(`fotos/${id}.jpg`, await sharp(Buffer.from(await r.arrayBuffer())).resize({ width: 1280, withoutEnlargement: true }).jpeg({ quality: 84, mozjpeg: true }).toBuffer())
        cred[id] = { titulo: pg.title, artista: (m.Artist?.value ?? '').replace(/<[^>]+>/g, '').trim(), data: m.DateTimeOriginal?.value?.replace(/<[^>]+>/g, ''), licenca: m.LicenseShortName?.value, pagina: info.descriptionurl }
      } catch (e) { cred[id] = { erro: e.message, titulo: pg.title } }
      await new Promise(r => setTimeout(r, 5000))
    }
  } catch (e) { cred[nome + t] = { erro: e.message, termo } }
}
await writeFile('fotos/creditos.json', JSON.stringify(cred, null, 1))
