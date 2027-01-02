---
name: design-system
description: Define a direção visual e consolida tokens de cor, tipografia, espaço e variantes de componentes. Use em tema, paleta ou redesign; não use para uma única tela já coberta pelos tokens.
---

# Design System

## Quando utilizar

- Tela nova sem direção visual, tema novo, redesign ou estilos divergentes.

## Quando não utilizar

- Ajuste isolado que os tokens atuais resolvem.

## Pré-requisitos

- Usuário, ação principal, referências enviadas e folhas de estilo atuais.

## Procedimento

1. Liste os valores de cor, fonte e espaço já usados. Se o projeto já tem direção, mantenha-a.
2. Escreva a direção antes de implementar: paleta, até 2 famílias de fonte e uma escala de espaço. Ligue cada escolha ao usuário, à ação principal ou a uma referência.
3. Na web, inclua nos tokens o grid fluido (`minmax(0, 1fr)`, largura máxima e margem com `clamp()`), a escala de fonte em `clamp()` com `rem`, para o zoom funcionar, e a largura de leitura: 45 a 75 caracteres.
4. Nomeie tokens pelo papel (`--surface`, `--text-muted`, `--danger`, `--font-body`, `--space-3`).
5. Defina um acento, reservado à ação principal, e cores semânticas.
6. Meça cada par de texto e fundo: 4,5:1, ou 3:1 em texto grande.
7. Troque valores soltos pelos tokens, um componente por vez.
8. Mantenha as variantes que têm uso real.

## Saídas

- Direção escrita, tokens centralizados e componentes migrados.

## Critérios de aceitação

- Sem cor, fonte ou espaço fixo novo fora dos tokens.
- No máximo 2 famílias de fonte.
- Contraste conferido nos temas suportados.

## Tratamento de erros

- **Fonte externa indisponível**: use uma pilha do sistema e confira a captura de novo.
- **Linha longa com `65ch`**: `ch` é a largura do zero, maior que a média das letras; conte os caracteres na tela e reduza.
- **Token sem uso**: remova-o.
- **Tema escuro com cor saturada**: reduza a saturação e confira o contraste.

## Exemplo

`--danger: #b42318` substitui cinco tons de vermelho em `Alert`, `Badge` e `Field`; sobre `--surface: #fff`, o contraste medido é 6,6:1.
