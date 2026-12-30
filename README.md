# Prumo Orchestrator

O Prumo dá a um agente de programação um plano que sobrevive à conversa e uma regra simples: nada é concluído sem prova atual.

Ele roda no seu computador, ao lado do Codex, do Claude Code, do Antigravity ou de qualquer cliente MCP. O agente continua escrevendo o código. O Prumo guarda requisitos, tarefas e evidências, aponta código que já existe no projeto e recusa a conclusão quando um teste falha ou um arquivo muda depois de aprovado.

- **Retomada:** o estado fica em SQLite. Se o processo cair, outro agente continua do mesmo ponto.
- **Evidência:** cada requisito precisa de um arquivo entregue ou de uma verificação aprovada. Editar o arquivo depois anula a prova.
- **Menos contexto:** o agente recebe os arquivos e as linhas ligados à tarefa, não o projeto inteiro.
- **Sem agentes por padrão:** subagentes só entram com autorização e tarefas de fato independentes.
- **Local:** sem conta, chave de API ou telemetria. O painel só atende neste computador.

## Instalar

Requer Windows 10 ou 11 e Node.js 24.12+ (linha 24) ou 26. Baixe este repositório (ou extraia o pacote) e execute dentro da pasta:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install.ps1 -AddToUserPath
```

Abra outro terminal e confira:

```powershell
prumo --version
```

A partir do código-fonte, o mesmo script usa o pnpm 10.33 para instalar dependências e compilar. Veja o [guia de instalação](docs/guides/windows.md). Linux e macOS usam `node dist/apps/cli/index.js`; esses sistemas não foram testados.

## Usar

Na pasta do seu projeto, conecte o ambiente que você usa:

```powershell
prumo configure claude-code
```

Para instalar uma vez e usar em todos os projetos, gere o plugin e siga o [guia do plugin](docs/guides/plugin.md).

Depois faça dois pedidos ao agente:

```text
/prumo-build Adicionar filtro por categoria na lista de produtos
/prumo-finish
```

No Codex e no Antigravity, escreva `PRUMO BUILD:` seguido do objetivo e, depois, `PRUMO FINISH`.

Para acompanhar no navegador:

```powershell
prumo dashboard
```

Quer ver antes com dados de exemplo? Use `prumo dashboard --demo`.

## Como funciona

```text
pedido → análise → plano → reserva → código → verificação → entrega → revisão → conclusão
```

1. O agente procura código existente e registra um plano com critérios verificáveis.
2. Reserva uma tarefa, faz a mudança e roda as verificações de `prumo.checks.json`.
3. Entrega com a evidência. O Prumo confere os arquivos por conta própria.
4. A revisão procura problemas. `finish` só aceita evidências que ainda valem.

O Prumo não chama modelos nem escreve código. A qualidade da solução depende do agente que você usa.

## Perfis de uso

| Perfil     | Quando usar                              | Contexto por página | Skills por tarefa | Tarefas simultâneas |
| ---------- | ---------------------------------------- | ------------------: | ----------------: | ------------------: |
| `ECONOMY`  | Mudanças pequenas ou limite de uso baixo |          700 tokens |                 2 |                   1 |
| `BALANCED` | Dia a dia (padrão)                       |         1500 tokens |                 4 |               até 4 |
| `MAXIMUM`  | Mudança ampla ou arriscada               |         4000 tokens |                 6 |              até 12 |

```powershell
prumo profile ECONOMY
```

As verificações exigidas são as mesmas nos três. Os limites podem ser ajustados um a um: veja a [referência](docs/API.md#perfis).

## Documentação

- [Guia rápido](docs/GUIA-RAPIDO.md)
- Ambientes: [Codex](docs/guides/codex.md), [Claude Code](docs/guides/claude-code.md), [Antigravity](docs/guides/antigravity.md), [ChatGPT](docs/guides/chatgpt.md) e a [matriz de compatibilidade](docs/COMPATIBILITY.md)
- [Plugin para todos os projetos](docs/guides/plugin.md)
- [Exemplos de workflows](docs/guides/workflows.md), [criar uma skill](docs/guides/create-skill.md), [criar um agente](docs/guides/create-agent.md)
- [Solução de problemas](docs/TROUBLESHOOTING.md)
- [Referência de comandos](docs/API.md), [arquitetura](docs/ARCHITECTURE.md), [desempenho](docs/PERFORMANCE.md)
- [Auditoria da versão 0.2.0](docs/FINAL-AUDIT.md) e [mudanças](CHANGELOG.md)

## Desenvolver

```powershell
pnpm install --frozen-lockfile --ignore-scripts
pnpm verify
```

`pnpm verify` roda tipos, lint, formatação, testes, build e testes do painel no navegador. `pnpm scenarios` executa os oito cenários de ponta a ponta, e `pnpm package` gera o pacote local em `release/`.

## Licença

[MIT](LICENSE)
