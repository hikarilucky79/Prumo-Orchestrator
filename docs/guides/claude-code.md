# Claude Code

Na pasta do projeto:

```powershell
prumo configure claude-code
```

| Arquivo                             | Conteúdo                                     |
| ----------------------------------- | -------------------------------------------- |
| `.mcp.json`                         | Servidor `prumo`; os outros são preservados  |
| `CLAUDE.md`                         | Um bloco curto, entre marcadores             |
| `.claude/commands/prumo-build.md`   | Comando `/prumo-build`                       |
| `.claude/commands/prumo-finish.md`  | Comando `/prumo-finish`                      |
| `.claude/commands/prumo-debug.md`   | Comando `/prumo-debug`                       |
| `.claude/commands/prumo-refator.md` | Comando `/prumo-refator`                     |
| `.claude/agents/prumo-*.md`         | Agentes opcionais: arquitetura, QA e revisão |

Na primeira abertura, o Claude Code pergunta se você aprova o servidor `prumo`. Confira com `/mcp` ou:

```powershell
claude mcp get prumo
```

## Usar

Use `/prumo-build`, `/prumo-debug`, `/prumo-refator` ou `/prumo-finish` no projeto. No plugin, o host pode prefixar o nome com `prumo:`.

## Editou um comando ou agente?

Suas versões são mantidas nas próximas configurações. Para voltar às originais, com cópia das suas:

```powershell
prumo configure claude-code --force
```

`.mcp.json` guarda caminhos deste computador. Não o envie ao repositório se outras pessoas usam o projeto.

## O que foi testado

O Claude Code 2.1.358 leu o servidor e o deixou aguardando aprovação. `claude plugin validate` aprovou o plugin, os comandos e os agentes. Nenhuma sessão com modelo foi executada.
