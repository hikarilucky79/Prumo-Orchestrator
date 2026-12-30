---
name: debugging
description: Reproduz uma falha, encontra a causa raiz e corrige com teste de regressão. Use com erro, exceção ou resultado incorreto; não use para funcionalidade nova.
---

# Debugging

## Quando utilizar

- Erro, travamento, teste falhando ou resultado incorreto.

## Quando não utilizar

- Funcionalidade nova.
- Limpeza sem defeito.

## Pré-requisitos

- Sintoma, resultado esperado e como reproduzir.

## Procedimento

1. Escreva um teste ou comando mínimo que falhe pelo motivo relatado.
2. Siga o dado da entrada até o ponto em que ele fica errado.
3. Formule uma hipótese e confirme com evidência antes de editar.
4. Corrija a causa, sem `catch` vazio e sem mudança paralela.
5. Rode a reprodução e os testes vizinhos.
6. Procure o mesmo erro em código semelhante.

## Saídas

- Causa raiz, correção mínima e teste que falhava e passou.

## Critérios de aceitação

- O teste falha sem a correção.
- Nenhum erro foi silenciado.

## Tratamento de erros

- **Intermitente**: controle tempo, ordem e estado compartilhado.
- **Não reproduz**: relate o que foi testado e o que falta; não corrija no escuro.

## Exemplo

`arredondar(1.005)` devolve 1: ponto flutuante. Teste vermelho, cálculo em centavos, teste verde.
