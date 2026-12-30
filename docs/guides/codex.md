# Codex

Na pasta do projeto:

```powershell
prumo configure codex
```

| Arquivo              | Conteúdo                                       |
| -------------------- | ---------------------------------------------- |
| `.codex/config.toml` | Servidor `prumo`, entre marcadores             |
| `AGENTS.md`          | Um bloco curto que explica quando usar o Prumo |

O Codex só lê `.codex/config.toml` em projetos marcados como confiáveis. Abra o projeto uma vez, aceite a confiança e confira:

```powershell
codex mcp list
```

O servidor `prumo` deve aparecer como `enabled`.

## Usar

Em `.agents/skills/`, o configurador grava as quatro skills. Digite `$` e escolha `prumo-build`, `prumo-debug`, `prumo-refator` ou `prumo-finish`. Acrescente o objetivo.

## Se já existir um servidor `prumo`

O configurador não sobrescreve uma entrada escrita à mão. Ele responde `review`. Remova a entrada antiga e repita o comando.

## O que foi testado

O Codex CLI 0.178.0 leu a configuração gerada, inclusive com acento no caminho. Nenhuma sessão com modelo foi executada. Subagentes e hooks do Codex não são ativados pelo Prumo.
