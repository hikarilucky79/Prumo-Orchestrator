# Referência técnica

A superfície pública contém exatamente `/prumo-build`, `/prumo-finish`, `/prumo-debug` e `/prumo-refator`. No MCP, prompts e ferramentas têm esses quatro nomes sem a barra. A chamada inicial aceita `goal` e, no servidor global, `root`. Ela inicia ou recupera a memória, inspeciona o projeto e devolve as instruções para o host. O agente do ambiente realiza as edições.

## Integração interna

A partir desta versão, um cliente que chamava `prumo_NOME` usa a ferramenta do fluxo com `{"action":"NOME","input":{}}`. Os servidores anteriores precisam ser atualizados junto das skills. O campo `input` passa pela validação estrita da operação. Só a ferramenta `prumo-finish` aceita a ação final. Nenhuma ferramenta executa verificações de shell.

```json
{
  "name": "prumo-debug",
  "arguments": {
    "action": "plan",
    "input": { "goal": "Falha ao salvar perfil" }
  }
}
```

A CLI mantém o transporte de manutenção e automação local para scripts existentes. A ajuda lista apenas os quatro fluxos. A invocação com barra no terminal imprime as instruções para o host. O menu do agente é o ponto de entrada para execução.

## Operações internas

| Operação       | Argumentos                                                           | Resultado                                                                 |
| -------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `init`         | —                                                                    | Cria `.prumo/`                                                            |
| `status`       | `view`                                                               | Etapa, tarefas, requisitos e `next`                                       |
| `analyze`      | `query`, `view`                                                      | Código e bibliotecas a reutilizar, duplicação, complexidade               |
| `plan`         | `goal` ou `contract`; `host`, `view`                                 | Valida e grava o plano                                                    |
| `route`        | `goal`, `files`, `tasks`, `risks`, `maxAgents`…                      | Modo de execução, papéis e skills, sem gravar                             |
| `build`        | `actor`; `parallel`, `task`, `view`                                  | Reserva tarefas e devolve `lease`, requisitos e trechos a reutilizar      |
| `report`       | `task`, `lease`, `decision`, `reason`, `evidence`; `error`, `tokens` | Entrega a tarefa, ou registra a falha com `error`                         |
| `review`       | `actor`, `observation`; `issues`                                     | Registra a revisão                                                        |
| `optimize`     | `task`, `reason`                                                     | Reabre uma tarefa concluída e as que dependem dela                        |
| `finish`       | —                                                                    | Conclui, se tudo estiver comprovado                                       |
| `replan`       | `task`, `description`, `reason`                                      | Reescreve uma tarefa pendente                                             |
| `pause`        | —                                                                    | Libera as reservas sem gastar tentativa                                   |
| `resume`       | `extraAttempts` (1 a 3)                                              | Retoma após pausa ou queda. Com `extraAttempts`, reabre um plano `FAILED` |
| `cancel`       | —                                                                    | Encerra o plano                                                           |
| `handoff`      | —                                                                    | Resumo em Markdown para outro ambiente                                    |
| `context`      | `task`, `budget`, `offset`                                           | Uma página de arquivos, símbolos, linhas e decisões                       |
| `remember`     | `category`, `note`                                                   | Grava `decision`, `architecture` ou `conventions`                         |
| `skills`       | `name`, `view`                                                       | Lista, ou o texto de uma skill                                            |
| `agents`       | `view`                                                               | Papéis disponíveis                                                        |
| `workflows`    | `id`, `adapt`, `goal`, `view`                                        | Lista, detalhe ou adaptação ao projeto                                    |
| `profile`      | `name`, `limits`                                                     | Consulta ou troca o perfil                                                |
| `doctor`       | —                                                                    | Versões, perfil e verificações                                            |
| `capabilities` | —                                                                    | Matriz de compatibilidade e ferramentas instaladas                        |
| `prompts`      | `flow`, `goal`                                                       | Instruções de um dos quatro fluxos                                        |

