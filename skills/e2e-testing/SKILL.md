---
name: e2e-testing
description: Automatiza jornadas completas em navegador real, com Playwright ou Cypress. Use para fluxos críticos de interface; não use em biblioteca, CLI ou API.
---

# E2E Testing

## Quando utilizar

- Fluxo crítico de tela ou falha que só ocorre no navegador.

## Quando não utilizar

- Projeto sem interface.
- Sem runner instalado e sem autorização para instalar.

## Pré-requisitos

- Aplicação executável e navegador instalado.

## Procedimento

1. Escolha poucas jornadas que gerem prejuízo se quebrarem.
2. Localize por papel e nome (`getByRole`, `getByLabel`).
3. Espere por estado visível, nunca por tempo fixo.
4. Falhe em `pageerror` e em erro de console.
5. Cubra um caso de erro e uma largura móvel.

## Saídas

- Specs e resultado real: passou, falhou ou não executado.

## Critérios de aceitação

- Passa em execuções repetidas.
- Limites do ambiente declarados.

## Tratamento de erros

- **Instável**: troque a espera fixa por asserção de estado.
- **Navegador ausente**: relate; não marque como aprovado.

## Exemplo

Checkout: adicionar item, informar cartão de teste, ver "Pedido confirmado" e o número do pedido.
