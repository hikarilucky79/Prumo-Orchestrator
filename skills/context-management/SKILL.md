---
name: context-management
description: Seleciona e resume o contexto necessário para uma tarefa, passagem ou subagente. Use com repositório grande ou handoff; não use quando poucos arquivos bastam.
---

# Context Management

## Quando utilizar

- Repositório grande, troca de ambiente ou delegação.

## Quando não utilizar

- Um ou dois arquivos pequenos.

## Pré-requisitos

- Objetivo e plano gravados.

## Procedimento

1. Chame `prumo_context` com a tarefa; leia só os arquivos e linhas indicados.
2. Avance com `next` apenas se faltar algo.
3. Carregue uma skill por vez com `prumo_skills` e o nome.
4. Grave decisões curtas com `prumo_remember`; não grave conversa.
5. Para passar o trabalho, use `prumo_handoff` e diga a próxima ação.
6. Ajuste o consumo com `prumo_profile`.

## Saídas

- Contexto suficiente e passagem com estado, decisões e próxima ação.

## Critérios de aceitação

- Restrições e decisões preservadas.
- Estimativa nunca apresentada como medição.

## Tratamento de erros

- **Falta informação**: aumente `budget` só nessa consulta.
- **Resumo antigo**: consulte de novo; o índice se atualiza sozinho.

## Exemplo

Subagente recebe: objetivo de `T2`, dois arquivos com linhas, a decisão "centavos inteiros" e o teste a rodar.
