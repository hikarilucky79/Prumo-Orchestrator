---
name: code-reuse
description: Procura função, componente ou biblioteca já existente antes de criar código e decide REUSE, ADAPT, EXTEND, EXTRACT ou CREATE. Não use em documentação ou configuração.
---

# Code Reuse

## Quando utilizar

- Antes de criar função, componente, validador ou endpoint.

## Quando não utilizar

- Texto ou configuração sem lógica.

## Pré-requisitos

- Descrição do comportamento necessário.

## Procedimento

1. Consulte `prumo_analyze` com termos do comportamento, em português ou inglês.
2. Abra os candidatos nas linhas indicadas; nome parecido não prova equivalência.
3. Compare entradas, saídas, efeitos e testes.
4. Veja `libraries`: a dependência instalada pode resolver.
5. Decida: `REUSE` usa como está; `EXTEND` acrescenta opção compatível; `ADAPT` ajusta a borda, `EXTRACT` unifica clones; `CREATE` só sem candidato.
6. Antes de `EXTRACT`, escreva teste que fixe o comportamento das duas versões.

## Saídas

- Decisão com arquivo, símbolo e motivo, enviada em `prumo_report`.

## Critérios de aceitação

- Consumidores atuais seguem passando.
- A decisão cita o código comparado.

## Tratamento de erros

- **Só o formato é igual**: mantenha separado e registre a diferença.
- **Índice sem o arquivo novo**: chame `prumo_analyze` de novo.

## Exemplo

`formatarMoeda` em `lib/money.ts:12` atende → `REUSE`; não criar `toBRL`.
