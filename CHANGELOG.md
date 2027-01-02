# Mudanças

## Não lançado

### Adicionado

- `frontend-design` 2.2.0 cobre fluxos de entrada (welcome, perguntas, registro e login): uso de cada pergunta, uma por tela, conta depois do valor, mínimo de dados com aceite da política, cinco casos de falha e identidade própria.
- Pedidos de onboarding, welcome, "esqueci a senha" e registro ou login do app selecionam `frontend-design`. Antes, a maioria não selecionava. "Registro e login" sem citar app ou tela não seleciona, para não pegar pedidos só de backend.
- `frontend-design` 2.3.0, `design-system` 2.2.0 e `visual-review` 2.2.0 cobrem design web: regras por tipo de página, grid e fonte fluidos, quatro larguras, linha de leitura, teclado, SEO básico e metas de desempenho. As regras de mobile e de fluxo de entrada continuam.
- Pedidos de criar ou fazer painel, blog, site ou loja virtual selecionam `frontend-design`. "Criar API do blog" também seleciona, junto com `backend-development`.
- `benchmarks/design/web`: landing page e painel de exemplo com testes, capturas, Lighthouse e relatório. O medidor ganhou linha de leitura, SEO básico e controles que só funcionam com o mouse.
- `benchmarks/design/entrada`: app de exemplo com 27 telas e testes de e-mail já usado, senha errada, esqueci a senha, sem internet e app fechado no meio.

## 0.4.0 — 2027-01-02

### Adicionado

- Workflow `pacote`: gera e testa o pacote no Windows e, a pedido, cria um release em rascunho.
- `prumo loop TAREFA --trust`: cópia da tarefa em container Docker, juiz configurável em processo novo e loop de correção com parada por tentativas, falta de mudança ou orçamento.
- Tokens do loop por tarefa, rodada e papel em `status` e na página Desempenho do painel.
- `prumo metrics --model "nome"`: atualiza no `README.md` o bloco marcado com as métricas de tokens.
- Processo de design em `frontend-design`, `design-system` e `visual-review`: problema, 3 rascunhos para escolha, tokens, 4 estados, medição e crítica independente em até 3 ciclos.
- `benchmarks/design`: medidor de contraste, alvo mínimo e foco visível, e 3 telas de exemplo em pares A e B.
- As regras comuns dos comandos permitem carregar as skills que a skill selecionada pedir.

- Símbolos de Go: funções, métodos, structs e interfaces.
- Monitoramento de `.dart`, `.lua`, `.luau`, `.s`, `go.mod`, `go.sum`, `go.work` e, em módulos Go, das pastas `build`, `out`, `target`, `dist` e `coverage`.
- `recommendation: "SEARCH"` e o campo `unanalyzed` quando não há candidato e há linguagens sem leitura de símbolos. Antes a resposta era `CREATE`.
- `suggestion` em `doctor`: proposta de `prumo.checks.json` para Go, Node.js, Dart e Flutter, sem gravar nem executar.
- Campo opcional `command` nas verificações, para rodar um programa do `PATH`. Versões anteriores recusam arquivos com esse campo.
- CI também no Ubuntu.

### Corrigido

- Loop: um motivo cortado não faz mais o estado recusar a gravação, o que duplicava rodadas ou impedia a parada no limite.
- Loop: tokens do juiz com resposta recusada e do implementador antes de muita saída são contados; as instruções do juiz não pedem mais `"tokens":0`.
- `replan` descarta uma aprovação ainda não aplicada.
- O painel podia demorar para encerrar quando o navegador mantinha uma conexão sem uso.

### Ao atualizar

- Onde há arquivos recém-monitorados, verificações e revisão anteriores deixam de valer uma vez. Numa reserva aberta, só entram em `undeclared` os modificados depois do início da tarefa.
- Arquivos `.go` já indexados são lidos de novo sozinhos.

## 0.2.0 — 2026-12-30

Auditoria completa. Detalhes e medições em [docs/FINAL-AUDIT.md](docs/FINAL-AUDIT.md).

### Corrigido

- Duas tarefas em sequência sobre o mesmo arquivo anulavam uma à outra sem fim.
- Um plano com tentativas esgotadas e evidência vencida não tinha saída além de cancelar.
- Alterações fora do escopo depois da revisão não impediam a conclusão.
- Uma queda durante a gravação podia bloquear o projeto com "Projeção editada".
- Configuração de projetos com acento no caminho era gravada com caracteres trocados.
- `configure` mantinha caminhos antigos depois de mover a instalação.
- `install.ps1 -AddToUserPath` gravava o `PATH` com variáveis já expandidas. `uninstall.ps1` não o limpava.
- O atalho `prumo.ps1` era bloqueado pela política padrão do PowerShell. Agora só existe `prumo.cmd`.
- Skills escolhidas por pedaços de palavras e sugestões de reutilização sem relação com o pedido.
- Textos como "token: expirado" eram recusados como segredo; tokens JWT, Slack, Stripe e npm não eram.
- O painel aceitava pedidos com `Host` e `Origin` externos.
- O modo de demonstração lia o projeto real.
- `prumo check` misturava a saída dos testes com o JSON do resultado. A saída dos testes agora vai para stderr.
- `scripts\doctor.ps1` falhava logo após a instalação. Catálogos podem ser lidos antes de `prumo init`.
- Pedidos longos deixavam de sugerir componentes citados, como `Button` para "botão de compra".

### Adicionado

- Quatro comandos, no MCP, na ajuda e nas skills do plugin: `prumo-build`, `prumo-debug`, `prumo-refator` e `prumo-finish`. O servidor não registra mais os nomes de ferramentas anteriores; atualize o servidor e as skills juntos.
- `prumo plugin PASTA` gera um plugin único para Claude Code, Codex e Antigravity. O servidor `prumo mcp --global` descobre o projeto aberto e recusa a pasta pessoal e a raiz do disco.
- Perfis `ECONOMY`, `BALANCED` e `MAXIMUM`, com limites ajustáveis.
- `prumo configure` e `prumo unconfigure`, também fora do Windows.
- `next` em toda resposta de andamento, com o próximo passo.
- `resume --extra-attempts`, `plan --subagents --authorized`, `remember` e `optimize` sem JSON.
- Aviso de arquivos alterados fora do escopo.
- Tarefas sem o campo `skills` no contrato recebem a seleção automática. Uma lista vazia continua significando nenhuma.
- Benchmarks, cenários de ponta a ponta e pacote local com dependências incluídas.

### Alterado

- Respostas do MCP são resumidas por padrão. Use `view: "full"` para o formato anterior.
- O banco passa para o esquema 2. A migração é automática e guarda uma cópia.
- `build` só delega quando o plano informa suporte e autorização do host.
- Funções muito pequenas não são mais apontadas como duplicadas.
- As 25 skills foram reescritas e ficaram mais curtas.
- Painel com textos em português, contraste AA, uso por teclado e dados de exemplo gerados pelo próprio núcleo.

### Removido

- Exemplo de hook do Antigravity, que apontava para um caminho inexistente no projeto do usuário.
- Fontes carregadas da internet pelo painel.

## 0.1.0

Versão inicial: núcleo, CLI, servidor MCP, catálogos, adaptadores e painel.
