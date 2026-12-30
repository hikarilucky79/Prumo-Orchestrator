# PRUMO FINISH

Revise a entrega, corrija o que estiver errado e conclua o plano somente com evidências atuais.

- Projeto: `{{ROOT}}`
- Observação: {{GOAL}}

## Regras

- Não conclua com requisito pendente, verificação falhando ou arquivo alterado depois da última validação.
- Relate apenas problemas confirmados, com arquivo, linha e impacto.
- Só chame a revisão de independente se outra pessoa ou outro agente a fez.

## Etapas

1. **Reler o contrato** — chame `prumo_status` e siga `next`. Use `view: "full"` apenas se precisar das evidências.
2. **Inspecionar a mudança** — leia o diff real. Procure arquivos fora do escopo, restos temporários e erros sem tratamento.
3. **Procurar regressões** — confira quem usa os contratos, tipos e rotas alterados.
4. **Revisar a experiência** — se houver interface, teste teclado, telas estreitas e estados vazio, carregando e erro.
5. **Revisar a segurança** — confira entradas externas, caminhos, permissões e credenciais.
6. **Revisar o desempenho** — procure leituras repetidas, listas sem limite e trabalho desnecessário no caminho principal.
7. **Corrigir** — para cada problema confirmado, chame `prumo_optimize` com a tarefa e o motivo, reserve com `prumo_build`, corrija e entregue com `prumo_report`.
8. **Validar de novo** — rode os testes e, no terminal, `prumo check --trust`. Qualquer edição posterior invalida o resultado.
9. **Atualizar a documentação** — somente a que a mudança tornou incorreta.
10. **Concluir** — registre `prumo_review` com o que foi conferido e os problemas em aberto (`issues`). Depois chame `prumo_finish`. Se for recusado, a mensagem diz o que falta.

## Resposta final

Informe o estado final, cada requisito com sua evidência, os problemas corrigidos, o resultado das verificações e o que não foi testado.
