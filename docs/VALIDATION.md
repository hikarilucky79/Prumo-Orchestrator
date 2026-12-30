# Validação dos quatro fluxos

Os [resultados por cenário](evidence/unified.json) vêm do cliente oficial MCP com transporte stdio e de processos Node em pastas descartáveis no Windows. Os roteiros escrevem os arquivos que um agente escreveria. O Chromium, as verificações, as recusas, o SQLite e os processos são reais. O campo de tokens fica nulo quando não há medição do modelo.

| Pedido | Cenário    | Evidência                                                                               |
| ------ | ---------- | --------------------------------------------------------------------------------------- |
| 1      | A          | Landing page no Chromium a 390, 768 e 1440 px, CTA e teclado                            |
| 2      | B          | Loja React existente ampliada com renderização de teste                                 |
| 3      | N          | Recomendação REUSE e execução de um consumidor do total existente                       |
| 4      | C          | Desconto incorreto reproduzido, prova desatualizada recusada e regressão verde          |
| 5      | I          | Mesmas quatro entradas em dois exports antes e depois, com redução de complexidade      |
| 6      | J          | Auditoria sem histórico, botão ausente, conclusão recusada, correção e nova verificação |
| 7      | D          | Interrupção e retomada por outro processo                                               |
| 8      | G          | Ajuste de grafia somente pelo principal                                                 |
| 9      | F          | Três processos locais com sobreposição medida, sem agentes de IA                        |
| 10     | E          | Dois clientes de teste usam os adaptadores Codex e Claude e recuperam uma decisão       |
| 11     | K          | Conflito de skills recusado sem gravar plano parcial                                    |
| 12     | H          | Bloqueio de entrega inválida e de conclusão após mudança                                |
| 13     | L          | Mesmo erro e mesma versão bloqueiam repetição até nova hipótese                         |
| 14     | M          | Quatro nomes exatos nas ferramentas, prompts, ajuda e skills do plugin                  |
| 15     | comparison | Comparação dos oito casos comuns com execução anterior à mudança                        |

## Como repetir

Execute `pnpm verify` e `node examples/demo.mjs`. Para os cenários, use `pnpm scenarios --out resultado.json`. Para comparar, passe também `--baseline anterior.json` com a saída do roteiro anterior. A opção de comparação usa apenas IDs presentes nas duas execuções.

Os oito cenários comuns passaram nas duas versões. A soma das durações foi de 27.492 para 27.483 ms. A rodada final foi feita sem a suíte de testes em paralelo. Os cenários se sobrepõem e uma amostra isolada não demonstra aceleração. O volume de respostas passou de 77.287 para 113.650 caracteres. Os fluxos completos agora incluem instruções de início em A e C, procedimentos por tarefa, métricas de qualidade e estado adicional. As chamadas não são idênticas. No fluxo compacto `node benchmarks/flow.mjs`, o total passou de 6.944 para 6.136 caracteres. Esse roteiro analisa o código da respectiva versão e pagina o contexto pelo orçamento ativo. Caracteres não são tokens.

## Integrações e limites

- Claude Code e Antigravity aceitaram o plugin gerado na validação estrita, com quatro skills e um servidor. O ícone é genérico. O Codex reconheceu o servidor em um CODEX_HOME temporário. Nenhuma instalação global foi alterada.
- Não houve sessão com modelo nos quatro clientes nem publicação. A ligação do ChatGPT é experimental. Nenhum roteiro mede a qualidade de uma resposta gerada livremente por IA.
- Identidade e autorização de agente dependem do host. Os prazos revogam reservas. Interromper um processo externo exige suporte do host.
- O catálogo usa correspondência de termos e regras, sujeita a falsos positivos. A análise de símbolos e complexidade concentra-se em JS e TypeScript. A revisão humana ou do host confirma equivalência, experiência visual e resultados declarados.
- A verificação confiável permanece local, após inspeção do arquivo de checks. Um critério de arquivo comprova presença e integridade. Testes e revisão precisam comprovar a semântica.
