---
name: frontend-design
description: Implementa páginas e componentes de interface com os componentes e tokens do projeto e todos os estados. Não use em API, CLI ou banco.
---

# Frontend Design

## Quando utilizar

- Criar ou alterar tela, componente, formulário ou painel.

## Quando não utilizar

- Trabalho sem interface.

## Pré-requisitos

- Contrato dos dados e componentes existentes.

## Procedimento

1. Procure componentes prontos com `prumo_analyze` e uma consulta pelo nome da peça.
2. Defina o que o usuário precisa ver primeiro e a ação principal.
3. Implemente carregando, vazio, erro com nova tentativa e preenchido.
4. Use elementos nativos (`button`, `a`, `label`, `table`) e foco visível.
5. Não coloque dados fictícios no fluxo de produção.
6. Abra a tela e exercite o fluxo principal.

## Saídas

- Interface funcionando nos quatro estados e build aprovado.

## Critérios de aceitação

- Sem erro no console.
- Usa os tokens e componentes do projeto.

## Tratamento de erros

- **Campo opcional ausente**: mostre "Não informado", nunca `NaN` ou zero.
- **Texto longo quebra o layout**: permita quebra de linha e use `min-width: 0`.

## Exemplo

Lista de pedidos: reaproveita `Table`; vazio explica como criar o primeiro pedido; erro oferece "Tentar de novo".
