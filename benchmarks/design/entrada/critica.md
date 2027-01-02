# Crítica independente

Dois ciclos, feitos por um agente que não implementou o app e recebeu só as capturas e o problema. O primeiro viu as 50 capturas. O segundo viu as 25 de 390 px e 8 de 1440 px. Fica a última versão: nenhuma falha medida e nenhum problema grave conhecido em aberto.

## Medição

| Versão   | Capturas | Falhas medidas | Problemas graves |
| -------- | -------- | -------------- | ---------------- |
| Ciclo 1  | 50       | 0              | 1                |
| Ciclo 2  | 50       | 0              | 0                |
| Entregue | 54       | 0              | não criticada    |

A versão entregue recebeu, depois do ciclo 2, os ajustes de texto e estilo marcados abaixo e, na auditoria final, duas telas: 26 (sessão terminou) e 27 (servidor fora do ar). Antes do ciclo 1, a medição achou um controle que recebia foco atrás da barra fixa do plano (390 e 1440 px), já corrigido.

## Ciclo 1: 1 grave, 10 médios, 4 leves

- **Grave, 07, 08, 23 e 25, título**: "Hoje, regue" mandava regar sem saber da última rega. Virou "Hoje, confira", com a condição de terra seca.
- **Corrigidos**: botões do plano que não avisavam da conta (07); pergunta do dia sem dizer a quais plantas vale (06); "Continuar" e "Pular" iguais (06); respostas sem "Mudar" para quem tem conta (23); reenvio do link (20); espera pouco visível (12); erro longe da lista (04); dica e erro repetidos (10); "Sair" entre o texto e a ação (24); ações sem aparência de botão (02, 07, 09 e 17).

## Ciclo 2: nenhum grave

- **Ajustados depois dele**: "espere a próxima data" virou "confira de novo amanhã" (07, 08, 23 e 25); luz diferente por planta pede o lugar com menos luz (05); aviso de que trocar substitui o plano da conta (25); "Enviar de novo" sem destaque (20); caixa da política sem contorno duplo (10); indicador alinhado ao texto (12).

## Não corrigidos

- **08 e 23, média**: não há "Já reguei" nem data de hoje em destaque. É o uso diário do app, fora do fluxo de entrada.
- **03, média**: "Outra planta" não tem nome nem intervalo próprio. Limite do exemplo.
- **05, média**: uma resposta de luz para todas as plantas. Perguntar por planta multiplicaria as telas.
- **06, leve**: "Pular" e "Tanto faz" levam ao mesmo plano. "Pular" fica porque a pergunta é opcional; "Tanto faz" desfaz uma escolha.
- **13, leve**: "Entrar com este e-mail" e "Já tenho conta" levam à mesma tela. O primeiro leva o e-mail digitado.
- **20, leve**: não há espera antes de reenviar.
- **25, média**: os dois links têm o mesmo peso e "Suas respostas" só volta depois da escolha.
- **07 em 1440, leve**: os botões ficam abaixo da primeira tela.
- **19 a 22 e 24 em 1440, leve**: conteúdo no alto da coluna.
