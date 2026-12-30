---
name: project-discovery
description: Mapeia stack, comandos, pontos de entrada e convenções de um repositório sem editar nada. Use ao entrar em projeto desconhecido; não use quando os arquivos da tarefa já são conhecidos.
---

# Project Discovery

## Quando utilizar

- Primeiro contato com o repositório ou após mudança estrutural.

## Quando não utilizar

- Edição em arquivo já lido.

## Pré-requisitos

- Acesso de leitura à raiz.

## Procedimento

1. Leia manifestos e instruções locais: `package.json`, lockfile, `tsconfig`, `README`, `AGENTS.md`.
2. Chame `prumo_analyze` para obter dependências, padrões e símbolos.
3. Localize pontos de entrada e onde ficam os testes.
4. Anote os comandos reais de build, lint, tipos e teste.
5. Registre convenções duradouras com `prumo_remember`.

## Saídas

- Mapa curto: stack, pastas, comandos, convenções e riscos, com caminhos.

## Critérios de aceitação

- Nenhum arquivo foi alterado.
- Todo caminho e comando citado existe.

## Tratamento de erros

- **Comando ausente**: informe a ausência; não invente um equivalente.
- **Arquivos em `skipped`**: cite a omissão no mapa.

## Exemplo

"Next 15 em `app/`, testes Vitest (`npm test`), acesso a dados só em `lib/db.ts`, sem script de lint."
