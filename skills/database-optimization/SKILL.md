---
name: database-optimization
description: Trata esquema, índices, migrações, transações e consultas lentas com integridade. Não use quando não há banco envolvido.
---

# Database Optimization

## Quando utilizar

- Consulta lenta, migração ou contenção de escrita.

## Quando não utilizar

- Projeto sem persistência estruturada.
- Cena 3D na mesma tarefa: separe.

## Pré-requisitos

- Esquema, consulta e volume aproximado, em base descartável.

## Procedimento

1. Leia o plano da consulta (`EXPLAIN`) com volume realista.
2. Escolha a menor mudança: consulta, índice ou esquema.
3. Prefira migração aditiva; remova colunas só depois de migrar o uso.
4. Agrupe escritas relacionadas em uma transação curta.
5. Teste a migração sobre uma cópia com dados antigos e ensaie a volta.
6. Compare o tempo antes e depois.

## Saídas

- Mudança, plano de reversão e medição.

## Critérios de aceitação

- Dados antigos continuam legíveis.
- Nada destrutivo sem backup e aprovação.

## Tratamento de erros

- **Índice não usado**: confira a ordem das colunas e funções no filtro.
- **Banco bloqueado**: tire I/O de dentro da transação.

## Exemplo

`CREATE INDEX orders_customer_date ON orders(customer_id, created_at)` troca `SCAN` por `SEARCH`.
