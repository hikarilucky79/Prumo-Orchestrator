# Criar uma skill

Uma skill é um texto curto que o agente lê só quando a tarefa pede. Ela contém procedimento, não código executável.

## Antes de criar

Veja se já existe: `prumo skills`. Uma skill nova só vale se mudar o que o agente faria sozinho.

## Formato

Uma pasta com dois arquivos:

```text
minha-skill/
  SKILL.md
  metadata.json
```

`SKILL.md`:

```markdown
---
name: api-pagination
description: Pagina listas de uma API com cursor estável. Use ao criar ou alterar rota que devolve lista; não use para rota de item único.
---

# Paginação de API

## Procedimento

1. Ordene por um campo único e estável.
2. Devolva `items` e `nextCursor`; limite o tamanho máximo da página.

## Critérios de aceitação

- Percorrer todas as páginas não repete nem perde itens.
```

`metadata.json`:

```json
{
  "name": "api-pagination",
  "category": "server",
  "description": "Pagina listas de uma API com cursor estável. Use ao criar ou alterar rota que devolve lista; não use para rota de item único.",
  "version": "1.0.0",
  "when": ["paginação", "cursor", "página de resultados"],
  "exclude": [],
  "dependencies": [],
  "conflicts": [],
  "priority": 60,
  "tools": ["context", "analyze"],
  "inputs": ["Rota e ordenação atual"],
  "outputs": ["Rota paginada e testes"],
  "validation": ["Nenhum item repetido ou perdido"],
  "examples": ["GET /pedidos?cursor=…&limit=50"]
}
```

`name` e `description` precisam ser iguais nos dois arquivos.

## Escolher os termos

`when` decide a seleção. A comparação usa palavras inteiras, ignora acentos e plural, e reconhece alguns sinônimos em português e inglês.

- Prefira expressões específicas: `paginação` em vez de `lista`.
- Liste em `exclude` o que parece igual e não é.
- Na `description`, diga quando usar **e** quando não usar.

## Importar em um projeto

Revise o conteúdo e execute na pasta do projeto:

```powershell
prumo import-skill C:\skills\minha-skill --trust
```

O texto é copiado para a memória do projeto. Scripts, licença incompatível, conflito de nome ou dependência ausente são recusados.

## Incluir no catálogo

Acrescente a entrada em `skills/catalog.json` e o texto em `skills/NOME/SKILL.md`. Em `tests/fixtures/skill-selection.json`, inclua pedidos que devem e que **não** devem selecionar a skill. Depois:

```powershell
pnpm test
```
