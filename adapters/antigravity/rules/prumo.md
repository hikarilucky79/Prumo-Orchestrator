# Prumo Orchestrator

O servidor MCP `prumo` guarda o plano, as tarefas e as evidências deste projeto. Use-o em trabalhos com mais de uma etapa. Em pedidos pequenos, faça a mudança direto.

- **PRUMO BUILD** (planejar e implementar): siga o prompt devolvido por `prumo_prompts` com `flow: "build"`.
- **PRUMO FINISH** (revisar e concluir): siga o prompt devolvido por `prumo_prompts` com `flow: "finish"`.
- Para retomar um trabalho, chame `prumo_status` e siga o campo `next`.
- Procure código existente com `prumo_analyze` antes de criar algo novo.
- Use agentes em paralelo somente com autorização do usuário e arquivos independentes.
- Relate só testes, tokens e revisões que aconteceram. Não grave credenciais em `.prumo/`.
