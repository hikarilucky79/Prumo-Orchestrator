# Compatibilidade

Gerado por `node scripts/make-compat.mjs`. O mesmo conteúdo sai com `prumo capabilities`.

- **Testado:** executado de verdade nesta versão.
- **Implementado:** gerado e conferido, sem uma sessão completa no produto.
- **Experimental:** depende de recursos do produto que não foram confirmados.
- **Não suportado:** não existe ou não é oferecido.

| Ambiente                    | Geral        | MCP stdio    | Skills       | Instruções   | Regras        | Hooks         | Subagentes    | Quatro comandos | Manifesto     |
| --------------------------- | ------------ | ------------ | ------------ | ------------ | ------------- | ------------- | ------------- | --------------- | ------------- |
| OpenAI Codex CLI            | Implementado | Implementado | Implementado | Implementado | Não suportado | Experimental  | Experimental  | Implementado    | Implementado  |
| Claude Code                 | Implementado | Implementado | Implementado | Implementado | Implementado  | Experimental  | Implementado  | Implementado    | Testado       |
| Google Antigravity          | Implementado | Implementado | Implementado | Implementado | Implementado  | Experimental  | Experimental  | Implementado    | Implementado  |
| ChatGPT Desktop (Local MCP) | Experimental | Experimental | Experimental | Implementado | Não suportado | Não suportado | Não suportado | Implementado    | Experimental  |
| MCP Stdio (Genérico)        | Testado      | Testado      | Testado      | Implementado | Não suportado | Não suportado | Não suportado | Implementado    | Não suportado |

## OpenAI Codex CLI

**Evidência**

- Codex CLI 0.178.0 reconheceu o servidor stdio em um projeto descartável com CODEX_HOME isolado.
- Codex CLI 0.178.0 leu a configuração gerada: `codex mcp list` e `codex mcp get prumo`.
- Gravação, atualização e remoção cobertas em tests/install.test.ts.

**Limites**

- Nenhuma sessão nativa interativa do Codex CLI foi executada nesta validação.
- Configuração de projeto .codex/config.toml exige workspace marcado como confiável.
- Hooks automáticos e subagentes nativos não são ativados por padrão.

## Claude Code

**Evidência**

- Manifesto aprovado por `claude plugin validate --strict .` (apenas aviso opcional de ícone).
- O validador estrito do Claude Code 2.1.358 reconheceu as quatro skills e o servidor do plugin gerado.
- Claude Code 2.1.358 leu o servidor: `claude mcp get prumo` (aguardando a aprovação do usuário).
- Comandos e agentes gerados aprovados por `claude plugin validate`.
- Gravação, atualização e remoção cobertas em tests/install.test.ts.

**Limites**

- Nenhuma sessão nativa interativa do Claude Code foi executada nesta validação.
- Hooks permanecem desativados por padrão.
- O aviso ICON_MISSING é opcional para publicação em diretório externo.

## Google Antigravity

**Evidência**

- Gravação, atualização e remoção cobertas em tests/install.test.ts.
- agy plugin validate --strict reconheceu quatro skills e um servidor no plugin gerado.
- O trecho gerado usa o formato de mcp_config.json, distinto do mcp.json portátil.

**Limites**

- Nenhuma conversa com modelo foi executada no Antigravity nesta validação.
- Não altera automaticamente ~/.gemini/config/mcp_config.json.
- A janela do aplicativo não foi aberta; os testes usaram o agy pelo terminal.

## ChatGPT Desktop (Local MCP)

**Evidência**

- Gravação, atualização e remoção cobertas em tests/install.test.ts.
- Requisitos separados de desktop vs web separados por produto.

**Limites**

- Integração explicitamente experimental — não testada em sessão real do ChatGPT Desktop.
- Sem servidor HTTP remoto, túnel, publicação automática, hooks ou subagentes.
- Caminhos absolutos gerados valem apenas para a máquina local selecionada.

## MCP Stdio (Genérico)

**Evidência**

- tests/protocol.test.ts testa Client + StdioClientTransport em fluxo completo.

**Limites**

- Stdout é exclusivo do transporte JSON-RPC stdio.
- Execução de scripts (`check --trust`) não é exposta via MCP.

## Sistemas

| Sistema                    | Situação                                                                          |
| -------------------------- | --------------------------------------------------------------------------------- |
| Windows 11, Node.js 26     | Testado                                                                           |
| Windows 10, Node.js 24.12+ | Suportado, não testado nesta versão                                               |
| Linux                      | Sem instalador; testes e cenários rodados no Ubuntu 24.04                         |
| macOS                      | Sem instalador; a CLI não usa recursos exclusivos do Windows, mas não foi testada |
