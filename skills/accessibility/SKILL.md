---
name: accessibility
description: Garante uso por teclado e leitor de tela, com semântica, nomes, foco e contraste. Use em controles interativos, formulários e auditorias WCAG; não use sem interface.
---

# Accessibility

## Quando utilizar

- Controle novo, formulário, modal, menu ou alerta dinâmico.
- Auditoria de interface.

## Quando não utilizar

- CLI ou serviço sem tela.

## Pré-requisitos

- Interface em execução.

## Procedimento

1. Troque `div` clicável por `button` ou `a`.
2. Dê nome a todo controle; botão só com ícone recebe `aria-label`.
3. Ligue cada erro ao campo com `aria-describedby` e anuncie com `role="alert"`.
4. Percorra com Tab, Shift+Tab, Enter, Espaço e Escape; confira ordem e foco visível.
5. Meça contraste: 4,5:1 em texto e 3:1 em texto grande e controles.
6. Respeite `prefers-reduced-motion`.

## Saídas

- Correções aplicadas e roteiro de teclado com resultado.

## Critérios de aceitação

- Fluxo principal completo sem mouse.
- Limites da verificação automática declarados.

## Tratamento de erros

- **Foco preso no modal**: feche com `Escape` e devolva o foco ao botão de origem.
- **Scanner sem erros**: ainda faça o roteiro de teclado.

## Exemplo

`<input id="cpf" aria-invalid="true" aria-describedby="cpf-erro">` com `<p id="cpf-erro" role="alert">CPF inválido</p>`.
