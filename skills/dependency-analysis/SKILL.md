---
name: dependency-analysis
description: Decide se um pacote deve ser instalado, atualizado ou removido, considerando alternativa nativa, licença e risco. Não use quando nenhuma dependência muda.
---

# Dependency Analysis

## Quando utilizar

- Novo pacote, atualização ou conflito de versões.

## Quando não utilizar

- Uso do que já está instalado.

## Pré-requisitos

- Manifesto, lockfile e a necessidade concreta.

## Procedimento

1. Verifique se o runtime ou um pacote instalado já resolve.
2. Confira versão do Node, formato de módulo e pares exigidos.
3. Veja licença, manutenção, tamanho e scripts de instalação.
4. Consulte avisos de segurança do gerenciador do projeto.
5. Recomende uma opção e cite a alternativa.
6. Peça autorização antes de instalar e leia o diff do lockfile.

## Saídas

- Decisão com versão, motivo, alternativa e impacto.

## Critérios de aceitação

- Alternativa nativa considerada.
- Lockfile sem mudança inesperada.

## Tratamento de erros

- **Conflito de pares**: ajuste a versão; não force a instalação.
- **Script de instalação suspeito**: não instale sem revisar.

## Exemplo

Formatar datas: `Intl.DateTimeFormat` basta; não instalar biblioteca.
