# Claude Code

Na pasta do projeto:

```powershell
prumo configure claude-code
```

| Arquivo                            | Conteúdo                                     |
| ---------------------------------- | -------------------------------------------- |
| `.mcp.json`                        | Servidor `prumo`; os outros são preservados  |
| `CLAUDE.md`                        | Um bloco curto, entre marcadores             |
| `.claude/commands/prumo-build.md`  | Comando `/prumo-build`                       |
| `.claude/commands/prumo-finish.md` | Comando `/prumo-finish`                      |
| `.claude/agents/prumo-*.md`        | Agentes opcionais: arquitetura, QA e revisão |

Na primeira abertura, o Claude Code pergunta se você aprova o servidor `prumo`. Confira com `/mcp` ou:

```powershell
claude mcp get prumo
```

## Usar

```text
/prumo-build Adicionar filtro por categoria na lista de produtos
/prumo-finish
```

## Editou um comando ou agente?

Suas versões são mantidas nas próximas configurações. Para voltar às originais, com cópia das suas:

```powershell
prumo configure claude-code --force
```

`.mcp.json` guarda caminhos deste computador. Não o envie ao repositório se outras pessoas usam o projeto.

## O que foi testado

O Claude Code 2.1.358 leu o servidor e o deixou aguardando aprovação. `claude plugin validate` aprovou o plugin, os comandos e os agentes. Nenhuma sessão com modelo foi executada.
