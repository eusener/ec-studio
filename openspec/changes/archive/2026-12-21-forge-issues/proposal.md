# Proposal

## Why

A issue é a origem do trabalho e o lugar onde ele termina. Sem ela no painel, a ligação entre pedido e change é feita à mão.

## What Changes

- Sub-aba Issues na aba Specs, agrupada por urgência.
- Provedor reconhecido pelo `origin`, com escolha guardada para hosts desconhecidos.
- Nova change a partir de uma issue, no prompt e com o texto marcado como de terceiros.
- Nova issue, avulsa ou a partir de uma change, gravando o número no INTENT.md.
- Comentar, abrir no navegador e fechar com confirmação.
- Aviso de issues prontas para fechar quando a change é arquivada.
- A revisão goldfish passa a ler a issue ligada.

## Capabilities

### New Capabilities

- `github-issues`: issues do provedor do repositório ligadas às changes do OpenSpec

### Modified Capabilities

Nenhuma.

## Impact

- Novos `src/forge/` e `src/issues/`; `src/spec/` mostra os vínculos com título e estado.
- Fixtures copiadas da referência para `tests/fixtures/forge/`.
- Usa `gh`, `glab`, `tea` e `xdg-open`. Escreve no provedor só com dois toques.
