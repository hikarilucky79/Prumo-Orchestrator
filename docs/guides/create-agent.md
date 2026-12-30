# Criar um agente

No Prumo, um agente é um **papel**: um nome, uma especialidade e as skills que combinam com ela. O catálogo não abre processos nem chama modelos. Quem cria subagentes de verdade é o Codex, o Claude Code ou outro host, e só com a sua autorização.

## Quando criar

Crie um papel quando um tipo de trabalho precisa de skills e critérios diferentes dos existentes. Não crie para dividir uma tarefa em mais mãos: isso é papel do plano.

## Papel no catálogo

Acrescente em `agents/catalog.json`:

```json
{
  "id": "localization-engineer",
  "name": "Localization Engineer",
  "specialty": "documentation",
  "responsibilities": ["Extrair textos e manter as traduções coerentes."],
  "activationConditions": ["Suporte a novo idioma."],
  "allowedTools": ["context", "skills", "analyze", "report"],
  "fileScope": ["locales/**"],
  "requiredContext": ["Idiomas suportados"],
  "expectedResult": "Textos traduzidos sem chaves ausentes.",
  "completionCriteria": ["Todos os idiomas têm as mesmas chaves."],
  "executionLimits": "Não alterar regras de negócio.",
  "skills": ["documentation", "frontend-design"]
}
```

`specialty` e `skills` precisam existir no catálogo de skills. O papel é escolhido pela skill da tarefa. Para associá-lo a tipos de arquivo, edite `agentAreas` em `packages/core/catalogs.ts`. Rode `pnpm test`: os catálogos são validados.

## Subagente real no Claude Code

Crie `.claude/agents/NOME.md` no projeto. Use os três modelos de `adapters/claude-code/agents/` como base e mantenha estas regras:

- Só as ferramentas necessárias. Um revisor não precisa editar.
- `description` diz quando chamar e o que ele não faz.
- Ele devolve o resultado ao principal. Não chama `prumo_build` nem cria outros agentes.

## Quando o plano usa agentes

As quatro condições precisam ser verdadeiras:

1. O host informou `subagents` e `authorized` no plano.
2. O contrato tem `maxAgents` maior que 1.
3. Existem tarefas que podem rodar juntas, no mínimo do perfil (2, ou 4 em `ECONOMY`).
4. Essas tarefas declaram arquivos e não dividem nenhum.

Fora disso, o agente principal faz tudo em sequência. Um pedido pequeno nunca gera subagentes.
