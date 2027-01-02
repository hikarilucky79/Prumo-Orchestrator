# Prumo Orchestrator

[![verify](https://github.com/hikarilucky79/Prumo-Orchestrator/actions/workflows/verify.yml/badge.svg)](https://github.com/hikarilucky79/Prumo-Orchestrator/actions/workflows/verify.yml)

O Prumo dá a um agente de programação um plano que sobrevive à conversa e uma regra simples: nada é concluído sem prova atual.

Ele roda no seu computador, ao lado do Codex, do Claude Code, do Antigravity ou de qualquer cliente MCP. O agente continua escrevendo o código. O Prumo guarda requisitos, tarefas e evidências, aponta código que já existe no projeto e recusa a conclusão quando um teste falha ou um arquivo muda depois de aprovado.

- **Retomada:** o estado fica em SQLite. Se o processo cair, outro agente continua do mesmo ponto.
- **Evidência:** cada requisito precisa de um arquivo entregue ou de uma verificação aprovada. Editar o arquivo depois anula a prova.
- **Menos contexto:** o agente recebe os arquivos e as linhas ligados à tarefa, não o projeto inteiro.
- **Sem agentes por padrão:** subagentes só entram com autorização e tarefas de fato independentes.
- **Local:** sem conta, chave de API ou telemetria. O painel só atende neste computador.

## Instalar

Requer Windows 10 ou 11 e Node.js 24.12+ (linha 24) ou 26. Baixe o pacote pronto em [Releases](https://github.com/hikarilucky79/Prumo-Orchestrator/releases), ou clone este repositório, e execute dentro da pasta:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install.ps1 -AddToUserPath
```

Abra outro terminal e confira:

```powershell
prumo --version
```

A partir do código-fonte, o mesmo script usa o pnpm 10.33 para instalar dependências e compilar. Veja o [guia de instalação](docs/guides/windows.md). Linux e macOS usam `node dist/apps/cli/index.js`. O CI está configurado para Windows e Ubuntu; o instalador é só do Windows e o macOS não foi testado.

## Usar

Na pasta do seu projeto, conecte o ambiente que você usa:

```powershell
prumo configure claude-code
```

Para instalar uma vez e usar em todos os projetos, gere o plugin e siga o [guia do plugin](docs/guides/plugin.md).

Escolha o comando que corresponde ao objetivo. Cada um funciona a partir do estado atual do projeto.

```text
/prumo-build Adicionar filtro por categoria na lista de produtos
/prumo-debug Ao salvar o perfil, a aplicação fecha
/prumo-refator Reduzir duplicação nos cálculos sem mudar a API
/prumo-finish Priorizar experiência mobile e desempenho
```

O build inclui implementação, integração e testes. A auditoria final é opcional e também funciona sem histórico. No Codex selecione a skill com `$`. No Claude Code instalado como plugin, o nome pode incluir `prumo:`. Veja [como invocar em cada ambiente](docs/guides/plugin.md#usar).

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

## Sandbox, juiz e loop

`prumo loop T1 --trust` implementa uma tarefa reservada, testa e manda para um juiz. Se reprovar, os motivos voltam para o implementador. O Prumo não chama modelos: implementador e juiz são comandos seus, em `prumo.loop.json`.

```json
{
  "image": "node:24-alpine",
  "implementer": { "command": "node", "args": ["tools/implementar.mjs"] },
  "judge": { "command": "node", "args": ["-e", "..."] }
}
```

- **Sandbox:** cada tarefa tem sua cópia do projeto (um worktree) e roda em um container Docker sem rede, com limite de tempo, memória, CPU e processos. Ela não enxerga o projeto nem as outras cópias.
- **Juiz:** processo novo, em outro container, que recebe só os requisitos, o diff e o resultado dos testes, somente leitura. Responde `APROVADO` ou `REPROVADO` com motivos.
- **Parada:** ao atingir `maxAttempts` do plano, quando a tentativa não muda o diff reprovado ou no fim do orçamento.
- **Aprovação:** os arquivos vão para o projeto, sem commit. Depois siga com `check`, `report` e a revisão.

Sem Docker o comando para e avisa. `--no-sandbox` roda os comandos direto no computador, o que **não é um sandbox**.

Testado no Linux com Docker 29 e `node:24-alpine`. No Windows, os testes com Docker são pulados e o Docker Desktop não foi testado. Nenhum modelo real foi usado como implementador ou juiz: os testes usam scripts. Veja o formato completo e os limites na [referência](docs/API.md#loop).

## Processo de design

Em tela nova ou redesign, as skills `frontend-design`, `design-system` e `visual-review` pedem ao agente o problema por escrito, 3 rascunhos para você escolher, tokens, 4 estados em 1440 e 390 px, medição e crítica de um subagente que não implementou, em até 3 ciclos. Sem captura ou sem subagente, o agente deve declarar a limitação. São instruções: o Prumo não confere se foram seguidas.

Em welcome, perguntas, registro e login, a `frontend-design` também pede o uso de cada pergunta, a conta só depois de mostrar valor e o tratamento de e-mail já usado, senha errada, senha esquecida, falta de internet e app fechado no meio. O [app de exemplo](https://github.com/hikarilucky79/Prumo-Orchestrator/tree/main/benchmarks/design/entrada) testa essas regras.

Em página web, as três skills pedem também o tipo antes do desenho (landing page, painel, loja, blog ou formulário, cada um com suas regras), grid e fonte fluidos, 360, 768, 1440 e 1920 px sem rolagem horizontal, linhas de 45 a 75 caracteres, uso completo pelo teclado, SEO básico em página pública e Lighthouse com LCP até 2,5 s e CLS até 0,1. O Lighthouse é teste de laboratório: INP até 200 ms só se confirma com dados de usuários reais. A [landing page e o painel de exemplo](https://github.com/hikarilucky79/Prumo-Orchestrator/tree/main/benchmarks/design/web) trazem as capturas e o relatório.

Teste de 2 de janeiro de 2027: 3 telas de exemplo, cada uma feita com as skills anteriores e com as atuais, nos 4 estados e nas 2 larguras (48 capturas).

| Medida                                       | Anteriores | Atuais |
| -------------------------------------------- | ---------: | -----: |
| Textos abaixo de 4,5:1 (3:1 em texto grande) |          0 |      0 |
| Alvos menores que 24×24 px                   |          0 |      0 |
| Controles sem foco visível                   |          0 |      0 |
| Capturas com rolagem lateral                 |          0 |      0 |

Essas medidas não mostram diferença entre as duas versões das skills.

No voto cego, o autor do pedido preferiu a tela feita com as skills atuais nas 3 telas. É a preferência de uma pessoa, não prova de que o resultado será melhor em outros projetos. O sorteio também colocou a versão atual como B nas três, então o voto não exclui uma preferência pela posição.

Janelas abertas por clique, leitor de tela, aparelho físico, Firefox e Safari não foram testados. Capturas, medidor e limites estão em [benchmarks/design](https://github.com/hikarilucky79/Prumo-Orchestrator/tree/main/benchmarks/design).

## Tokens do loop

O Prumo só conta o que o implementador e o juiz informam. `prumo metrics --model "nome do modelo"` reescreve o trecho entre os marcadores abaixo com a data, o modelo informado, o tamanho da amostra e as métricas do plano atual. O que não foi informado aparece como "não informado".

<!-- prumo:metrics:start -->

Ainda não gerado.

<!-- prumo:metrics:end -->

## Seleção automática

O plano escolhe entre FAST, STANDARD, ADVANCED, DEEP e MAXIMUM conforme escopo e risco. Cada tarefa recebe uma seleção entre 200 estratégias, 25 skills internas e 16 especialidades. O agente segue as preferências expressas no pedido. A execução local dispensa APIs adicionais. O painel mostra as decisões, provas e lacunas de qualidade.

## Documentação

- [Guia rápido](docs/GUIA-RAPIDO.md)
- Ambientes: [Codex](docs/guides/codex.md), [Claude Code](docs/guides/claude-code.md), [Antigravity](docs/guides/antigravity.md), [ChatGPT](docs/guides/chatgpt.md) e a [matriz de compatibilidade](docs/COMPATIBILITY.md)
- [Plugin para todos os projetos](docs/guides/plugin.md)
- [Exemplos de workflows](docs/guides/workflows.md), [criar uma skill](docs/guides/create-skill.md), [criar um agente](docs/guides/create-agent.md)
- [Solução de problemas](docs/TROUBLESHOOTING.md)
- [Referência técnica](docs/API.md), [arquitetura](docs/ARCHITECTURE.md), [desempenho](docs/PERFORMANCE.md)
- [Auditoria da versão 0.2.0](docs/FINAL-AUDIT.md) e [mudanças](CHANGELOG.md)

## Desenvolver

```powershell
pnpm install --frozen-lockfile --ignore-scripts
pnpm verify
```

`pnpm verify` roda tipos, lint, formatação, testes, build e testes do painel no navegador. `pnpm scenarios` executa os cenários em projetos descartáveis descritos na [validação](docs/VALIDATION.md), e `pnpm package` gera o pacote local em `release/`.

## Licença

[MIT](LICENSE)
