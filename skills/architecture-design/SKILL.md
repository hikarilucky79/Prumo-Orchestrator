---
name: architecture-design
description: Define fronteiras de módulos, contratos e fluxo de dados quando a mudança cria ou cruza camadas. Não use para ajuste local ou visual.
---

# Architecture Design

## Quando utilizar

- Novo subsistema, contrato público ou mudança que cruza camadas.

## Quando não utilizar

- Alteração restrita a uma função ou estilo.

## Pré-requisitos

- Mapa do projeto e requisitos.

## Procedimento

1. Atribua cada responsabilidade a um único módulo.
2. Escreva os contratos com um exemplo real de entrada e saída.
3. Mantenha as dependências em uma só direção.
4. Reutilize a persistência e a validação existentes antes de criar camadas.
5. Compare com uma alternativa e diga por que foi descartada.
6. Verifique dados gravados e consumidores atuais.
7. Grave a decisão com `prumo_remember` (`architecture`).

## Saídas

- Decisão com fronteiras, contratos, alternativa descartada, riscos e forma de testar.

## Critérios de aceitação

- Sem ciclo entre módulos.
- Cada contrato pode ser implementado em paralelo.

## Tratamento de erros

- **Ciclo de importação**: mova o tipo compartilhado para um módulo sem dependências.
- **Camada sem segundo uso**: remova-a.

## Exemplo

Notificações: `orders` publica `OrderPaid`; `notify` consome e envia. `orders` não importa `notify`.
