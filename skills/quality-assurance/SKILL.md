---
name: quality-assurance
description: Confere se cada critério tem evidência atual e se os checks obrigatórios passaram. Use após implementar; não use antes de haver critério definido.
---

# Quality Assurance

## Quando utilizar

- Tarefas concluídas ou evidência possivelmente desatualizada.

## Quando não utilizar

- Antes da implementação.

## Pré-requisitos

- Contrato e checks em `prumo.checks.json`.

## Procedimento

1. Leia `prumo_status` e liste requisitos sem prova.
2. Peça ao usuário, ou rode se autorizado, `prumo check --trust` na CLI.
3. Confira cada evidência no arquivo, não só o registro.
4. Teste um caso negativo por requisito importante.
5. Separe bloqueio de observação.

## Saídas

- Tabela requisito → evidência → estado e lista de bloqueios.

## Critérios de aceitação

- Nenhum requisito aprovado sem evidência atual.
- Falhas com comando e código de saída.

## Tratamento de erros

- **Nenhum check configurado**: diga isso no relatório e proponha um.
- **Evidência antiga**: reabra a tarefa com `prumo_optimize`.

## Exemplo

`R2` pendente: teste passou antes da última edição de `cart.ts`; rodar o check de novo.