### Linguagens

`analyze` lê símbolos de JavaScript, TypeScript, CSS (variáveis) e Go (funções, métodos, structs e interfaces; exportado quando o nome começa com maiúscula). Arquivos `_test.go`, os de `testdata` e os que começam com `_` não viram candidatos e corpos Go não entram na detecção de duplicatas.

Python, Rust, Java, Kotlin, C#, PHP, Ruby, Swift, C, C++, Dart, Lua, Luau, Vue, Svelte e Astro são monitorados, mas seus símbolos não são lidos. Quando não há candidato e existe algum desses arquivos, `recommendation` é `SEARCH`, `reason` traz um comando de busca manual e o campo `unanalyzed` lista `{language, files}`. `SEARCH` não é uma decisão válida em `report`: procure e então escolha.

`go.mod`, `go.sum`, `go.work`, `.s`, `.dart`, `.lua` e `.luau`, como os demais arquivos monitorados, anulam verificações e revisão quando mudam e aparecem em `undeclared` se alterados fora do escopo.

Pastas de saída (`build`, `out`, `target`, `dist` e `coverage`) são ignoradas. Dentro de um módulo Go elas são pacotes comuns, e seus arquivos `.go` e `.s` são monitorados. `vendor`, `node_modules` e arquivos acima de 2 MB continuam fora; os grandes aparecem em `skipped`.

### Verificações sugeridas

Sem `prumo.checks.json`, `doctor` devolve em `suggestion` uma proposta lida dos manifestos da raiz: `go test ./...` para `go.mod`; os scripts `typecheck`, `lint`, `test` e `build` que existirem em `package.json`, com `node --run` (que não executa os scripts `pre` e `post`); e `analyze` e, havendo a pasta `test`, `test` de Dart ou Flutter para `pubspec.yaml`. Nada é gravado nem executado. A proposta vale para o sistema em que foi gerada: no Windows, Dart e Flutter usam `cmd`.

`view` aceita `compact` ou `full`. No MCP o padrão segue o perfil: `compact` em `ECONOMY` e `BALANCED`, `full` em `MAXIMUM`. Na CLI o padrão é `full`.

O plano registra o fluxo que o originou. Um report de debug inclui `diagnosis` com `symptom`, `hypothesis`, `cause`, `regression`. Em refator, envie `comparison` com `before`, `after`, `behavior`. Todos esses campos são textos curtos. A análise captura complexidade e grupos de duplicação no escopo antes e depois.

`skills`, `agents`, `workflows`, `capabilities`, `prompts` e `doctor` funcionam antes de `prumo init`.

No contrato, omita `skills` em uma tarefa para a seleção automática. Uma lista vazia significa nenhuma.

Para iniciar outra entrega sem exigir /prumo-finish, o host pode informar `previousRevision` na ação plan depois de uma entrega em VALIDATING. O núcleo confere novamente todas as provas, rejeita uma revisão desatualizada e guarda até cinco resumos. A auditoria continua disponível para o plano atual.

O contrato limita `maxDepth` a zero ou um nível. Para confirmar um agente real após a reserva use a ação build com actor do principal, task, lease e worker. Somente o principal reserva. As decisões novas são REUSE, ADAPT, EXTEND, EXTRACT e CREATE. REFACTOR continua legível em registros antigos.

### Exemplo de entrega

```json
{
  "task": "T1",
  "lease": "7f0c4d0e-5a51-4c62-9d64-0b3f0d6c2a11",
  "decision": "REUSE",
  "reason": "Usa Button e Card existentes",
  "evidence": [
    {
      "criterion": "R2",
      "file": "src/ProductList.tsx",
      "observation": "Mostra Esgotado sem estoque"
    }
  ]
}
```

Envie evidência só para requisitos do tipo `artifact`. Os do tipo `check` são comprovados pela última execução aprovada, com os arquivos atuais.

## Somente na CLI

