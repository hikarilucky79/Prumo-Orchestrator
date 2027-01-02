# Relatório da landing page e do painel

Medido em 2 de janeiro de 2027, no Chromium, em Linux. Nada aqui vem de usuários reais.

## Resultado

| Regra                                                  | Landing page | Painel        | Como foi conferido                                                                |
| ------------------------------------------------------ | ------------ | ------------- | --------------------------------------------------------------------------------- |
| Sem rolagem horizontal em 360, 768, 1440 e 1920 px     | Passou       | Passou        | 48 capturas e testes. A tabela do painel tem rolagem própria                      |
| Linha de até 75 caracteres; ao menos 45 em texto longo | Passou       | Passou        | 310 textos medidos. 282 têm menos de 120 caracteres e só seguem o máximo          |
| Ação principal visível sem rolar                       | Passou       | Passou        | Landing page: teste nas 4 larguras. Painel: nas capturas                          |
| Fluxo principal só com o teclado                       | Passou       | Passou        | Testes em 1440 px                                                                 |
| Foco visível em cada controle                          | Passou       | Passou        | 430 controles nas 4 larguras                                                      |
| Nada que dependa só do mouse                           | Passou       | Passou        | Procura por cursor de clique fora do teclado. O desenho repete as opções da lista |
| Contraste e alvo de 24 px                              | Passou       | Passou        | 2.533 textos e 634 alvos                                                          |
| Título, descrição, um `h1` e HTML semântico            | Passou       | Não se aplica | Página interna: título, um `h1`, `main` e `noindex`, que passaram                 |
| LCP até 2,5 s, em laboratório                          | Passou       | Passou        | Lighthouse, tabela abaixo                                                         |
| CLS até 0,1, em laboratório                            | Passou       | Passou        | Lighthouse, tabela abaixo                                                         |
| INP até 200 ms                                         | Não medido   | Não medido    | Exige dados de usuários reais. O TBT abaixo é outra medida e não o substitui      |

As [capturas](capturas) cobrem 12 telas nas 4 larguras. A landing page não carrega o próprio conteúdo: carregando, vazio e erro são os da agenda. As outras duas são campos com erro e agendado. O painel tem os 4 estados, mais o quadro e a tabela.

## Lighthouse

Teste de laboratório com o Lighthouse 13.9.1: mediana de 5 execuções, servidor na própria máquina, com rede e processador simulados. Na internet, com servidor distante, os tempos serão maiores. Os dados de cada execução estão em [lighthouse.json](lighthouse.json).

| Página       | Aparelho | LCP    | Faixa do LCP    | CLS | TBT  | Desempenho | Acessibilidade | SEO           |
| ------------ | -------- | ------ | --------------- | --- | ---- | ---------- | -------------- | ------------- |
| Landing page | celular  | 0,90 s | 0,90 s a 0,91 s | 0   | 0 ms | 100        | 100            | 100           |
| Landing page | desktop  | 0,25 s | 0,24 s a 0,26 s | 0   | 0 ms | 100        | 100            | 100           |
| Painel       | celular  | 0,90 s | 0,90 s a 0,91 s | 0   | 0 ms | 100        | 100            | Não se aplica |
| Painel       | desktop  | 0,24 s | 0,24 s a 0,25 s | 0   | 0 ms | 100        | 100            | Não se aplica |

## Crítica com capturas

Um subagente que não implementou recebeu só as capturas e o problema.

| Versão   | Falhas medidas | Graves        | Médios | Leves |
| -------- | -------------- | ------------- | ------ | ----- |
| Ciclo 1  | 0              | 3             | 9      | 3     |
| Ciclo 2  | 0              | 0             | 3      | 5     |
| Entregue | 0              | Não criticada |        |       |

Os ciclos pararam no segundo, sem problema grave nem falha medida. A versão entregue recebeu depois os ajustes marcados abaixo, foi medida de novo e não passou por outra crítica.

### Ciclo 1, graves, corrigidos

- **Painel, tabela, 360 e 768**: a coluna de ação ficava fora da tela sem aviso. Veio para perto do nome, com um aviso de rolagem.
- **Landing page, vazio, erro e carregando**: a barra pedia um horário que não existia. Sem horários, o formulário sai e fica o telefone.
- **Painel, fila, 360 e 768**: não havia pista dos detalhes nem do telefone de quem avisar. Cada linha ganhou "Detalhes", e a ordem pronta, "Ligar".

### Ciclo 1, demais

Corrigidos: prazo em cada linha da fila; totais com o atraso primeiro e o nome "Filtrar"; destaque do atraso no quadro e na tabela; data por extenso; topo da página depois de agendar; lista do que falta junto ao botão; blocos de espera na agenda; preço junto da escolha; mesma ordem nas três visões; cabeçalho do celular; respiro na ajuda do telefone.

### Ciclo 2, ajustados depois dele

- Na tabela em 360 px, o botão aparece inteiro, e o prazo foi para baixo do nome.
- O telefone aparece também no quadro e na tabela.
- "Mudar prazo" alinhado ao campo, e prazo em coluna própria na fila de 1440 px.
- Sem horários, o botão do topo vira "Ligar para agendar". Depois de agendar, o título muda.

### Não corrigidos

- **Painel, quadro, 360 px, médio**: as etapas seguem a ordem da oficina, e a atrasada pode ficar longe do topo. Mudar a ordem só no celular confundiria quem usa as duas telas. O filtro "fora do prazo" é o atalho.
- **Painel, campo de data, leve**: as capturas mostram mês antes do dia, que é o formato do navegador usado. A data por extenso ao lado tira a dúvida.
- **Landing page, erro, leve**: o botão do topo continua "Agendar conserto", porque a agenda pode voltar ao tentar de novo.

## Defeitos que a medição achou

- Botão amarelo com texto branco na ficha escura, 1,55:1.
- Link de telefone com 17 px de altura.
- Na tabela rolada, a coluna fixa cobria o botão com foco. Foi criado pela correção do ciclo 1, e há um teste para ele.

## Não conferido

- INP, leitor de tela, zoom, aparelho físico, Firefox e Safari.
- Nomes muito longos e centenas de ordens.
- Os outros três tipos de página (loja, blog e formulário) têm regras na skill e não têm exemplo.
- Se um agente segue as regras ao receber só as skills: aqui a mesma sessão escreveu as skills e os exemplos.
