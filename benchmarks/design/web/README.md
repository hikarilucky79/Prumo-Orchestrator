# Exemplos de design web

Landing page e painel de uma oficina de bicicletas fictícia, feitos com as regras de design web das skills `frontend-design`, `design-system` e `visual-review`. O [pedido](pedido.md) traz o problema, os rascunhos, a escolha e a direção visual. O [relatório](relatorio.md) diz o que passou, o que falhou e o que não foi medido.

## Abrir

```sh
node benchmarks/design/web/server.mjs
```

Abra um dos dois endereços impressos.

## Testar, capturar e medir

```sh
pnpm exec playwright test tests/web-design.spec.ts
node benchmarks/design/web/capture.mjs benchmarks/design/web/capturas
node benchmarks/design/web/lighthouse.mjs benchmarks/design/web/lighthouse.json
```

- `PRUMO_CHROMIUM` aponta a captura e o Lighthouse para outro Chromium.
- O Lighthouse não é dependência do projeto nem roda no `pnpm verify`: o comando baixa a versão fixa com `npx`, cerca de 95 MB. São 20 execuções, uma por vez.
- O resultado é de laboratório, com rede e processador simulados. Ele não mede INP, que exige dados de usuários reais.

| Medida         | Regra                                                                                    |
| -------------- | ---------------------------------------------------------------------------------------- |
| Largura        | 360, 768, 1440 e 1920 px, sem rolagem horizontal do documento                            |
| Leitura        | Até 75 caracteres por linha. Em texto de 120 ou mais, ao menos 45 a partir de 768 px     |
| Tela estreita  | Abaixo de 768 px, texto de 120 caracteres ou mais com fonte de 16 px ou mais             |
| Página pública | Título, descrição, idioma, um `h1`, títulos em ordem, `header`, `nav`, `main` e `footer` |
| Página interna | `noindex`, título, idioma, um `h1` e `main`                                              |
| Só mouse       | Nenhum elemento com cursor de clique fora do alcance do teclado                          |
| Outras         | Contraste, alvo e foco, como na [comparação](../README.md)                               |
| Desempenho     | LCP até 2,5 s e CLS até 0,1, na mediana de 5 execuções em celular e em desktop           |

## Limites

- O servidor guarda tudo na memória e a data é fixa: 5 de janeiro de 2027. Nada é agendado, e "Marcar avisado" não envia mensagem.
- O painel não tem login.
- Testado só no Chromium, sem leitor de tela nem aparelho físico.
