# Lux · robô de dados públicos

**Criado por Nikolaya Macedo** · versão 1.0.0 · no ar desde 21/12/2026

O Lux é um projeto **independente**: funciona sozinho, com código, testes, dados e registro próprios. Qualquer aplicativo autorizado pode ler os dados dele; o primeiro é o Meu Espaço.

Todo dia às 8h (horário de Brasília), o robô **Lux** junta informações públicas da Região dos Lagos (RJ):

- **Preços dos encartes** de supermercados: a IA lê cada página duas vezes, e o preço só fica "verificado" quando as duas leituras batem. Página que não mudou não é lida de novo.
- **Histórico de preços e promoções:** o que entrou no encarte e o que baixou de preço.
- **Previsão do tempo** de Iguaba Grande para 7 dias.

Funciona sem custo de servidor e **não guarda nenhum dado pessoal**. As imagens dos encartes não são copiadas: fica só o endereço original no site do mercado.

## Cuidados de qualidade
- Preços impossíveis são descartados; mudanças muito grandes ficam marcadas para conferir.
- A validade impressa no encarte é respeitada.
- Se um site falha, os outros continuam, e os últimos dados bons são mantidos enquanto valerem.
- O robô testa a si mesmo e confere os dados antes de publicar. Se algo estiver errado, nada é publicado.

## Dados (pasta `dados/`)
| Arquivo | Conteúdo |
|---|---|
| `precos.json` | ofertas válidas hoje e endereços dos encartes |
| `promocoes.json` | o que entrou ou baixou nos últimos 3 dias |
| `historico.json` | preços verificados dos últimos 180 dias |
| `tempo.json` | previsão do tempo |
| `status.json` | hora e situação de cada fonte |
| `leituras.json` | leituras guardadas, para não repetir trabalho |

Os preços são informativos e podem ter erros: vale sempre o preço do mercado.

## Registro do projeto
- [RETOMAR-AQUI.md](RETOMAR-AQUI.md): situação atual e como continuar o trabalho.
- [GUIA.md](GUIA.md): como o Lux funciona, como cuidar dele e como adaptar para outra cidade.
- [HISTORICO.md](HISTORICO.md): versões e o que mudou em cada uma.

## Créditos
Previsão do tempo: [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0). Encartes, marcas e preços: respectivos mercados.

## Licença
© 2026 Nikolaya Macedo. **Todos os direitos reservados.** O código pode ser visto, mas não pode ser usado sem autorização. Veja [LICENSE](LICENSE).
