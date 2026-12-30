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

| Ambiente    | Planejar e implementar        | Revisar e concluir    |
| ----------- | ----------------------------- | --------------------- |
| Claude Code | `/prumo:prumo-build` objetivo | `/prumo:prumo-finish` |
| Codex       | `PRUMO BUILD:` objetivo       | `PRUMO FINISH`        |
| Antigravity | `/prumo-build` objetivo       | `/prumo-finish`       |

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
