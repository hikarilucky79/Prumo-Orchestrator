---
name: documentation
description: Escreve ou corrige README, guias, referência e changelog conferindo comandos no projeto. Não use para comentários de código ou texto sem fonte verificável.
---

# Documentation

## Quando utilizar

- Instalação, uso, API ou limite mudou.

## Quando não utilizar

- Texto que não pode ser conferido.

## Pré-requisitos

- Comportamento final e público-alvo.

## Procedimento

1. Comece pelo que o leitor quer fazer.
2. Execute cada comando antes de publicar.
3. Mostre um exemplo mínimo que funcione.
4. Declare requisitos, limites e como desfazer.
5. Remova instruções antigas e confira os links.

## Saídas

- Documento atualizado com comandos testados.

## Critérios de aceitação

- Todo caminho e opção existe.
- Nada não testado aparece como garantido.

## Tratamento de erros

- **Não foi possível testar**: marque como não verificado.
- **Texto longo**: mova o detalhe para a referência.

## Exemplo

"Requer Node 24. `npm ci && npm test` deve terminar com 0 falhas."
