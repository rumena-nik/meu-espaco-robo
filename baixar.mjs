import sharp from 'sharp'
import { mkdir, writeFile } from 'node:fs/promises'
const busca = {
 fundo: ['Bierstadt Bridal Veil Falls Yosemite painting', 'Bierstadt waterfall painting Yosemite Falls', 'Thomas Cole Kaaterskill Falls painting', 'Church Tequendama Falls painting', 'Thomas Moran waterfall painting Shoshone Falls'],
 capa: ['Van Gogh Cafe Terrace at Night Google Art Project', 'Van Gogh Starry Night Over the Rhone Google Art Project'],
 peixes: ['Van Gogh Fishing Boats on the Beach at Saintes-Maries', 'Monet Regatta at Argenteuil'],
 carnes: ['Rosa Bonheur Ploughing in the Nivernais', 'Monet Haystacks end of summer'],
 massas: ['Van Gogh Wheat Field with Cypresses Metropolitan', 'Van Gogh The Harvest Google Art Project'],
 doces: ['Monet Les Galettes 1882', 'Renoir still life strawberries painting', 'Cezanne still life apples peaches National Gallery'],
 mineiras: ['Almeida Junior Cozinha caipira', 'Almeida Junior Caipira picando fumo'],
 brasileiras: ['Estevao Silva natureza morta', 'Benedito Calixto painting beach', 'Antonio Parreiras painting landscape'],
}
const UA = { 'User-Agent': 'art-downloader/1.0 (public domain paintings; GitHub Actions)' }
const cred = {}
await mkdir('fotos', { recursive: true })
for (const [nome, termos] of Object.entries(busca)) for (const [t, termo] of termos.entries()) {
  await new Promise(r => setTimeout(r, 1500))
  try {
    const u = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=2&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1280&gsrsearch=' + encodeURIComponent(termo + ' filetype:bitmap')
    const pgs = Object.values((await (await fetch(u, { headers: UA })).json()).query?.pages ?? {}).sort((a, b) => a.index - b.index)
    for (const [n, pg] of pgs.entries()) {
      const id = `${nome}-${t + 1}${'ab'[n]}`, info = pg.imageinfo[0], m = info.extmetadata ?? {}
      try {
        const r = await fetch(info.thumburl || info.url, { headers: UA })
        if (!r.ok) throw Error('HTTP ' + r.status)
        await writeFile(`fotos/${id}.jpg`, await sharp(Buffer.from(await r.arrayBuffer())).resize({ width: 1280, withoutEnlargement: true }).jpeg({ quality: 84, mozjpeg: true }).toBuffer())
        cred[id] = { titulo: pg.title, artista: (m.Artist?.value ?? '').replace(/<[^>]+>/g, '').trim(), data: m.DateTimeOriginal?.value?.replace(/<[^>]+>/g, ''), licenca: m.LicenseShortName?.value, pagina: info.descriptionurl }
      } catch (e) { cred[id] = { erro: e.message, titulo: pg.title } }
      await new Promise(r => setTimeout(r, 1000))
    }
  } catch (e) { cred[nome + t] = { erro: e.message, termo } }
}
await writeFile('fotos/creditos.json', JSON.stringify(cred, null, 1))
