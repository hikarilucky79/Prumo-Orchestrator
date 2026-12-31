# Desempenho

Medianas de execuções locais em 2026-12-30, com a mesma máquina, os mesmos projetos sintéticos e nenhum outro trabalho pesado aberto. AMD Ryzen 3 PRO 5350GE, 14 GB utilizáveis, Windows 11, Node.js 26.13.1. Os dados completos estão em `benchmarks/results/`.

```powershell
pnpm bench
```

## Tempo

Em milissegundos. Pequeno, médio e grande têm 50, 500 e 2.000 arquivos.

| Operação                     | Pequeno 0.1.0 → 0.2.0 | Médio 0.1.0 → 0.2.0 | Grande 0.1.0 → 0.2.0 |
| ---------------------------- | --------------------: | ------------------: | -------------------: |
| Primeira indexação           |             248 → 282 |         1.737 → 798 |        7.366 → 2.253 |
| Nova análise, nada mudou     |              129 → 37 |         1.096 → 204 |          4.661 → 393 |
| Nova análise, um arquivo     |              160 → 52 |         1.163 → 136 |          4.954 → 416 |
| Busca de código              |              124 → 39 |         1.111 → 123 |          4.901 → 413 |
| Gravar uma decisão           |               41 → 27 |            105 → 30 |             340 → 34 |
| Criar plano com 8 tarefas    |             301 → 114 |         2.259 → 350 |          8.922 → 775 |
| `status`                     |              134 → 34 |         1.471 → 129 |          4.585 → 354 |
| `context`                    |              129 → 35 |         1.250 → 114 |          4.355 → 410 |
| Dados do painel              |              825 → 57 |         3.941 → 223 |         13.767 → 731 |
| Mudança até chegar ao painel |           1.192 → 180 |         4.265 → 336 |         14.806 → 858 |
| 8 reservas ao mesmo tempo    |         2.762 → 1.117 |       7.981 → 2.469 |       10.452 → 4.543 |
| Reservas atendidas           |             8/8 → 8/8 |           5/8 → 8/8 |            2/8 → 8/8 |

| Inicialização                         | 0.1.0 | 0.2.0 |
| ------------------------------------- | ----: | ----: |
| `prumo --help`                        |   430 |   139 |
| `prumo status`                        |   517 |   190 |
| Servidor MCP pronto                   |   495 |   285 |
| Referência: Node.js sem carregar nada |    50 |    44 |

## Memória e disco

| Medida                              | Pequeno 0.1.0 → 0.2.0 | Médio 0.1.0 → 0.2.0 | Grande 0.1.0 → 0.2.0 |
| ----------------------------------- | --------------------: | ------------------: | -------------------: |
| Aumento de memória do processo (MB) |               43 → 62 |            88 → 116 |            159 → 106 |
| Banco (KB)                          |             448 → 164 |       4.224 → 1.320 |       16.760 → 5.104 |

## Texto que o modelo lê

Caracteres devolvidos por uma mudança completa de um arquivo, de `init` a `finish`, sobre o código do próprio Prumo e com o perfil padrão (`node benchmarks/flow.mjs`):

| Etapa            |      0.1.0 |     0.2.0 |
| ---------------- | ---------: | --------: |
| `analyze`        |     10.996 |     1.718 |
| `plan`           |     12.611 |       526 |
| `build`          |     11.731 |       599 |
| `context`        |      4.574 |     3.304 |
| Demais respostas |      6.050 |       797 |
| **Total**        | **45.962** | **6.944** |

A lista de ferramentas, lida uma vez por conversa, cresceu de 13.309 para 15.299 caracteres, porque há mais operações e descrições.

## O que piorou

- A primeira indexação de projetos pequenos ficou cerca de 30 ms mais lenta. Ela agora calcula assinaturas para achar trechos parecidos.
- O processo usa mais memória em projetos pequenos e médios.
- A lista de ferramentas é maior.

## Como ler estes números

- Os tempos foram medidos antes da troca do nome para Prumo. O texto da tabela anterior foi medido de novo depois.
- São caracteres e milissegundos medidos aqui, não uma promessa de economia. O consumo de uma conversa inclui o raciocínio do modelo e a leitura do código, que não foram medidos.
- Os projetos sintéticos têm muitas funções repetidas. Isso aumenta as respostas da 0.1.0, que listava todas. Por isso a comparação de texto usa código real.
- A medição da 0.1.0 foi feita antes das mudanças. Uma repetição do projeto pequeno logo depois variou bastante em algumas operações: 129 e 295 ms na análise sem mudanças. Diferenças pequenas não são conclusivas.
- As verificações exigidas são iguais nos três perfis e nas duas versões.

## Leitura de Go (depois da 0.2.0)

Medido em 2026-12-31 num contêiner Linux (Intel Xeon 2,1 GHz, 4 núcleos, Node.js 24.24.0), medianas de três rodadas alternadas. Não é a máquina das tabelas acima: compare só as duas colunas.

| Projeto sintético JS/TS grande (2.000 arquivos) | Antes | Depois |
| ----------------------------------------------- | ----: | -----: |
| Primeira indexação                              | 1.468 |  1.447 |
| Nova análise, nada mudou                        |    79 |     83 |
| Nova análise, um arquivo                        |    64 |     66 |

Em projetos Go há custo novo, porque antes os `.go` só tinham o conteúdo conferido. Com gin, cobra e golang.org/x/tools (1.308 arquivos Go, 8,3 MB), a primeira indexação passou de cerca de 200 ms para 690 ms, e a análise sem mudanças, de 60 ms para 100 ms.

Num projeto muito grande, a biblioteca padrão do Go 1.27.5 (cerca de 8.000 arquivos monitorados, 160 MB na pasta), a primeira indexação passou de 0,4 s para 5,4 s e a análise sem mudanças, de 270 ms para 430 ms. `status` ficou em cerca de 100 ms e `remember`, em 30 ms. Medições no Linux, com Node 24.24.
