# Entrada de um app de rega

App fictício para testar as regras de fluxo de entrada da skill `frontend-design`.

## Problema

- **Usuário**: quem tem poucas plantas em casa e esquece de regar ou rega demais.
- **Ação principal**: sair da entrada com um plano de rega para as próprias plantas.
- **Aparelho**: celular, 390 px. Também precisa funcionar em 1440 px.
- **Referências enviadas**: nenhuma enviada.

## Perguntas

| Pergunta                    | Uso da resposta                                                                                               | Decisão           |
| --------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------- |
| Quais plantas você tem?     | Define o intervalo base de rega de cada uma                                                                   | Fica, obrigatória |
| Quanta luz elas recebem?    | Encurta ou alonga o intervalo                                                                                 | Fica, obrigatória |
| Que dia é melhor para você? | Marca nesse dia as plantas regadas uma vez por semana ou menos. Se não houver nenhuma, a pergunta não aparece | Fica, opcional    |
| Qual é o seu nome?          | Nenhum: o plano não muda                                                                                      | Cortada           |
| Qual é a sua idade?         | Nenhum                                                                                                        | Cortada           |
| Em que cidade você mora?    | Só serviria com dados de clima, que o app não usa                                                             | Cortada           |
| Como conheceu o app?        | Serve à divulgação, não à pessoa                                                                              | Cortada           |

## Conta

- Pedida depois do plano, para guardar e abrir em outro aparelho.
- Dados: e-mail, senha e aceite da política de privacidade. Nada mais.
- "Já tenho conta" aparece na primeira tela.

## Rascunhos

A pessoa não escolheu na primeira rodada (A, B e C), viu outros três (D, E e F) e então escolheu **A e C**.

- **A, passo a passo**: uma pergunta por tela e barra de progresso.
- **B, semana viva**: a semana de rega muda a cada resposta.
- **C, ficha**: as respostas viram linhas com "Mudar".
- **D, janela**: a cena da casa muda a cada resposta.
- **E, regador**: um personagem próprio faz as perguntas.
- **F, frase**: cada resposta completa uma frase grande.

O app junta os dois: telas e progresso de A, respostas com "Mudar" de C.

## Direção visual

- **Paleta**: branco, tinta verde-escura `#16241d` e um acento, `#0b6b45`, só na ação principal e na seleção. Os vasos da ilustração trazem as outras cores. Quem usa o app quer ler o dia da rega de relance, então o texto domina.
- **Fonte**: Figtree, uma família. Letras abertas, legíveis no celular.
- **Espaço**: escala de 4, 8, 12, 16, 24 e 32 px.
