# Google Antigravity

Na pasta do projeto:

```powershell
prumo configure antigravity
```

| Arquivo                                                  | Conteúdo                              |
| -------------------------------------------------------- | ------------------------------------- |
| `.agents/rules/prumo.md`                                 | Regra que explica quando usar o Prumo |
| `.prumo-integration/antigravity/mcp_config.snippet.json` | Servidor `prumo` para você copiar     |

O Antigravity lê servidores MCP de um arquivo global. O Prumo não o altera. Para concluir:

1. No Antigravity, abra a configuração de servidores MCP (`mcp_config.json`, em geral em `%USERPROFILE%\.gemini\config`).
2. Copie a entrada `prumo` do trecho gerado para dentro de `mcpServers`.
3. Recarregue os servidores e confira se `prumo` aparece.

A entrada vale para um projeto, porque contém o caminho dele. Para usar outro, gere o trecho lá e troque a entrada.

## Usar

O configurador grava as quatro skills em `.agents/skills/`. Escolha `/prumo-build`, `/prumo-debug`, `/prumo-refator` ou `/prumo-finish` no menu de comandos.

## O que foi testado

A geração e a remoção dos arquivos. O Antigravity não foi aberto, então a leitura da regra e do servidor pela interface ainda precisa ser conferida.
