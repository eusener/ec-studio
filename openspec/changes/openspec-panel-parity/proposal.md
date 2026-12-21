# Proposal

## Why

Quem trabalha com OpenSpec nos dois agentes precisa do mesmo fluxo e do mesmo formato de INTENT.md. Hoje o OpenCode está uma versão atrás.

## What Changes

- Changes: atividade da change em execução, chips, revisão, cadeado e vínculos.
- Detalhe: objetivo, dependências, vínculos, branch, artefatos com dependências, perguntas abertas e tarefas com seções concluídas recolhidas.
- Docs: lista segura de arquivos, texto renderizado com corte, edição rápida com conflito, reconciliação depois do Helix.
- Deps: ordem sugerida, ciclos e capabilities disputadas.
- **BREAKING** Skills e agente passam a `ec-studio-intent`, `ec-studio-review` e `ec-studio-goldfish`.
- As extensões das skills `openspec-*` ganham os textos de `issues` e `alerts`.

## Capabilities

### New Capabilities

- `openspec-panel`: changes, detalhe, dependências, ações e falhas do CLI
- `change-artifact-files`: leitura e edição dos arquivos de planejamento
- `spec-workflow-skills`: skills, agente revisor e extensões do fluxo

### Modified Capabilities

Nenhuma.

## Impact

- `src/openspec.ts` e `src/pane/spec.tsx` viram `src/spec/`.
- `src/extensions.ts`, `src/index.ts`, `skills/`, `agents/` e `scripts/install.sh`.
- Usa o `openspec` da máquina.
