<!-- prumo:start -->

## Prumo Orchestrator

O servidor MCP `prumo` guarda o plano, as tarefas e as evidências deste projeto. Use-o em trabalhos com mais de uma etapa. Em pedidos pequenos, faça a mudança direto.

- `/prumo-build OBJETIVO` planeja, implementa e valida. `/prumo-finish` revisa e conclui.
- Para retomar um trabalho, chame `prumo_status` e siga o campo `next`.
- Procure código existente com `prumo_analyze` antes de criar algo novo.
- Relate só testes, tokens e revisões que aconteceram. Não grave credenciais em `.prumo/`.

<!-- prumo:end -->
