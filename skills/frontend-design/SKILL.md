---
name: frontend-design
description: Implementa páginas web (landing page, painel, loja, blog, formulário), componentes e fluxos de entrada (welcome, perguntas, registro, login) com tokens do projeto e todos os estados. Tela nova começa por problema e três rascunhos. Não use em API, CLI ou banco.
---

# Frontend Design

## Quando utilizar

- Criar ou alterar tela, componente, formulário ou fluxo de entrada.

## Quando não utilizar

- Trabalho sem interface.

## Pré-requisitos

- Contrato dos dados e componentes existentes.

## Procedimento

Tela nova ou redesign segue todos os passos. Ajuste pequeno segue só 1, 5, 6 e 7.

1. Procure componentes prontos com `prumo_analyze`.
2. **Problema**: antes do código, identifique o tipo da página web e escreva usuário, ação principal, aparelho e referências enviadas, ou "nenhuma enviada".
3. **Rascunhos**: faça 3 layouts com estruturas diferentes, não só cores. Mostre as capturas e espere a pessoa escolher.
4. **Direção**: carregue `design-system`, mesmo não selecionada, e defina os tokens.
5. Implemente com carregando, vazio, erro com nova tentativa e preenchido, em 1440 e 390 px; na web, em 360, 768, 1440 e 1920 px. Declare o estado que a tela não tem.
6. Use elementos nativos e foco visível. Sem dados fictícios em produção.
7. Abra a tela e exercite o fluxo principal.
8. **Crítica e medição**: carregue `visual-review`, mesmo não selecionada.

Página web acrescenta as regras do tipo. Se misturar, vale o da ação principal:

- **Landing page**: uma ação principal, visível sem rolar e repetida no fim; provas reais, nunca inventadas.
- **Painel**: primeiro o dado que pede decisão; período e hora dos dados à vista; tabela com rolagem própria.
- **Loja**: preço, frete e estoque antes da compra; carrinho mantido ao recarregar.
- **Blog**: texto em uma coluna, com data, autor e títulos em ordem.
- **Formulário**: rótulo sempre visível, erro junto do campo e dados mantidos após falha.

E em todos os tipos:

- **Interação**: o que o hover mostra também aparece com foco e toque. Tudo funciona com Tab, Enter, Espaço, setas e Escape.
- **Página pública**: título e descrição próprios, um `h1`, `header`, `nav`, `main` e `footer`. Página interna recebe `noindex`.
- **Desempenho**: imagem com `width` e `height`; não adie a principal.

Fluxo de entrada acrescenta:

- **Perguntas**: no passo 2, liste cada uma e o uso da resposta. Sem uso, corte.
- **Ritmo**: uma pergunta por tela, progresso visível, voltar sem perder respostas e pular o opcional.
- **Conta**: peça depois de mostrar valor, se o produto permitir. "Já tenho conta" fica no welcome.
- **Dados**: peça o mínimo e exija aceite da política de privacidade, com link e desmarcado.
- **Falhas**: e-mail já usado, senha errada, esqueci a senha, sem internet e app fechado no meio (retome sem gravar a senha).
- **Identidade**: referência dá o formato; não copie marca, mascote ou telas.
- **Acessibilidade**: carregue `accessibility` no passo 8.

## Saídas

- Problema escrito, rascunho escolhido e interface funcionando nos estados.

## Critérios de aceitação

- Sem erro no console.
- Usa tokens e componentes do projeto.
- Cada falha de entrada foi testada.

## Tratamento de erros

- **Sem captura**: entregue os rascunhos e diga que não viu as telas.
- **Campo opcional ausente**: mostre "Não informado", nunca `NaN` ou zero.
- **Texto longo**: permita quebra e use `min-width: 0`.

## Exemplo

App de plantas: "Quanta luz?" define a rega, fica; "Qual sua idade?" não muda nada, sai.
