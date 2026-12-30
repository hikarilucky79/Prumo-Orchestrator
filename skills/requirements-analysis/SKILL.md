---
name: requirements-analysis
description: Transforma um pedido amplo ou ambíguo em requisitos numerados com critério verificável, limites e lacunas. Use antes de planejar; não use em correção pontual já reproduzida.
---

# Requirements Analysis

## Quando utilizar

- O pedido tem mais de um fluxo, termos vagos ou restrições implícitas.

## Quando não utilizar

- Correção pequena com reprodução conhecida.
- Requisitos já numerados e aceitos.

## Pré-requisitos

- Pedido do usuário e regras locais (`AGENTS.md`, `CLAUDE.md`).

## Procedimento

1. Separe cada pedido explícito em um item (`R1`, `R2`) com verbo observável.
2. Classifique como `functional` ou `nonfunctional` e descreva entrada, ação e resultado.
3. Escolha a evidência: `artifact` (arquivo) ou `check` (comando configurado).
4. Liste o que fica fora do escopo e as hipóteses assumidas.
5. Coloque em `missing` apenas decisões que impedem o trabalho e pergunte todas de uma vez.

## Saídas

- Lista requisito → critério → evidência, fora de escopo e lacunas, pronta para `prumo_plan`.

## Critérios de aceitação

- Todo pedido explícito aparece em um requisito.
- Nenhum critério depende de opinião.

## Tratamento de erros

- **Pedido contraditório**: mostre as duas interpretações e pergunte antes de implementar.
- **Escopo grande demais**: divida em entregas que funcionem sozinhas.

## Exemplo

"Exportar pedidos" → `R1` o botão gera um CSV com os filtros atuais (check `test`); `R2` lista vazia gera só o cabeçalho; fora de escopo: agendamento.
