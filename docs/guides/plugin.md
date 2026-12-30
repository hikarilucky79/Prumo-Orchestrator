# Plugin para todos os projetos

O plugin vale para qualquer pasta que você abrir. Use-o **ou** `prumo configure`, não os dois: juntos, as ferramentas aparecem em dobro.

## Gerar

```powershell
prumo plugin C:\Ferramentas\prumo-plugin
```

O plugin aponta para esta instalação. Não mova a pasta do Prumo; se mover, gere e instale de novo.

## Instalar

Claude Code:

```powershell
claude plugin marketplace add C:\Ferramentas\prumo-plugin
```

```powershell
claude plugin install prumo@prumo
```

Codex:

```powershell
codex plugin marketplace add C:\Ferramentas\prumo-plugin
```

```powershell
codex plugin add prumo@prumo
```

Antigravity:

```powershell
& "$env:USERPROFILE\.gemini\bin\agy.exe" plugin install C:\Ferramentas\prumo-plugin\prumo
```

Abra uma nova conversa em cada aplicativo.

## Usar

Os quatro nomes são `/prumo-build`, `/prumo-finish`, `/prumo-debug` e `/prumo-refator`. O seletor do host pode mudar a forma de invocar cada skill.

| Ambiente               | Exemplo                                                                        | Referência oficial                                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Claude Code em projeto | `/prumo-debug`                                                                 | [Skills e comandos](https://code.claude.com/docs/en/skills)                                                                                                        |
| Claude Code com plugin | `/prumo:prumo-debug` quando o namespace é usado                                | [Plugins](https://code.claude.com/docs/en/plugins)                                                                                                                 |
| Codex                  | Digite `$` e selecione `prumo-debug` ou `prumo:prumo-debug` conforme o seletor | [Skills](https://learn.chatgpt.com/docs/build-skills)                                                                                                              |
| Antigravity            | `/prumo-debug`                                                                 | [Comandos de skills](https://antigravity.google/docs/slash-commands/)                                                                                              |
| ChatGPT                | Selecione a skill com `@` quando disponível                                    | [Skills](https://learn.chatgpt.com/docs/build-skills) e [MCP personalizado](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) |

Gere o plugin a partir deste build. O diretório `skills/` do código-fonte é um catálogo interno. Usar o repositório inteiro como plugin pode expor essas skills. Atualize o servidor e as skills juntos, pois o novo protocolo não registra os nomes MCP antigos. Uma instalação já em cache continua na versão anterior até a atualização.

## Como o projeto é encontrado

O servidor usa a pasta aberta no ambiente. Ele recusa a sua pasta pessoal e a raiz do disco. Se houver mais de uma pasta aberta, ou nenhuma, ele pede ao agente o caminho completo do projeto.

## Remover

```powershell
claude plugin uninstall prumo@prumo
```

```powershell
codex plugin remove prumo@prumo
```

```powershell
& "$env:USERPROFILE\.gemini\bin\agy.exe" plugin uninstall prumo
```
