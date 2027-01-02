# Agendar consulta em uma clínica

Crie a tela em que o paciente escolhe um horário e confirma a consulta. Muita gente usa pelo celular, com pressa, e parte dos pacientes é idosa.

Precisa ter: médico já escolhido (Dra. Helena Prado, clínica geral, Unidade Centro, Rua das Palmeiras, 120), escolha do dia, escolha do horário, campo de telefone e a ação "Confirmar consulta".

Dados (dia: horários livres):
- seg, 4 jan: 08:00, 08:30, 10:00, 14:30, 16:00
- ter, 5 jan: 09:00, 09:30, 11:00
- qua, 6 jan: sem horários
- qui, 7 jan: 08:00, 13:30, 14:00, 15:30, 17:00
- sex, 8 jan: 10:30, 11:00

O estado `vazio` é quando não há nenhum horário na semana.
## Regras técnicas

- Entregue um único `index.html` autônomo (HTML, CSS e JavaScript no arquivo, sem rede, sem biblioteca, sem imagem externa).
- `?estado=` escolhe o estado: `carregando`, `vazio`, `erro` ou `preenchido` (padrão). Não desenhe na tela um seletor de estado.
- Idioma: português do Brasil. Use os dados abaixo como exemplo do estado preenchido, embutidos no arquivo.
- Projeto novo: não há componentes nem tokens anteriores. Referências visuais enviadas: nenhuma.
- Fontes instaladas nesta máquina: Inter, Inter Display, JetBrains Mono, Caladea, Carlito, Bitstream Charter, DejaVu Sans/Serif, Liberation Sans/Serif/Mono. Outras não serão exibidas.
- Os botões devem reagir de forma plausível (filtrar, selecionar, abrir), sem servidor.
