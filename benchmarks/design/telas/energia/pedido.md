# Consumo de energia de casa

Crie a tela em que a pessoa entende se a conta de luz deste mês vai subir e o que mais pesa. Ela olha rápido, no celular ou no computador, uma vez por semana.

Precisa ter: previsão da conta, comparação com o mês anterior, gráfico do consumo por dia, consumo por aparelho e a ação "Criar alerta de gasto".

Dados:
- Previsão de janeiro: R$ 268,40. Dezembro: R$ 231,10. Consumo até agora: 142 kWh em 14 dias. Meta: R$ 240,00.
- kWh por dia, de 1 a 14: 8,2 7,9 9,1 10,4 9,8 8,8 9,5 11,2 12,6 11,9 10,1 10,7 11,3 10,5
- Por aparelho: chuveiro 48 kWh, ar-condicionado 41 kWh, geladeira 22 kWh, máquina de lavar 9 kWh, outros 22 kWh

O estado `vazio` é quando o medidor foi instalado hoje e ainda não há leitura.
## Regras técnicas

- Entregue um único `index.html` autônomo (HTML, CSS e JavaScript no arquivo, sem rede, sem biblioteca, sem imagem externa).
- `?estado=` escolhe o estado: `carregando`, `vazio`, `erro` ou `preenchido` (padrão). Não desenhe na tela um seletor de estado.
- Idioma: português do Brasil. Use os dados abaixo como exemplo do estado preenchido, embutidos no arquivo.
- Projeto novo: não há componentes nem tokens anteriores. Referências visuais enviadas: nenhuma.
- Fontes instaladas nesta máquina: Inter, Inter Display, JetBrains Mono, Caladea, Carlito, Bitstream Charter, DejaVu Sans/Serif, Liberation Sans/Serif/Mono. Outras não serão exibidas.
- Os botões devem reagir de forma plausível (filtrar, selecionar, abrir), sem servidor.
