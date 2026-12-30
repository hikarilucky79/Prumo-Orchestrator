---
name: responsive-design
description: Adapta layout e ações a telas estreitas e largas sem rolagem horizontal. Use com celular, tablet, breakpoints ou overflow; não use sem interface.
---

# Responsive Design

## Quando utilizar

- Nova página ou layout com grade, tabela ou barra lateral.
- Relato de corte ou rolagem em tela pequena.

## Quando não utilizar

- Serviço ou biblioteca sem tela.

## Pré-requisitos

- Telas em execução e larguras-alvo.

## Procedimento

1. Parta da menor largura e acrescente colunas quando couber.
2. Troque larguras fixas por `minmax`, `max-width` e `min-width: 0`.
3. Dê rolagem própria a tabelas e diagramas largos.
4. Mantenha as ações principais visíveis e com pelo menos 24×24 px (ideal 44).
5. Teste em 360, 768 e 1440 px comparando `scrollWidth` e `clientWidth`.

## Saídas

- Layout ajustado e resultado por largura testada.

## Critérios de aceitação

- Sem rolagem horizontal do documento.
- Todas as ações alcançáveis em 360 px.

## Tratamento de erros

- **Item de flex ou grid estoura**: aplique `min-width: 0` no item.
- **Menu lateral não cabe**: use gaveta com botão nomeado e `Escape`.

## Exemplo

`grid-template-columns: repeat(auto-fit, minmax(min(16rem, 100%), 1fr))` substitui três larguras fixas.
