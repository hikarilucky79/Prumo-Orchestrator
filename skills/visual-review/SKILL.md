---
name: visual-review
description: Inspeciona telas renderizadas em busca de desalinhamento, hierarquia fraca, corte e inconsistência. Use após mudar interface; não use para implementar nem sem renderização.
---

# Visual Review

## Quando utilizar

- Interface pronta para conferência.

## Quando não utilizar

- Backend, scripts ou tela que não pode ser aberta.

## Pré-requisitos

- Telas em execução ou capturas.

## Procedimento

1. Capture cada tela em 1440 e 390 px.
2. Confira se a informação principal aparece primeiro.
3. Procure cortes, sobreposição, espaços desiguais e estilos fora do padrão.
4. Repita com vazio, erro, carregando e texto longo.
5. Anote tela, largura, problema e ajuste; corrija e capture de novo.

## Saídas

- Lista de achados com a confirmação de cada correção.

## Critérios de aceitação

- Nenhum texto essencial cortado.
- Achados citam tela e largura.

## Tratamento de erros

- **Sem renderização**: diga que só houve revisão estática de CSS e JSX.

## Exemplo

`/pedidos` 390 px: botão "Exportar" fica fora da tela → passar para a linha abaixo do título. Recapturado: visível.
