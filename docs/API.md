# Referência

A CLI e o servidor MCP usam as mesmas operações, validações e transações. No MCP, cada uma se chama `prumo_NOME` e recebe os argumentos como objeto JSON.

```text
prumo COMANDO [opções] [--root DIR] [--file ARGUMENTOS.json]
```

A saída da CLI é JSON. Em caso de erro, o JSON vai para stderr e o código de saída é 1. No PowerShell, prefira `--file` a passar JSON na linha de comando. O arquivo precisa estar dentro do projeto.

## Operações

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
| `prompts`      | `flow`, `goal`                                                       | PRUMO BUILD ou PRUMO FINISH                                               |

`view` aceita `compact` ou `full`. No MCP o padrão segue o perfil: `compact` em `ECONOMY` e `BALANCED`, `full` em `MAXIMUM`. Na CLI o padrão é `full`.

O servidor também publica os prompts MCP `prumo_build` e `prumo_finish`, com o argumento opcional `goal`.

`skills`, `agents`, `workflows`, `capabilities`, `prompts` e `doctor` funcionam antes de `prumo init`.

No contrato, omita `skills` em uma tarefa para a seleção automática. Uma lista vazia significa nenhuma.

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

`prumo.checks.json` é uma lista. Cada item roda `node` com os argumentos, na raiz do projeto, sem shell:

| Campo       | Descrição                                                                                                                                                   |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`        | Nome usado no contrato                                                                                                                                      |
| `kind`      | `typecheck`, `lint`, `build`, `test`, `security`, `performance`, `accessibility`, `responsive`, `regression`, `duplication`, `complexity` ou `requirements` |
| `args`      | Argumentos do Node.js                                                                                                                                       |
| `required`  | `true` por padrão. Uma obrigatória que falha impede a conclusão                                                                                             |
| `timeoutMs` | 100 a 600000. Padrão: 60000                                                                                                                                 |

Só o código de saída, a duração e a situação são gravados. A saída do programa não é.

## Perfis

| Limite             | `ECONOMY` | `BALANCED` | `MAXIMUM` |
| ------------------ | --------: | ---------: | --------: |
| `contextBudget`    |       700 |       1500 |      4000 |
| `maxSkills`        |         2 |          4 |         6 |
| `findings`         |         5 |         10 |        25 |
| `notes`            |         5 |         12 |        40 |
| `minParallelTasks` |         4 |          2 |         2 |
| `maxParallel`      |         1 |          4 |        12 |

`MAXIMUM` também exige um revisor diferente do autor em planos com três ou mais tarefas, risco alto ou arquivos de segurança.

Para mudar um limite no perfil atual, crie `limites.json` com `{ "limits": { "contextBudget": 2500 } }` e execute:

```powershell
prumo profile --file limites.json
```

Escolher um perfil pelo nome volta aos limites padrão dele. `contextBudget` é uma estimativa de três caracteres por token.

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
