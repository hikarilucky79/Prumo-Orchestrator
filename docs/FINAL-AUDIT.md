# Auditoria final — versão 0.2.0

Realizada em 2026-12-30, no Windows 11 com Node.js 26.13.1. Os relatórios anteriores serviram só de referência: cada item abaixo foi confirmado no código ou por execução.

## Resumo

O Prumo 0.1.0 tinha uma base correta e 29 testes que passavam, mas falhava em situações comuns que eles não cobriam. As mais graves: duas tarefas no mesmo arquivo nunca terminavam, uma queda no momento errado bloqueava o projeto, e um arquivo alterado depois da revisão não impedia a conclusão. Em projetos grandes, uma resposta chegava a 2,9 milhões de caracteres.

Esses problemas foram corrigidos e têm teste de regressão. A versão 0.2.0 instala, funciona e desinstala a partir de uma pasta limpa, e os oito cenários de ponta a ponta passam.

**O que ainda não foi provado:** nenhuma conversa com um modelo foi executada em Codex, Claude Code, Antigravity ou ChatGPT. Os testes usam o cliente MCP oficial e edições roteirizadas. Eles provam o Prumo, não a qualidade do código que um modelo vai escrever com ele.

## Problemas encontrados e corrigidos

### Estado e vários agentes

| Problema                                                                                                   | Correção                                                                           |
| ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Duas tarefas em sequência no mesmo arquivo anulavam uma à outra sem fim                                    | A prova passa à tarefa seguinte que declarou o arquivo                             |
| Tentativas esgotadas com evidência vencida deixavam o plano sem saída                                      | `resume --extra-attempts` autoriza mais tentativas                                 |
| Queda entre a gravação dos arquivos e a do banco bloqueava o projeto. Este repositório estava nesse estado | Banco primeiro, arquivos depois; o comando seguinte repara                         |
| Parte dos arquivos podia ser gravada antes de um erro                                                      | Tudo é conferido antes da primeira gravação                                        |
| Erro de bloqueio depois da confirmação perdia a reserva                                                    | Espera de até 15 segundos e resposta só após confirmar                             |
| Alteração não declarada depois da revisão era aceita                                                       | A revisão vale para todos os arquivos, e o aviso `undeclared` mostra quais mudaram |
| Um comando paralelo descartava o resultado das verificações                                                | Só mudança de arquivo as invalida                                                  |
| `plan` nunca delegava, mesmo com autorização                                                               | Delega quando o host informa suporte, autorização e há tarefas independentes       |

### Análise, skills e contexto

| Problema                                                               | Correção                                                              |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Skills escolhidas por pedaços de palavras ("build" acionava interface) | Palavras inteiras, sinônimos em português e inglês e exclusões        |
| Sugestão de refatorar por duplicatas sem relação com o pedido          | Só duplicatas ligadas ao pedido; funções muito pequenas são ignoradas |
| Acentos impediam encontrar código                                      | Texto normalizado                                                     |
| Pedido longo não sugeria componentes citados                           | Símbolo citado por inteiro conta sozinho                              |
| Tarefa sem skills no contrato ficava sem nenhuma, sem aviso            | Omitir o campo aciona a seleção                                       |
| Respostas repetiam o que o agente tinha acabado de enviar              | Respostas resumidas no MCP; `view: "full"` traz o formato completo    |

### Segurança

| Problema                                                           | Correção                                |
| ------------------------------------------------------------------ | --------------------------------------- |
| O painel aceitava `Host` e `Origin` externos (DNS rebinding)       | Só `127.0.0.1` e `localhost`, com CSP   |
| Tokens JWT, Slack, Stripe e npm eram gravados                      | Recusados                               |
| "token: expirado" era recusado como segredo                        | Texto comum é aceito                    |
| Um hardlink no repositório derrubava a análise                     | Arquivo ignorado e listado em `skipped` |
| O modo de demonstração lia o projeto real                          | Usa só o exemplo                        |
| Cópias de segurança com possíveis credenciais podiam ir para o Git | Pasta ignorada automaticamente          |
| O painel carregava fontes da internet                              | Fontes do sistema                       |

### Instalação e uso

| Problema                                                                                   | Correção                                                   |
| ------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Projeto com acento no caminho recebia configuração quebrada (`josé` virava `jos├⌐`)        | UTF-8 em toda a cadeia                                     |
| `configure` mantinha caminhos antigos após mover a instalação                              | Caminhos atualizados                                       |
| O instalador gravava o `PATH` com variáveis já expandidas, e o desinstalador não o limpava | Valor original preservado, entrada removida                |
| O atalho `prumo.ps1` era bloqueado pela política padrão do Windows                         | Só `prumo.cmd`                                             |
| `doctor.ps1` falhava logo após a instalação                                                | Catálogos não exigem `init`                                |
| `prumo check` misturava a saída dos testes com o JSON                                      | A saída dos testes vai para stderr                         |
| Painel com contraste baixo, texto de 10 px, idiomas misturados e janelas sem Esc           | Contraste AA, texto a partir de 12 px, português e teclado |

### Durante a própria auditoria

A nova busca de trechos parecidos tinha custo quadrático: no projeto de 2.000 arquivos, uma reserva levava minutos. O benchmark mostrou, e um teste com 3.000 funções parecidas agora protege o limite. O exemplo do guia de skills também era inválido; hoje um teste executa os exemplos dos guias.

## Medições

Medianas na mesma máquina. Tabela completa, limites e o que piorou em [PERFORMANCE.md](PERFORMANCE.md).

