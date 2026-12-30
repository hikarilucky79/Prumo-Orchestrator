---
name: integration-testing
description: Testa módulos reais juntos, como CLI, HTTP, banco, arquivos ou MCP, em ambiente temporário. Não use para função pura nem jornada de navegador.
---

# Integration Testing

## Quando utilizar

- Mudança em comunicação, persistência ou protocolo.

## Quando não utilizar

- Cálculo isolado.
- Fluxo visual completo: use `e2e-testing`.

## Pré-requisitos

- Ponto de entrada executável e fixture isolada.

## Procedimento

1. Crie diretório ou banco temporário e limpe ao final.
2. Suba o serviço em porta livre (`0`) e use o cliente real.
3. Verifique status, código de saída, conteúdo e efeito gravado.
4. Cubra recurso ausente, entrada inválida e queda no meio.
5. Encerre processos mesmo quando o teste falhar.

## Saídas

- Testes com evidência de saída e de efeito persistido.

## Critérios de aceitação

- Não toca dados reais do usuário.
- Nenhum processo fica aberto.

## Tratamento de erros

- **Porta ocupada**: use porta 0.
- **Passa local e falha no build**: teste o artefato compilado.

## Exemplo

Executar a CLI compilada em pasta temporária, conferir código 0 e ler o arquivo gerado.
