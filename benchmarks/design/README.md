# Comparação cega das skills de design

O app de exemplo dos fluxos de entrada fica em [entrada](entrada/README.md), e a landing page e o painel, em [web](web/README.md). Eles não fazem parte desta comparação.

Três telas de exemplo, cada uma feita duas vezes com o mesmo pedido, os mesmos dados e o mesmo modelo: uma com as skills `frontend-design`, `design-system` e `visual-review` anteriores e outra com as atuais. A ordem A e B foi sorteada em cada tela.

Não abra `telas/gabarito.b64` antes de votar. Ele diz qual versão é qual e guarda o resumo das críticas.

```text
telas/TELA/pedido.md          pedido entregue ao agente
telas/TELA/A e B/index.html   tela; ?estado=carregando, vazio, erro ou preenchido
telas/TELA/A e B/*.png        capturas dos 4 estados em 1440 e 390 px
telas/TELA/A e B/medidas.json medições
```

Os comentários de HTML e CSS foram retirados, porque podiam indicar a origem.

## Medir de novo

```sh
node benchmarks/design/capture.mjs benchmarks/design/telas/pedidos/A/index.html saida
```

Usa o Chromium do Playwright. `PRUMO_CHROMIUM` aponta para outro executável.

| Medida          | Regra                                                                          |
| --------------- | ------------------------------------------------------------------------------ |
| Contraste       | 4,5:1, ou 3:1 a partir de 24 px (18,66 px em negrito)                          |
| Alvo            | 24×24 px; link dentro de frase é exceção                                       |
| Foco            | Com Tab, os pixels que mudam a 3:1 ou mais somam uma linha de 1 px do controle |
| Rolagem lateral | O documento não passa da largura da tela                                       |

Controles desativados e seus rótulos não entram na conta. Texto sobre imagem ou gradiente aparece em `unmeasured`.

## Limites

- São 3 telas e uma pessoa votando: o resultado mostra uma preferência, não uma prova estatística.
- Nesta comparação, um agente neutro escolheu os rascunhos no lugar da pessoa, para o voto continuar cego. No uso normal, a pessoa escolhe.
- Os agentes receberam os textos das três skills diretamente. O caminho completo, do comando do Prumo até a crítica, não foi exercitado.
- As medidas cobrem os quatro estados iniciais. Janelas e mensagens abertas por clique não foram medidas aqui.
- Nada foi testado com leitor de tela, aparelho físico, Firefox ou Safari.
