# Arquitetura

O Prumo não chama modelos. O agente do host interpreta o pedido e edita o código. O Prumo valida o plano, controla quem trabalha em quê e decide se a conclusão é aceita. Toda regra é determinística e testável.

```text
CLI ─────────────┐
servidor MCP ────┼─ dispatch() ─ engine ─┬─ planner   contrato, ordem, skills, papéis
painel (leitura) ┘                       ├─ analysis  índice, reutilização, contexto
                                         ├─ quality   evidências, hashes, verificações
                                         └─ store     SQLite e projeções
CLI (loop) ─ loop ─┬─ sandbox  cópia por tarefa e containers
                   ├─ judge    processo novo, somente leitura
                   └─ engine   tentativas, estagnação e falha
```

| Pasta                                      | Responsabilidade                                                  |
| ------------------------------------------ | ----------------------------------------------------------------- |
| `packages/core`                            | Regras. Não conhece CLI, MCP nem hosts                            |
| `packages/mcp-server`                      | Ferramentas e prompts sobre stdio                                 |
| `apps/cli`                                 | Linha de comando e ações que exigem `--trust`                     |
| `apps/dashboard`                           | Servidor local (`server.ts`) e interface React (`src`)            |
| `adapters`                                 | Configuração de cada host, matriz de compatibilidade e instalador |
| `agents`, `skills`, `workflows`, `prompts` | Conteúdo versionado, validado na carga                            |
| `scripts`                                  | Instalação no Windows, pacote, demonstração e cenários            |
| `benchmarks`                               | Medições reproduzíveis                                            |

Não há dependência circular entre os módulos.

## Fluxo

```text
READY → EXECUTING → VALIDATING → REVIEWING → COMPLETED
```

`BLOCKED` indica informação ausente, falha ou prova que deixou de valer. `FAILED` indica tentativas esgotadas. `PAUSED` e `OPTIMIZING` são pedidos explícitos.

1. **Plano.** Cada requisito pertence a uma única tarefa. Ciclos, dependências inexistentes, skills em conflito e caminhos inseguros são recusados. Se a validação falhar, o plano anterior continua.
2. **Reserva.** `build` entrega uma tarefa e um `lease` com prazo. Só o responsável pelo plano reserva. Duas tarefas abertas nunca dividem arquivo; sem arquivos declarados, a tarefa roda sozinha.
3. **Entrega.** `report` exige o `lease` atual. O Prumo calcula o hash dos arquivos entregues. Requisitos do tipo `check` precisam de uma execução aprovada com os arquivos atuais.
4. **Mudanças posteriores.** Se um arquivo comprovado muda, a tarefa e as que dependem dela reabrem. A exceção é a alteração feita por uma tarefa seguinte que declarou o mesmo arquivo: a prova registra quem a atualizou.
5. **Fora do escopo.** Arquivos alterados durante a reserva e não declarados aparecem em `undeclared`. Mudança em qualquer arquivo depois da revisão exige nova revisão.
6. **Conclusão.** `finish` aceita apenas evidências, verificações e revisão atuais.

## Loop de correção

Fica só na CLI, porque executa código. Cada rodada grava veredito, motivos, duração e a impressão do diff no SQLite; o diff e a saída dos programas não são gravados. A aprovação é gravada antes da aplicação, então uma queda no meio é terminada na execução seguinte, que também remove containers que sobraram.

A cópia é um worktree sem checkout, preenchido com os arquivos atuais. O arquivo `.git` dele é coberto no container, e o Prumo nunca executa Git dentro da cópia: o diff é feito entre duas pastas temporárias, sem a configuração global do Git.

## Vários agentes

O modo padrão é um agente. `native-subagents` só aparece quando o host informa suporte e autorização, `maxAgents` é maior que 1 e há tarefas que podem rodar juntas. Cadeias de dependência, por mais longas que sejam, continuam em sequência.

- **Corrida:** cada operação é uma transação `BEGIN IMMEDIATE` com espera de até 15 segundos.
- **Reentrada:** subagentes não recebem o identificador do responsável e não conseguem reservar.
- **Queda:** o prazo expira, ou `resume` libera a reserva. O `lease` antigo deixa de valer.
- **Repetição:** cada tarefa tem um limite de tentativas. Passar dele exige `extraAttempts`, que é uma autorização explícita.

Identificadores de agente são declarados pelo host. Eles organizam o trabalho, mas não autenticam ninguém.

## Contexto

O índice guarda símbolos, linhas, importações e hashes, nunca o texto dos arquivos. Uma nova leitura abre só arquivos cujo tamanho ou data mudou; `finish` e `check` recalculam os hashes de tudo.

`context` ordena os arquivos pela relação com a tarefa, omite os que não têm relação e pagina pelo orçamento do perfil. As respostas do MCP não repetem o que o agente acabou de enviar.

A reutilização compara palavras do pedido com nomes, caminhos e papel dos símbolos, com sinônimos em português e inglês. Ela sugere trechos; não altera código. Duplicatas exigem a mesma estrutura e um tamanho mínimo, porque trechos triviais geram ruído.

## Leitor de Go

`go.ts` separa o código em tokens, descartando comentários e tratando strings como um único item, e percorre só o nível mais alto. Nomes dentro de comentários, strings ou corpos de função não viram símbolo.

