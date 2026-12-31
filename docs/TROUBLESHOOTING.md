# Solução de problemas

Comece por `prumo status --view compact`. O campo `next` diz o que falta.

## Instalação

**`prumo` não é reconhecido.** Abra um novo terminal depois de instalar com `-AddToUserPath`. Sem essa opção, use `bin\prumo.cmd` com o caminho completo.

**A execução de scripts foi desabilitada.** Rode com `powershell -ExecutionPolicy Bypass -File …`, como nos guias. Isso vale só para aquele comando.

**Versão do Node.js não suportada.** Instale a 24.12+ da linha 24 ou a 26. As outras não foram testadas com o SQLite embutido.

## Conexão com o agente

**O servidor `prumo` não aparece.** No Codex, marque o projeto como confiável. No Claude Code, aprove o servidor em `/mcp`. No Antigravity, copie o trecho gerado para o `mcp_config.json`.

**Parou depois de mover ou atualizar o Prumo.** Os arquivos guardam caminhos completos. Rode `prumo configure` de novo no projeto.

**`review` na resposta do `configure`.** O arquivo não pôde ser alterado com segurança: JSON com comentários, entrada escrita à mão ou texto fora de UTF-8. Faça a mudança manualmente; `prumo adapter HOST` mostra o conteúdo.

## Plano e tarefas

**`Sem tarefa disponível`.** Há uma reserva aberta ou uma dependência pendente, e a mensagem diz qual. Se o agente anterior caiu, rode `prumo resume`.

**`Reserva inválida ou expirada`.** A tarefa foi retomada ou passou do prazo. Reserve de novo com `prumo build`.

**`Verificação exigida: test`.** O requisito depende de uma verificação que não passou com os arquivos atuais. Rode `prumo check --trust` e só então entregue.

**O plano está em `FAILED`.** Uma tarefa esgotou as tentativas. Para autorizar mais duas:

```powershell
prumo resume --extra-attempts 2
```

**Uma tarefa concluída voltou para pendente.** Um arquivo aprovado mudou. Confira a mudança, valide e entregue de novo.

## Memória

**`Projeção editada`.** Os arquivos em `.prumo\` são gerados. Mova sua versão para outra pasta e repita o comando. Se um formatador os altera, inclua `.prumo` no arquivo de exclusão dele, como o `.prettierignore`.

**`Remova credenciais ou segredos`.** O texto parece conter uma senha ou chave. Descreva a credencial sem o valor. Frases como "senha: mínimo de 8 caracteres" são aceitas.

**`database is locked`.** Outro processo ocupou o banco por mais de 15 segundos. Repita o comando. Nada foi gravado pela metade.

**Começar do zero.** `prumo unconfigure --remove-memory` copia `.prumo\` para `.prumo-backups\` e apaga o original. Isso também remove a conexão com os ambientes.

## Painel

**A porta está em uso.** `prumo dashboard --port 0` escolhe uma livre.

**`403` ao abrir por outro nome ou computador.** É proposital: o painel só atende `127.0.0.1` e `localhost`.

**A lista está vazia.** Confira a pasta no rodapé do menu. Use `--root` para abrir outro projeto.

**`Análise incompleta` e recomendação `SEARCH`.** O projeto tem arquivos cujos símbolos o Prumo não lê. Procure com o comando sugerido, ou outra busca, antes de decidir criar.

**Verificação com `detail: "command not found"`.** O programa de `command` não está no `PATH` do terminal que rodou `prumo check`. No Windows, arquivos `.bat` e `.cmd` precisam de `"command": "cmd"` com `["/d", "/c", "nome"]`.
