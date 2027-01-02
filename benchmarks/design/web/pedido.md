# Landing page e painel de uma oficina de bicicletas

Negócio fictício, "Oficina Corrente", para testar as regras de design web das skills. Preços, nomes e endereço são ilustrativos. Não há depoimentos, porque seriam inventados.

## Landing page

- **Tipo**: landing page, pública.
- **Usuário**: quem está com a bicicleta com defeito e quer saber preço e prazo antes de sair de casa.
- **Ação principal**: agendar o conserto.
- **Aparelho**: celular, 360 px. Também 768, 1440 e 1920 px.
- **Referências enviadas**: nenhuma enviada.

## Painel

- **Tipo**: painel, interno.
- **Usuário**: quem abre a oficina de manhã e decide o que fazer primeiro.
- **Ação principal**: resolver as ordens de serviço que passaram do prazo.
- **Aparelho**: computador da bancada, 1440 px. Também 360, 768 e 1920 px.
- **Referências enviadas**: nenhuma enviada.

## Rascunhos

Cada captura mostra 1440 px à esquerda e 360 px à direita.

- **Landing page A, tabela na porta**: os preços e prazos são o destaque, sem interação.
- **Landing page B, aponte o defeito**: a pessoa escolhe a parte da bicicleta, que acende no desenho, e vê preço e prazo.
- **Landing page C, agenda primeiro**: os horários livres da semana abrem a página.
- **Painel A, fila do dia**: lista por urgência, com a próxima ação em cada linha e o detalhe ao lado.
- **Painel B, quadro por etapa**: colunas de recebida a pronta; no celular, uma etapa por vez.
- **Painel C, números e tabela**: quatro totais, filtros e a tabela completa.

## Escolha

A pessoa gostou dos três e cada página junta os seus:

- **Landing page**: o desenho de B abre a página, a tabela de A mostra todos os preços e a agenda de C fecha com o pedido.
- **Painel**: a fila de A é a visão inicial, os totais de C viram filtros, e o quadro de B e a tabela de C são outras duas visões dos mesmos dados.

## Direção visual

- **Paleta**: zinco claro `#e9edec`, branco e tinta `#14181a`, as cores de bancada e de placa de oficina. O amarelo `#ffc800` é o único acento: só na ação principal e no que está escolhido. O vermelho `#b3261e` marca só atraso e erro.
- **Fonte**: Archivo, uma família com largura variável. Larga nos títulos, como placa; mais estreita no painel, para caber mais por linha.
- **Espaço**: escala de 4, 8, 12, 16, 24, 32, 48 e 64 px. Margem e fonte fluidas com `clamp()` e `rem`.
