# Proposal

## Why

A falha de CI é o ponto em que o agente mais ajuda, e hoje o log chega a ele por cópia manual.

## What Changes

- Sub-aba CI com os runs do commit lido, detalhe e log.
- Log ao prompt, sem enviar, marcado como texto de terceiros.
- Rodar de novo, cancelar e disparar com inputs.
- Histórico, artefatos, ligar e desligar workflows, e cache.
- Acompanhamento de até 5 runs com aviso ao terminar.
- Resumo do CI no rótulo da sub-aba e na sidebar.

## Capabilities

### New Capabilities

- `ci-runs`: runs de CI do commit no provedor do repositório

### Modified Capabilities

Nenhuma.

## Impact

- Novo `src/ci/`; `src/forge/` ganha a parte de CI.
- Baixa artefatos em `~/Downloads/ci-artifacts/`, fora do repositório.
- Usa o limite de requisições do CLI do provedor.
