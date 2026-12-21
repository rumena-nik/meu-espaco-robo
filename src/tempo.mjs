// Previsão do tempo de Iguaba Grande (Open-Meteo.com, grátis e sem chave; dados CC BY 4.0).
import { ehDia } from './regras.mjs'
export const URL_TEMPO = 'https://api.open-meteo.com/v1/forecast?latitude=-22.84&longitude=-42.23&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,uv_index_max,sunrise,sunset&timezone=America%2FSao_Paulo&forecast_days=7'

export async function buscarTempo({ hoje, buscar = fetch, esperar = (ms) => new Promise((ok) => setTimeout(ok, ms)) }) {
  let ultimo
  for (let t = 0; t < 3; t++) {
    try {
      const r = await buscar(URL_TEMPO, { signal: AbortSignal.timeout(20000) })
      if (!r.ok) throw new Error('tempo ' + r.status)
      return montar((await r.json()).daily, hoje)
    } catch (e) { ultimo = e; if (t < 2) await esperar(5000 * (t + 1)) }
  }
  throw ultimo
}
function montar(d, hoje) {
  const dias = (d?.time ?? []).map((dia, k) => ({
    dia, codigo: d.weather_code?.[k], max: d.temperature_2m_max?.[k], min: d.temperature_2m_min?.[k], chuvaPct: d.precipitation_probability_max?.[k], chuvaMm: d.precipitation_sum?.[k],
    ventoKmh: d.wind_speed_10m_max?.[k], uv: d.uv_index_max?.[k], nascerSol: d.sunrise?.[k]?.slice(11, 16), porSol: d.sunset?.[k]?.slice(11, 16),
  }))
  const bom = dias.length && dias[0].dia === hoje && dias.every((x) => ehDia(x.dia) && [x.max, x.min].every((n) => Number.isFinite(n) && n > -5 && n < 50) && x.min <= x.max)
  if (!bom) throw new Error('previsão do tempo com dados estranhos')
  return dias
}
