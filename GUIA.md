# Guia do Lux

## O que acontece todo dia
1. Às 8h (Brasília), o GitHub liga o Lux (`.github/workflows/robo.yml`). Pode atrasar alguns minutos.
2. Ele roda os próprios testes. Se algum falhar, para e mantém os dados do dia anterior.
3. Visita os sites de `mercados.json` e lê só as páginas novas, duas vezes cada, com IA.
4. Compara com o histórico, busca a previsão do tempo e confere tudo.
5. Publica a pasta `dados/`.

## Partes
| Arquivo | Função |
|---|---|
| `mercados.json` | lista dos mercados e onde ficam os encartes |
| `src/sites.mjs` | visita os sites e encontra as páginas dos encartes |
| `src/ia.mjs` | leitura das imagens |
| `src/regras.mjs` | validade, comparação das leituras, promoções e histórico |
| `src/tempo.mjs` | previsão do tempo |
| `src/coletar.mjs` | junta tudo e grava os dados |
| `src/validar.mjs` | última conferência antes de publicar |
| `testes/` | testes automáticos (`npm test`) |

## Como saber se está bem
- `dados/status.json` mostra a hora da última coleta e a situação de cada fonte.
- Na aba **Actions**, a rodada do dia deve estar verde.
- Se um mercado mudar o site, só ele aparece com erro; ajuste `mercados.json`.

## O que ele precisa
- O segredo `GEMINI_API_KEY`, guardado só em Settings → Secrets and variables → Actions. Nunca no código.
- Repositório público, para as rodadas serem gratuitas.

## Para usar os dados em um aplicativo
Endereço: `https://raw.githubusercontent.com/rumena-nik/meu-espaco-robo/main/dados/precos.json` (e os outros arquivos da pasta).
**Não mude o nome do repositório, da pasta `dados/` ou dos arquivos:** os aplicativos ligados ao Lux usam esses endereços.

## Para criar um Lux de outra cidade
1. Copiar o código para um repositório novo, sem a pasta `dados/`.
2. Trocar os mercados em `mercados.json` e a cidade em `src/tempo.mjs`.
3. Colocar uma chave própria no segredo `GEMINI_API_KEY`.
4. Rodar uma vez em Actions → Run workflow e conferir `dados/status.json`.

Uso comercial: a previsão gratuita do Open-Meteo é só para uso não comercial, e encartes e marcas pertencem aos mercados. Antes de vender, é preciso contratar ou trocar a fonte do tempo e ter autorização dos mercados.
