# Proposal

## Why

Com as áreas prontas, falta manter: publicar sem erro, atualizar outras máquinas e registrar como o projeto funciona.

## What Changes

- `scripts/release.sh`, `scripts/forge-release.sh` e `scripts/update.sh`.
- `scripts/check-docs.ts`, que compara o mapa de teclas com o README.
- `manual_tecnico/` do projeto.
- Relatório final de paridade com a referência.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `studio-distribution`: acrescenta publicação, página de release, atualização, conferência da documentação e manual do projeto

## Impact

- `scripts/`, `manual_tecnico/`, `package.json` e `README.md`.
- Escreve no `origin` e no provedor só quando a pessoa roda o script.
