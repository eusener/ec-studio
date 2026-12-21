# Proposal

## Why

O painel atual não tem espaço nem estrutura para os recursos que faltam. Esta change troca o lugar e a base do ec-studio antes de portar cada área.

## What Changes

- **BREAKING** As abas saem da sidebar e vão para o painel nativo; a sidebar passa a ter um resumo de até 8 linhas.
- **BREAKING** Atalhos: entra `<leader>j`, com `1` a `5` e `.` (Workbench) dentro do painel; saem `<leader>w`, `<leader>i` e `Tab`/`Shift+W`.
- **BREAKING** Pedidos com arquivo, diff ou conflito vão ao prompt sem enviar.
- Arquivos e Diffs ganham o que falta: badges por pasta, arquivos ignorados, preview com limite de 1 MiB e filtro no painel.
- Campos de texto dentro do painel (INSERT) no lugar dos diálogos.
- O painel segue o tema do Omarchy quando o OpenCode usa `system`.
- O instalador conserta links quebrados e tira nomes antigos.
- Base de código: camada de acesso ao OpenCode, estado por área e testes de tela.

## Capabilities

### New Capabilities

- `studio-pane-layout`: painel nativo, resumo, cabeçalho, rodapé, estados de erro e Workbench
- `studio-modal-keyboard`: modos, atalhos do prompt, mapa de teclas, dois toques e ajuda
- `file-browser`: aba Arquivos
- `diff-review`: aba Diffs
- `agent-requests`: pedido posto no prompt ou enviado direto
- `omarchy-theme`: cores do Omarchy no painel
- `studio-distribution`: comandos, instalação e nomes antigos

### Modified Capabilities

Nenhuma.

## Impact

- `src/tui.tsx` é dividido; `src/pane/*` é reescrito para largura variável; `src/state.ts`, `src/tabs.ts` e `src/types.ts` mudam.
- `types/opencode.d.ts` dá lugar aos tipos oficiais `@opencode/plugin`, `client` e `theme`.
- `scripts/install.sh`, `README.md` e `docs/index.html`.
- Novas dependências de desenvolvimento: `typescript`, `@opentui/core`, `@opentui/solid` e `solid-js`, para tipos e testes de tela. Nenhuma dependência nova em execução.
