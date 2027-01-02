---
name: frontend-design
description: Implementa páginas e componentes de interface com os componentes e tokens do projeto e todos os estados. Tela nova ou redesign começa por problema e três rascunhos. Não use em API, CLI ou banco.
---

# Frontend Design

## Quando utilizar

- Criar ou alterar tela, componente, formulário ou painel.

## Quando não utilizar

- Trabalho sem interface.

## Pré-requisitos

- Contrato dos dados e componentes existentes.

## Procedimento

Tela nova ou redesign segue todos os passos. Ajuste pequeno segue só 1, 5, 6 e 7.

1. Procure componentes prontos com `prumo_analyze` e uma consulta pelo nome da peça.
2. **Problema**: antes do código, escreva usuário, ação principal, aparelho e referências enviadas. Sem referências, escreva "nenhuma enviada"; não invente.
3. **Rascunhos**: faça 3 layouts com estruturas diferentes (ordem, navegação, agrupamento), não só cores. Mostre as capturas e espere a pessoa escolher.
4. **Direção**: carregue `design-system`, mesmo que não tenha sido selecionada, e defina os tokens.
5. Implemente o rascunho escolhido com carregando, vazio, erro com nova tentativa e preenchido, em 1440 e 390 px.
6. Use elementos nativos (`button`, `a`, `label`, `table`) e foco visível. Não coloque dados fictícios no fluxo de produção.
7. Abra a tela e exercite o fluxo principal.
8. **Crítica e medição**: carregue `visual-review`, mesmo que não tenha sido selecionada.

## Saídas

- Problema escrito, rascunho escolhido e interface funcionando nos quatro estados.

## Critérios de aceitação

- Sem erro no console.
- Usa os tokens e componentes do projeto.
- Em tela nova, a pessoa escolheu o rascunho antes da implementação.

## Tratamento de erros

- **Sem captura**: entregue os arquivos dos rascunhos e diga que não viu as telas.
- **Campo opcional ausente**: mostre "Não informado", nunca `NaN` ou zero.
- **Texto longo quebra o layout**: permita quebra de linha e use `min-width: 0`.

## Exemplo

Pedidos: atendente, achar pedido atrasado, desktop, nenhuma referência. Rascunhos: tabela com filtros no topo; lista com detalhe ao lado; colunas por situação.
