---
name: unit-testing
description: Escreve testes rápidos e determinísticos de funções e regras. Use para lógica isolada; não use como única prova de fluxo com rede, banco ou navegador.
---

# Unit Testing

## Quando utilizar

- Regra, validador, parser ou função alterada.
- Regressão de bug.

## Quando não utilizar

- Comportamento que só existe na integração.

## Pré-requisitos

- Contrato público e runner do projeto.

## Procedimento

1. Liste caso normal, limites, entrada inválida e erro esperado.
2. Teste a saída pública, não a implementação.
3. Controle relógio, aleatoriedade e arquivos temporários.
4. Quebre a regra de propósito e veja o teste falhar.
5. Rode só o arquivo durante o trabalho e a suíte no fim.

## Saídas

- Testes e resultado real da execução.

## Critérios de aceitação

- O teste falha quando a regra é quebrada.
- Não depende da ordem.

## Tratamento de erros

- **Teste existente falhou**: confirme se é regressão antes de mudá-lo.
- **Mock demais**: use a implementação real se for rápida.

## Exemplo

`arredondar(2.675, 2)` → `2.68`; `arredondar(NaN)` lança `RangeError`.
