# Proposal

## Why

O manual mostra os riscos do projeto por urgência, mas só vale se for mantido e se virar trabalho.

## What Changes

- Skill `ec-studio-manual-tecnico` com os modos `status`, `atualizar`, `indice`, `novo-modulo`, `benchmark` e `criar`.
- Aba Projeto com as sub-abas Resumo e Manual.
- Pedidos ao agente no prompt, e índice e navegador rodados pelo painel.
- Lista de problemas do manual na sub-aba Issues.
- Issue de um problema ou de todos os visíveis, com rótulos e limite do GitHub respeitado.

## Capabilities

### New Capabilities

- `tech-manual`: skill e script do manual técnico
- `project-overview`: aba Projeto e `/ec-projeto`
- `manual-problem-issues`: problemas do manual transformados em issues

### Modified Capabilities

Nenhuma.

## Impact

- `src/project.ts` e `src/pane/project.tsx` viram `src/project/`; `src/issues/` ganha os problemas.
- Novo `skills/ec-studio-manual-tecnico/` com `manual.py`, templates e referências.
- Precisa de `python3` 3.9 ou mais novo e `xdg-open`.
