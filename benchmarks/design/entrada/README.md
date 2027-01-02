# App de exemplo: fluxo de entrada

App fictício de rega, feito com as regras de fluxo de entrada da skill `frontend-design`. O [pedido](pedido.md) traz as perguntas com o uso de cada resposta, os rascunhos e a escolha. A [crítica](critica.md) traz os achados de quem só viu as capturas.

## Abrir

```sh
node benchmarks/design/entrada/server.mjs
```

Abra o endereço impresso. O link de senha nova, que iria por e-mail, aparece no terminal.

## Testar e capturar

```sh
pnpm exec playwright test tests/entry-flow.spec.ts
node benchmarks/design/entrada/capture.mjs benchmarks/design/entrada/capturas
```

`PRUMO_CHROMIUM` aponta a captura para outro Chromium.

| Caso                | O que acontece                                                                                  |
| ------------------- | ----------------------------------------------------------------------------------------------- |
| E-mail já usado     | Oferece entrar com ele. As respostas vão para a conta, ou a pessoa escolhe entre os dois planos |
| Senha errada        | Mantém o e-mail, limpa a senha e não diz qual dos dois está errado                              |
| Esqueci a senha     | Mesma resposta com ou sem conta. O link vale 30 minutos e uma vez                               |
| Sem internet        | As perguntas funcionam, o formulário fica preenchido e o botão vira "Tentar de novo"            |
| App fechado no meio | Volta à mesma tela com as respostas. E-mail e senha nunca são gravados no aparelho              |

## Limites

- O servidor guarda tudo na memória, não limita tentativas de senha e não envia e-mail. Não use como base de um login real.
- Criar conta com um e-mail usado revela que ele tem conta. É o preço de oferecer o login nesse momento.
- Com o servidor fora do ar na abertura, quem tem conta vê a tela inicial com um aviso, não o próprio plano.
- Depois de aberto, o app responde sem internet. Abrir a página do zero sem internet não funciona: não há service worker.
- Uma resposta de luz vale para todas as plantas, e "Outra planta" não tem nome. Os intervalos são ilustrativos.
- Testado só no Chromium, sem leitor de tela nem aparelho físico.
- As capturas de página inteira mostram a barra fixa do plano no fim. No celular, ela fica presa embaixo enquanto a página rola.