| Critério                                | Leitor próprio          | tree-sitter (`web-tree-sitter` 0.27.3 e `tree-sitter-go` 0.25.0)                    |
| --------------------------------------- | ----------------------- | ----------------------------------------------------------------------------------- |
| Tamanho instalado                       | cerca de 6 KB de código | cerca de 8,4 MB                                                                     |
| Instalação com `--ignore-scripts`       | nada a instalar         | o WASM dispensa scripts; `tree-sitter-go` declara um para o binding nativo          |
| Windows                                 | só JavaScript           | WASM ou binários prontos (não testados aqui)                                        |
| Uso dentro do `dispatch` síncrono       | direto                  | a inicialização é assíncrona e exigiria mudar o `dispatch` ou carregá-lo antes dele |
| 1.308 arquivos, 8,3 MB (Node 24, Linux) | 0,56 s                  | 2,2 s, mais 16 ms de inicialização                                                  |

Decisão: leitor próprio. Sobre gin 1.10.0, cobra 1.8.1 e golang.org/x/tools 0.28.0, os dois acharam os mesmos nomes, tipos e linhas. A única diferença são as 168 declarações `func _`, que o leitor ignora de propósito. Reavaliar se o Prumo precisar de referências com tipo ou de várias outras linguagens.

Como no parser oficial, `type M [N * 2]T` é um array: só há parâmetros de tipo quando algo mostra que o conteúdo dos colchetes é um tipo, como uma vírgula, `~` ou um literal de tipo.

Entradas de `.go` começam pela versão do leitor, conferida no SQLite sem interpretar o JSON e só quando há uma leitura de arquivos. Um índice antigo é relido sem que o arquivo apareça como alterado. Quando o conjunto de arquivos monitorados cresce, a primeira leitura depois da atualização não atribui a uma tarefa em andamento os arquivos recém-incluídos que são anteriores a ela.

## Persistência

`.prumo/state.sqlite` é a fonte de verdade (esquema 2). O estado é confirmado primeiro e os arquivos legíveis são gerados depois, cada um com troca atômica. Se o processo cair entre os dois passos, o comando seguinte completa a geração. Edições manuais nesses arquivos são detectadas e nunca sobrescritas.

O esquema 1 é migrado no primeiro uso, com cópia em `state.v1.sqlite`. Uma versão desconhecida é recusada.

## Segurança

O repositório analisado é tratado como não confiável.

| Risco                         | Proteção                                                                               |
| ----------------------------- | -------------------------------------------------------------------------------------- |
| Caminho fora do projeto       | Só caminhos relativos; links, junções, hardlinks e nomes reservados são recusados      |
| Execução de código do projeto | Nada é executado na análise. `check` exige `--trust` e não existe no MCP               |
| Injeção de comando            | Processos recebem lista de argumentos, sem shell                                       |
| Segredo na memória            | Senhas, chaves e tokens conhecidos são recusados; arquivos de credencial não são lidos |
| Página externa lendo o painel | Escuta em `127.0.0.1`, valida `Host` e `Origin`, usa CSP e não tem rota de escrita     |
| Mistura de projetos           | Um banco por pasta; não há estado global                                               |
| Pacotes maliciosos            | Versões travadas e scripts de instalação desativados                                   |

Limites conhecidos: o detector de segredos reconhece formatos comuns, não todos. Outro programa do mesmo usuário pode ler ou alterar `.prumo`. As verificações de `check` rodam com as permissões do usuário, sem isolamento; só as do `loop` com Docker rodam em container. O isolamento é o do Docker, que não protege contra falhas do kernel ou do próprio serviço.

## Quatro fluxos

`flows.ts` define nomes e descrições compartilhados. `prompts/common.md` reúne o ciclo de trabalho do host. O servidor MCP usa os mesmos validadores Zod e transações da CLI. A ferramenta inicial funciona mesmo sem memória. As ações seguintes preservam o fluxo de origem, inclusive quando finish retoma um debug.

`reasoning.ts` cria na primeira seleção um índice invertido dos termos de `strategies/catalog.txt`. Cada grupo define categoria, pré-requisito, condição para evitar e validação. Cada linha define identificador estável, nome, gatilhos, procedimento e resultado. As relações são bidirecionais. A ordenação favorece termos do escopo, finalidade do fluxo, falhas e risco. Prioridade e custo relativo de 1 a 3 ajustam a classificação. Os orçamentos limitam quantas técnicas chegam à reserva. São instruções operacionais, sem chamadas de modelo por técnica. O host verifica as pré-condições semânticas.

A delegação requer especialização útil, arquivos independentes e limite de contexto. O plano registra elegibilidade. Apenas a confirmação do host identifica um executor. A camada de protocolo não autentica as identidades declaradas. Uma falha repetida na mesma versão exige replanejamento. Tentativas continuam limitadas após a mudança de hipótese.

A tabela opcional `skill_body` separa os procedimentos importados dos metadados. Conteúdos antigos embutidos no checkpoint são separados na próxima transação. As 25 skills nativas continuam em arquivos. A memória legível inclui as 14 dimensões de qualidade e o resumo de transferência, com origem e provas no mesmo SQLite. Para compartilhar estado use a mesma versão do servidor nos ambientes.
