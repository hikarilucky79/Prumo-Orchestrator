---
name: threejs-optimization
description: Reduz draw calls, memória de GPU e quedas de quadro em cenas Three.js ou WebGL. Não use em interface HTML comum nem em servidor.
---

# Three.js Optimization

## Quando utilizar

- Cena 3D lenta, com vazamento ou carregamento pesado.

## Quando não utilizar

- Animação CSS ou página sem canvas.

## Pré-requisitos

- Cena executável e dispositivo-alvo.

## Procedimento

1. Meça `renderer.info` (chamadas, triângulos, geometrias, texturas) e o tempo de quadro.
2. Una malhas repetidas com `InstancedMesh` ou geometria combinada.
3. Limite `setPixelRatio` a 2 e revise sombras e pós-processamento.
4. Comprima modelos (Meshopt ou Draco) e texturas (KTX2 ou WebP).
5. Reutilize vetores e matrizes fora do laço de animação.
6. Chame `dispose()` em geometrias, materiais e texturas ao desmontar.
7. Trate `webglcontextlost` e meça de novo.

## Saídas

- Tabela antes/depois e correções aplicadas.

## Critérios de aceitação

- `renderer.info.memory` estável após montar e desmontar.
- Sem diferença visual relevante.

## Tratamento de erros

- **Memória cresce ao trocar de rota**: percorra a cena com `traverse` e descarte os recursos.
- **Lento só em tela HiDPI**: reduza `pixelRatio`.

## Exemplo

400 `Mesh` iguais viram um `InstancedMesh`: 400 chamadas passam a 1.
