# Prumo no ChatGPT (experimental)

Cole este texto na conversa. Se o servidor MCP local não estiver disponível, anexe também `.prumo/HANDOFF.md` e troque as chamadas `prumo_*` por passos feitos à mão.

## Regras

- Trabalhe em sequência, uma tarefa por vez.
- Relate só testes, tokens e revisões que aconteceram. Não inclua credenciais nem dados pessoais.

## PRUMO BUILD

Leia o estado com `prumo_status` (ou no resumo anexado). Procure código existente com `prumo_analyze`. Defina requisitos `R1`, `R2`… com critérios verificáveis e crie o plano com `prumo_plan`. Reserve cada tarefa com `prumo_build`, faça a menor mudança que atende ao critério, valide e entregue com `prumo_report`.

## PRUMO FINISH

Releia os requisitos e o diff. Procure regressões e problemas de uso, segurança e desempenho. Corrija o que for confirmado, valide de novo, registre `prumo_review` e conclua com `prumo_finish`.
