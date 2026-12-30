---
name: refactoring
description: Simplifica código existente sem mudar o comportamento. Use para complexidade ou estrutura confusa; não use junto com regra nova nem sem testes.
---

# Refactoring

## Quando utilizar

- Função complexa, clone confirmado ou estrutura que atrapalha a próxima mudança.

## Quando não utilizar

- Mudança de regra no mesmo passo.
- Código sem teste: escreva-o antes.

## Pré-requisitos

- Testes passando e lista de consumidores.

## Procedimento

1. Rode os testes e guarde o resultado inicial.
2. Fixe o comportamento atual com testes, inclusive nas bordas.
3. Faça uma transformação por vez e rode os testes.
4. Preserve assinaturas exportadas.
5. Pare quando o objetivo for atingido; anote o restante.

## Saídas

- Código mais simples, com os mesmos testes passando.

## Critérios de aceitação

- Nenhum teste existente foi alterado para passar.
- Diff só com a mudança estrutural.

## Tratamento de erros

- **Teste quebrou**: desfaça o último passo e compare.
- **Consumidor inesperado**: mantenha a assinatura antiga como atalho.

## Exemplo

Quatro `if` aninhados viram retornos antecipados; os 12 testes continuam iguais e verdes.
