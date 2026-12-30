---
name: security-review
description: Revisa entrada externa, autenticação, permissões, caminhos e segredos, com teste negativo. Não use para mudança sem superfície de risco.
---

# Security Review

## Quando utilizar

- Login, permissão, upload, caminho de arquivo, servidor ou script.
- Auditoria antes de entrega.

## Quando não utilizar

- Ajuste interno sem entrada externa.

## Pré-requisitos

- Código das fronteiras e regras de acesso.

## Procedimento

1. Liste as entradas não confiáveis: rede, arquivos, argumentos, conteúdo de repositório.
2. Confira validação, limite de tamanho e autorização no servidor.
3. Procure injeção (SQL, shell, HTML), `../` e links simbólicos.
4. Verifique se segredos não chegam a código, logs ou respostas.
5. Escreva um teste que tenta o abuso e confirma a recusa, só em ambiente local.
6. Classifique cada achado por impacto e facilidade.

## Saídas

- Achados confirmados com local, impacto, correção e teste.

## Critérios de aceitação

- Cada achado tem reprodução ou trecho de código.
- Nenhuma credencial real foi exibida.

## Tratamento de erros

- **Risco crítico**: registre em `issues` na revisão para bloquear a conclusão.
- **Alvo externo**: não teste sem autorização.

## Exemplo

`GET /files?name=../../.env` → deve responder 400; teste incluído.
