---
name: performance-optimization
description: Mede um cenário lento, ataca o maior gargalo e compara antes e depois. Use com lentidão, memória ou bundle; não use sem cenário mensurável.
---

# Performance Optimization

## Quando utilizar

- Lentidão relatada, consumo alto ou bundle grande.

## Quando não utilizar

- Suspeita sem medição possível.

## Pré-requisitos

- Cenário repetível e meta.

## Procedimento

1. Meça várias vezes e guarde mediana e faixa.
2. Use um profiler para achar a maior parcela do tempo.
3. Faça a menor mudança que ataque essa parcela.
4. Repita a mesma medição, na mesma máquina e com os mesmos dados.
5. Confirme que o resultado funcional é o mesmo.
6. Descarte a mudança se o ganho ficar dentro da variação.

## Saídas

- Números brutos antes e depois, gargalo e mudança.

## Critérios de aceitação

- Mesmo cenário nas duas medições.
- Nenhum número estimado apresentado como medido.

## Tratamento de erros

- **Variação alta**: aqueça, aumente as repetições e feche outros processos.
- **Cache desatualizado**: invalide por conteúdo ou versão.

## Exemplo

Listagem de 2.000 itens: 840 ms → 95 ms ao trocar uma consulta por item por uma única consulta.