Estas ações executam código ou importam conteúdo. Por isso não existem no MCP e exigem `--trust`, que declara que você revisou o conteúdo.

| Comando                    | O que faz                                        |
| -------------------------- | ------------------------------------------------ |
| `check --trust`            | Executa `prumo.checks.json`                      |
| `import-skill DIR --trust` | Copia uma skill para o projeto                   |
| `library ARQUIVO --trust`  | Registra bibliotecas aprovadas                   |
| `worktree TAREFA --trust`  | Cria uma cópia Git isolada em `.prumo/worktrees` |
| `loop TAREFA --trust`      | Implementa, testa e julga até aprovar ou parar   |

| Comando                                        | O que faz                                                                       |
| ---------------------------------------------- | ------------------------------------------------------------------------------- |
| `configure HOST` (`--dry-run`, `--force`)      | Conecta um ambiente ao projeto, com backup                                      |
| `unconfigure` (`--dry-run`, `--remove-memory`) | Desfaz a conexão                                                                |
| `adapter HOST` (`--bundle`)                    | Mostra a configuração sem gravar                                                |
| `dashboard` (`--port`, `--demo`)               | Abre o painel em `127.0.0.1`                                                    |
| `mcp` (`--global`)                             | Inicia o servidor em stdio. Com `--global`, atende o projeto aberto no ambiente |
| `plugin PASTA`                                 | Gera o plugin para Claude Code, Codex e Antigravity                             |
| `schema`                                       | Esquema JSON do contrato                                                        |

`HOST` é `codex`, `claude-code`, `antigravity`, `chatgpt` ou `mcp`. `configure` também aceita `all`.

## Verificações

`prumo.checks.json` é uma lista. Cada item roda `node`, ou o programa de `command`, com os argumentos, na raiz do projeto, sem shell:

| Campo       | Descrição                                                                                                                                                                                                                                                                                         |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`        | Nome usado no contrato                                                                                                                                                                                                                                                                            |
| `kind`      | `typecheck`, `lint`, `build`, `test`, `security`, `performance`, `accessibility`, `responsive`, `regression`, `duplication`, `complexity`, `requirements`, `functionality`, `correctness`, `architecture`, `organization`, `reuse`, `maintainability`, `visual`, `testability` ou `documentation` |
| `command`   | Opcional. Nome de um programa do `PATH`, como `go`, sem caminho. Só entradas absolutas do `PATH` são consultadas, também pelo processo iniciado, e a pasta do projeto não é pesquisada por conta própria. No Windows só `.exe` e `.com`                                                           |
| `args`      | Argumentos do Node.js, ou de `command`                                                                                                                                                                                                                                                            |
| `required`  | `true` por padrão. Uma obrigatória que falha impede a conclusão                                                                                                                                                                                                                                   |
| `timeoutMs` | 100 a 600000. Padrão: 60000                                                                                                                                                                                                                                                                       |

Só o código de saída, a duração e a situação são gravados. A saída do programa não é.

## Loop

`prumo loop T1 --trust` exige um repositório Git com um commit e a tarefa reservada com `build`. A saída é um JSON com `approved`, `stopped`, `message`, `isolation`, `warnings`, `rounds` e `files`. O código de saída é 1 quando não houve aprovação.

### `prumo.loop.json`

| Campo         | Descrição                                                                                                |
| ------------- | -------------------------------------------------------------------------------------------------------- |
| `image`       | Imagem dos containers. Padrão `node:24-alpine`. Não é baixada sozinha: use `docker pull`                 |
| `implementer` | `command` (um nome, sem caminho), `args`, `network` (padrão `false`), `env` (nomes repassados) e `image` |
| `judge`       | Os mesmos campos                                                                                         |
| `limits`      | `memoryMb` (1024), `cpus` (1), `pids` (256), `timeoutMs` por comando (600000)                            |
| `budget`      | `timeMs` (3600000) e, opcional, `tokens`                                                                 |
| `checks`      | Opcional. No formato de `prumo.checks.json`, que é usado quando ausente                                  |

### O que cada programa recebe

O implementador roda em `/work`, a cópia da tarefa, e recebe pela entrada padrão `task`, `requirements`, `attempt`, `feedback` (motivos da rodada anterior) e `failures` (final da saída das verificações que falharam). Numa retomada em outro processo, `failures` começa vazio.

O juiz recebe pela entrada padrão, e em `/work/input.json`, apenas `instructions`, `requirements`, `tests` (nome, tipo, situação, código e duração, sem a saída) e `diff`. Ele deve imprimir, como saída ou como última linha:

```json
{ "verdict": "REPROVADO", "reasons": ["soma(1, 2) não é 3"], "tokens": 900 }
```

Verificação obrigatória que falha, nenhum arquivo alterado, arquivo fora de `files`, link, caminho sensível, conteúdo que não é texto UTF-8 de até 16 MB, nome que difere só em maiúsculas ou mudança em `prumo.checks.json` e `prumo.loop.json` reprovam sem chamar o juiz.

Resposta do juiz fora do formato, erro, estouro de tempo ou comando que não inicia nunca aprovam: a rodada é gravada como `ERRO`, gasta orçamento mas não tentativa, o loop para e a tarefa continua reservada.

No Docker, os códigos de saída 125 a 127 contam como comando que não inicia, mesmo que o programa tenha chegado a rodar. Isso vale também para verificações com `required: false`.

As verificações rodam numa cópia do projeto como está naquele momento, mais as alterações da tarefa. Arquivos ignorados criados pelo implementador não entram nessa cópia nem na entrega.

### Parada

| `stopped`     | Quando                                                                | Efeito na tarefa                            |
| ------------- | --------------------------------------------------------------------- | ------------------------------------------- |
| `limite`      | `maxAttempts` rodadas, somando as execuções anteriores                | O plano falha. `resume` com `extraAttempts` |
| `sem mudança` | A rodada terminou com o mesmo diff da rodada reprovada                | Exige `replan`                              |
| `orçamento`   | Tempo das rodadas, ou tokens informados, acabou                       | Volta a pendente                            |
| `erro`        | Juiz ou comando sem resposta válida, ou arquivo mudado durante o loop | Continua reservada                          |

Tokens só contam quando informados: o juiz no campo `tokens`, o implementador numa linha `{"tokens": 900}`.

### Métricas de tokens

Cada rodada guarda o número de cada papel em `roles`: `null` quando o programa rodou e não informou, ausente quando não foi chamado. `status` soma tudo em `telemetry.loopTokens`, que é `null` sem rodadas.

| Campo            | Como é calculado                                                                 |
| ---------------- | -------------------------------------------------------------------------------- |
| `total`          | Soma do informado, inclusive em rodadas `ERRO`. `null` quando nada foi informado |
| `partial`        | Alguma rodada ou algum papel chamado ficou sem número                            |
| `averagePerTask` | `total` dividido pelas tarefas com algum número, arredondado                     |
| `rejected`       | Só rodadas `REPROVADO`                                                           |
| `approval`       | Média de rodadas sem `ERRO` nas tarefas aprovadas                                |
| `coverage`       | Rodadas e tarefas, e quantas informaram                                          |
| `unseparated`    | Total de rodadas de versões anteriores, que guardavam um número para os dois     |

Uma rodada interrompida com Ctrl+C ou `SIGTERM` não é gravada, nem os tokens que ela já tinha gasto, e o total não a marca como parcial. O número do juiz é contado mesmo quando a resposta é recusada. A linha do implementador vale mesmo que muita saída venha depois.

O estado recusa texto que pareça segredo. Se isso acontecer com uma rodada, ela é gravada com veredito e tokens e um aviso no lugar dos motivos, e o implementador recebe esse aviso. Uma aprovação cujos nomes de arquivo pareçam segredo vira `REPROVADO`, e nada é entregue.

Se o processo morrer no meio da aplicação dos arquivos aprovados, rode `loop` de novo antes de um `replan`: o `replan` descarta a aprovação, e o que já foi escrito fica no projeto.

Nas rodadas antigas os dois papéis aparecem como "não informado", e o número pode incluir só um deles. Um `0` informado é mantido como zero.

As métricas cobrem só os loops do plano atual: um plano novo apaga os anteriores, e reabrir uma tarefa já aprovada recomeça as rodadas dela. Os tokens de `report` são outra fonte e não entram aqui.

`prumo metrics --model "nome"` lê essas métricas e reescreve no `README.md` do projeto o trecho entre `<!-- prumo:metrics:start -->` e `<!-- prumo:metrics:end -->`, com a data local, o modelo informado e a amostra. Os dois marcadores precisam existir uma vez cada; senão nada é escrito. Não há cálculo de economia de tokens. Existe só na CLI.

### Cópia e limites

A cópia contém os arquivos versionados e os novos não ignorados, como estão no projeto, sem `.env`, chaves, `node_modules` ou `.prumo`. Sem rede, a imagem precisa trazer o que os testes usam. O diff é texto produzido pelo implementador e pode tentar influenciar o juiz. Rede liberada dá ao comando acesso a tudo que o container alcança. O limite de disco não é controlado. Só o conteúdo dos arquivos é entregue: uma mudança apenas de permissão não é.

Ctrl+C, fechar o terminal e `SIGTERM` removem o container. O limite de tempo é contado pelo processo do Prumo: se ele for morto à força, o container continua até o próximo `loop` da mesma tarefa, que o remove.

## Perfis

O nível automático depende do fluxo, risco, quantidade de tarefas, requisitos e arquivos. Os limites por página são estimativas de três caracteres por token. O núcleo não altera parâmetros do modelo.

| Nível    | Contexto | Skills antes das dependências | Tarefas simultâneas | Estratégias até |
| -------- | -------: | ----------------------------: | ------------------: | --------------: |
| FAST     |      700 |                             2 |                   1 |               1 |
| STANDARD |     1500 |                             4 |                   4 |               3 |
| ADVANCED |     2200 |                             5 |                   6 |               5 |
| DEEP     |     3000 |                             6 |                   8 |               7 |
| MAXIMUM  |     4000 |                             6 |                  12 |               9 |

Os perfis legados ECONOMY e BALANCED seguem aceitos no transporte interno. MAXIMUM exige revisor diferente em planos com três ou mais tarefas, risco alto ou arquivos de segurança. A ausência desse revisor é uma pendência real.

## Qualidade

A ação review admite `audit`, uma lista de itens com `dimension`, `status` e `evidence`. Confira os nomes em `status.quality` na visão completa. Cada dimensão mantém PASSED, FAILED, BLOCKED, NOT_VERIFIED ou NOT_APPLICABLE. Resultados de comandos são vinculados ao conteúdo verificado. Constatações manuais são declarações do revisor. Falhas e bloqueios declarados impedem aprovação. Sem prova aplicável, o estado continua NOT_VERIFIED. Nenhuma média substitui uma verificação obrigatória.

## Painel

Somente leitura. Só aceita `GET` e `HEAD` para `127.0.0.1` ou `localhost`.

| Rota                | Conteúdo                                        |
| ------------------- | ----------------------------------------------- |
| `/api/health`       | Situação do servidor                            |
| `/api/snapshot`     | Tudo o que as páginas mostram                   |
| `/api/events`       | O mesmo conteúdo a cada mudança, por SSE        |
| `/api/context`      | Página de contexto (`task`, `budget`, `offset`) |
| `/api/skills/NOME`  | Texto de uma skill                              |
| `/api/workflows/ID` | Workflow, com adaptação opcional                |

`?demo=1` troca os dados pelo projeto de exemplo.
