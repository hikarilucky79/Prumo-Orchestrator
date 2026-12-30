# Exemplos de workflows

Um workflow é uma lista de etapas prontas para um tipo de trabalho. `prumo workflows` mostra os doze disponíveis. Eles orientam o plano; não executam nada.

```powershell
prumo workflows bug-fix --adapt --goal "Total do carrinho ignora o cupom"
```

Com `--adapt`, etapas que não cabem no projeto saem, e o resultado avisa quais verificações faltam.

## Corrigir um defeito

```text
/prumo-build O total do carrinho ignora o cupom. Escreva antes um teste que falhe.
```

1. O agente encontra o cálculo com `prumo_analyze`.
2. Escreve o teste. `prumo check --trust` falha, e a entrega é recusada.
3. Corrige a causa. O teste passa, e a entrega é aceita.

## Funcionalidade em projeto existente

```text
/prumo-build Lista de produtos com preço e botão de compra. Use os componentes que já existem.
```

A análise devolve os trechos a reutilizar, como `src/components/Button.tsx:1-3`. A entrega registra a decisão `REUSE` e o motivo.

## Trabalho em paralelo

```text
/prumo-build Criar os módulos de clientes, pedidos e estoque. Pode usar três subagentes.
```

O plano declara os arquivos de cada módulo e informa a autorização. `prumo_build` com `parallel: true` reserva só o que não divide arquivos. O restante espera.

## Interromper e continuar

```powershell
prumo status --view compact
```

```powershell
prumo resume
```

`resume` libera a reserva interrompida. Encerre o agente antigo antes. Tarefas concluídas não são refeitas.

## Trocar de ambiente

```powershell
prumo pause
```

Abra o projeto no outro ambiente, já configurado, e peça:

```text
Leia prumo_handoff e continue o plano.
```

## Contrato escrito à mão

`examples/calculator/plan.json` é um contrato completo. Para usar o seu:

```powershell
prumo plan --file plan.json
```

O esquema completo sai com `prumo schema`.