| Medida                                          |  0.1.0 |   0.2.0 |
| ----------------------------------------------- | -----: | ------: |
| Texto lido em uma mudança completa (caracteres) | 45.962 |   6.944 |
| `status` com 500 arquivos (ms)                  |  1.471 |     129 |
| Primeira indexação de 2.000 arquivos (ms)       |  7.366 |   2.253 |
| Reservas simultâneas atendidas, 2.000 arquivos  | 2 de 8 |  8 de 8 |
| Início do servidor MCP (ms)                     |    495 |     285 |
| Primeira indexação de 50 arquivos (ms)          |    248 | **282** |
| Memória, projeto de 50 arquivos (MB)            |     43 |  **62** |

Os dois últimos pioraram. O consumo real de tokens de um modelo não foi medido.

Seleção de skills, em pedidos escritos para o teste:

| Conjunto                         | 0.1.0: acertos, indevidas | 0.2.0: acertos, indevidas |
| -------------------------------- | ------------------------- | ------------------------- |
| Usado no ajuste                  | 30 de 32, 8 de 78         | 32 de 32, 0 de 78         |
| Reservado, nunca usado no ajuste | 11 de 17, 0 de 45         | 14 de 17, 0 de 45         |

## Verificações

| Verificação                                        | Resultado                                                             |
| -------------------------------------------------- | --------------------------------------------------------------------- |
| TypeScript, ESLint e Prettier                      | Sem erros                                                             |
| Testes unitários e de integração                   | 174 de 174 (eram 29)                                                  |
| Testes do painel no navegador                      | 5 de 5; 13 páginas em 1440 e 390 px                                   |
| Cenários de ponta a ponta                          | 8 de 8, em [scenarios.json](evidence/scenarios.json)                  |
| Instalação do pacote em pasta vazia, uso e remoção | 10 de 10 etapas, em [clean-install.json](evidence/clean-install.json) |
| Instalação limpa pelo código-fonte                 | Aprovada                                                              |
| `pnpm audit`                                       | Nenhuma vulnerabilidade conhecida                                     |
| `claude plugin validate --strict`                  | Aprovado, com avisos opcionais de publicação                          |

### Cenários

O roteiro usa o servidor MCP real, a CLI real e projetos descartáveis. As edições de código são roteirizadas.

| Cenário                                      | Obtido                                                                                        | Agentes extras |
| -------------------------------------------- | --------------------------------------------------------------------------------------------- | -------------: |
| A. Landing page responsiva                   | Sem rolagem lateral em 390, 768 e 1440 px                                                     |              0 |
| B. Funcionalidade em projeto com componentes | `Button`, `Card` e `formatCurrency` sugeridos e usados; nenhuma duplicata                     |              0 |
| C. Correção de defeito                       | O teste falhou antes, a entrega foi recusada e passou depois da correção                      |              0 |
| D. Interrupção                               | Servidor encerrado à força; a primeira tarefa não foi refeita e a reserva antiga foi recusada |              0 |
| E. Troca de ambiente                         | Começa com a configuração do Codex e termina com a do Claude Code, com a decisão preservada   |              0 |
| F. Tarefas em paralelo                       | Três juntas, a que dividia arquivo esperou; nenhuma entrega perdida                           |    3 processos |
| G. Pedido pequeno                            | Um agente e uma skill, mesmo com subagentes autorizados                                       |              0 |
| H. Validação falhando                        | Cinco tentativas de concluir sem prova foram recusadas                                        |              0 |

## Integrações

| Ambiente                | Executado de verdade                                                     | Não executado                                                       |
| ----------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| Codex CLI 0.178.0       | Plugin instalado; o servidor conectou e criou a memória na pasta aberta  | Sessão com modelo                                                   |
| Claude Code 2.1.358     | Plugin instalado; o servidor conectou com 24 ferramentas                 | Conversa completa com modelo                                        |
| Antigravity (agy 1.6.6) | Plugin instalado; comandos listados e pasta aberta informada ao servidor | Chamada de ferramenta, conversa com modelo e a janela do aplicativo |
| ChatGPT                 | Geração dos arquivos                                                     | Qualquer uso no aplicativo                                          |
| Cliente MCP oficial     | Todos os fluxos                                                          | —                                                                   |

## Limitações

- A seleção de skills errou 3 de 17 pedidos do conjunto reservado: leitores de tela em formulário, vazamento de senhas em logs e divisão de um épico. O agente ainda pode pedir a skill pelo nome.
- Só Windows 11 com Node.js 26 foi testado. Node.js 24, Windows 10, Linux e macOS não foram.
- O contexto é estimado em três caracteres por token. O valor real depende do modelo.
- A análise lê JavaScript e TypeScript. Em outras linguagens, o arquivo conta para as provas, mas não para sugestões de reutilização.
- O detector de segredos reconhece formatos comuns, não todos.
- As verificações rodam com as permissões do usuário, sem isolamento. Por isso exigem `--trust`.
- O pacote não é assinado. Confira o `.sha256`.

## Como iniciar

Extraia `release/prumo-orchestrator-0.2.0.zip` em uma pasta definitiva e, dentro dela:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install.ps1 -AddToUserPath
```

Em um novo terminal, na pasta do seu projeto:

```powershell
prumo configure claude-code
```

Peça ao agente `/prumo-build` seguido do objetivo e, no fim, `/prumo-finish`. Para acompanhar:

```powershell
prumo dashboard
```

O [guia rápido](GUIA-RAPIDO.md) mostra o caminho completo.
