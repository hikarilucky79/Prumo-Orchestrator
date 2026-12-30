---
name: implementation-planning
description: Divide uma entrega de várias etapas em tarefas com arquivos, dependências e critérios para `prumo_plan`. Não use quando há uma única tarefa pequena.
---

# Implementation Planning

## Quando utilizar

- Entrega com duas ou mais partes verificáveis.
- Plano bloqueado que precisa ser refeito.

## Quando não utilizar

- Tarefa única e clara: planeje com um só item.

## Pré-requisitos

- Requisitos numerados e arquivos prováveis.

## Procedimento

1. Crie uma tarefa por resultado verificável; não crie tarefas só para dar papel a um agente.
2. Preencha `files` em cada tarefa. Lista vazia torna a tarefa exclusiva.
3. Use `dependsOn` só quando uma tarefa precisa do resultado de outra.
4. Atribua cada critério a exatamente uma tarefa.
5. Consulte `prumo_route` com as tarefas antes de paralelizar.
6. Envie o contrato a `prumo_plan` e corrija o que ele recusar.

## Saídas

- Contrato aceito, com ondas de execução e checks.

## Critérios de aceitação

- Tarefas da mesma onda não compartilham arquivos.
- Nenhum requisito ficou sem tarefa.

## Tratamento de erros

- **Ciclo**: extraia o contrato comum para uma tarefa inicial.
- **Mesmo arquivo em duas tarefas**: serialize com `dependsOn` ou una as tarefas.

## Exemplo

`T1` esquema (`db/orders.ts`) → `T2` API (`api/orders.ts`) e `T3` tela (`ui/Orders.tsx`) em paralelo → `T4` teste integrado.
