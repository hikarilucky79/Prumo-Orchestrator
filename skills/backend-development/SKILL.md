---
name: backend-development
description: Implementa rotas, serviços, ferramentas MCP e regras de servidor com validação e erros previsíveis. Não use em mudança só visual.
---

# Backend Development

## Quando utilizar

- Rota, serviço, comando ou regra de domínio.

## Quando não utilizar

- Alteração só de interface.

## Pré-requisitos

- Contrato de entrada e saída e regras de acesso.

## Procedimento

1. Valide a entrada na fronteira com o esquema que o projeto já usa.
2. Deixe o handler fino e a regra na camada de domínio existente.
3. Autorize no servidor, por recurso.
4. Devolva o status correto e uma mensagem sem detalhes internos.
5. Use transação quando houver mais de uma escrita.
6. Evolua contratos com campos opcionais.
7. Teste sucesso, entrada inválida, sem permissão e repetição.

## Saídas

- Rota ou serviço implementado e testes dos casos principais.

## Critérios de aceitação

- Entrada inválida nunca chega ao domínio.
- Contrato anterior preservado.

## Tratamento de erros

- **Falha parcial**: reverta a transação antes de responder.
- **Chamada repetida**: torne a operação idempotente por chave.

## Exemplo

`POST /orders` com total negativo → 400 `total: deve ser positivo`, sem gravação.
