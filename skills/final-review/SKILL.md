---
name: final-review
description: Revisa o diff completo contra o pedido e decide se pode concluir. Use depois dos testes; não use durante descoberta ou implementação.
---

# Final Review

## Quando utilizar

- Todas as tarefas concluídas e checks executados.

## Quando não utilizar

- Implementação incompleta.

## Pré-requisitos

- Pedido original, diff e resultado dos checks.

## Procedimento

1. Compare cada item do pedido com o que foi entregue.
2. Leia o diff inteiro: regressão, código morto, mudança fora do escopo.
3. Confira segurança, desempenho e interface no que mudou.
4. Veja se a documentação citada continua correta.
5. Registre em `prumo_review` o que foi observado e os problemas em `issues`.
6. Sem pendências, chame `prumo_finish`.

## Saídas

- Parecer com bloqueios, riscos restantes e resumo.

## Critérios de aceitação

- Checks aprovados sobre os arquivos atuais.
- Se a revisão independente é exigida, o revisor não implementou nada.

## Tratamento de erros

- **Problema confirmado**: reabra com `prumo_optimize`, corrija e valide de novo.
- **Só há um ator**: não declare revisão independente.

## Exemplo

Bloqueio: `DELETE /users` sem checagem de dono (`users.ts:40`). Reaberta `T2`.
