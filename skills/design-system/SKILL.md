---
name: design-system
description: Cria ou consolida tokens de cor, tipografia, espaço e variantes de componentes. Use em tema, paleta ou redesign; não use para uma única tela já coberta pelos tokens.
---

# Design System

## Quando utilizar

- Tema novo, redesign ou estilos divergentes entre telas.

## Quando não utilizar

- Ajuste isolado que os tokens atuais resolvem.

## Pré-requisitos

- Direção visual e folhas de estilo atuais.

## Procedimento

1. Liste os valores de cor, fonte e espaço já usados.
2. Nomeie tokens pelo papel (`--surface`, `--text-muted`, `--danger`).
3. Defina um acento e cores semânticas, com os pares de contraste conferidos.
4. Troque valores soltos pelos tokens, um componente por vez.
5. Mantenha as variantes que têm uso real.

## Saídas

- Tokens centralizados e componentes migrados.

## Critérios de aceitação

- Sem cor fixa nova fora dos tokens.
- Contraste conferido nos temas suportados.

## Tratamento de erros

- **Token sem uso**: remova-o.
- **Tema escuro com cor saturada**: reduza a saturação e confira o contraste.

## Exemplo

`--danger: #b42318` substitui cinco tons de vermelho em `Alert`, `Badge` e `Field`.
