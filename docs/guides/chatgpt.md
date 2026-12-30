# ChatGPT (experimental)

O suporte a servidores MCP locais no ChatGPT depende do aplicativo, do plano e da conta. Esta integração não foi testada em uma sessão real.

## Sem MCP: funciona em qualquer versão

1. No projeto, atualize o resumo:

   ```powershell
   prumo handoff
   ```

2. Na conversa, cole `adapters/chatgpt/INSTRUCTIONS.md` e anexe `.prumo/HANDOFF.md`. Leia o resumo antes: ele contém o objetivo, as tarefas e as decisões do projeto.
3. Aplique no projeto as mudanças sugeridas e registre-as pela CLI (`prumo build`, `prumo check --trust`, `prumo report`).

## Com MCP local

```powershell
prumo configure chatgpt
```

Os arquivos ficam em `.prumo-integration/chatgpt/`. Use-os se o seu aplicativo de computador aceitar pacotes com servidor stdio. O ChatGPT na web exige um servidor HTTPS público, que o Prumo não oferece.
