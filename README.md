# Lux · o robô de dados públicos do Meu Espaço

**Criado por Nikolaya Macedo**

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

## Créditos
Previsão do tempo: [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0). Encartes, marcas e preços: respectivos mercados.

## Licença
© 2026 Nikolaya Macedo. **Todos os direitos reservados.** O código pode ser visto, mas não pode ser usado sem autorização. Veja [LICENSE](LICENSE).
