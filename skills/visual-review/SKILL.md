---
name: visual-review
description: Mede e critica telas renderizadas em busca de contraste baixo, hierarquia fraca, corte e inconsistência. Use após mudar interface; não use para implementar nem sem renderização.
---

# Visual Review

## Quando utilizar

- Interface pronta para conferência.

## Quando não utilizar

- Backend, scripts ou tela que não pode ser aberta.

## Pré-requisitos

- Telas em execução ou capturas.

## Procedimento

Um ciclo são os passos 1 a 4 sobre uma versão. Máximo de 3 ciclos.

1. Capture carregando, vazio, erro e preenchido em 1440 e 390 px; na web, em 360, 768, 1440 e 1920 px. Guarde cada versão.
2. Meça na tela renderizada: contraste 4,5:1 (3:1 em texto a partir de 24 px, ou 18,66 px em negrito), alvo mínimo de 24×24 px e foco visível com Tab em cada controle. Anote o que não deu para medir. Na web, meça também:
   - **Largura**: sem rolagem horizontal.
   - **Leitura**: 45 a 75 caracteres por linha a partir de 768 px; em 360 px, até 75 com fonte de 16 px ou mais.
   - **Teclado**: fluxo principal completo, sem mouse.
   - **Página pública**: título, descrição, um `h1` e HTML semântico.
   - **Lighthouse**: LCP até 2,5 s e CLS até 0,1, na mediana de 5 execuções. Diga que é teste de laboratório. INP até 200 ms só com dados de usuários reais; sem eles, escreva "INP não medido".
3. Entregue só as capturas e o problema a um subagente que não implementou. Peça hierarquia, contraste, equilíbrio, escala e agrupamento, além de cortes e sobreposição.
4. Cada problema cita estado, largura, elemento, gravidade e ajuste. Descarte o que não diz onde está.
5. Sem problema grave nem falha medida, pare. Senão, corrija e abra outro ciclo.
6. Fique com a melhor versão, não a última: menos falhas medidas, depois menos problemas graves; no empate, a mais antiga.

## Saídas

- Medições, achados por ciclo e a versão escolhida com o motivo.

## Critérios de aceitação

- Nenhum texto essencial cortado.
- Achados citam tela, largura e elemento.
- Falhas restantes são declaradas.

## Tratamento de erros

- **Sem captura**: diga que só houve revisão estática de CSS e JSX; não afirme que revisou a tela.
- **Sem Lighthouse**: escreva "desempenho não medido".
- **Sem subagente disponível ou autorizado**: meça e declare "sem crítica independente"; não apresente a própria opinião como revisão.

## Exemplo

`/pedidos`, preenchido, 390 px: botão "Exportar" fica fora da tela (grave) → passar para a linha abaixo do título. Ciclo 2: visível.
