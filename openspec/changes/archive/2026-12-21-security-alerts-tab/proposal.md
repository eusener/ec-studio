# Proposal

## Why

Um alerta sem contexto vira atualização às cegas ou é ignorado. O painel junta o alerta, a análise e a change de correção.

## What Changes

- Sub-aba Segurança com Dependabot, code scanning e secret scanning, em grupos por pacote, regra e tipo.
- Detalhe, filtro, abertura no navegador e falha por tipo.
- Pedido de change de correção no prompt, com os dados marcados como de terceiros.
- Agente `ec-studio-security`, só leitura.
- Vínculo pelo campo `alerts` do INTENT.md e resumo no rótulo e na sidebar.

## Capabilities

### New Capabilities

- `security-alerts`: alertas de segurança do GitHub, análise e pedido de correção

### Modified Capabilities

Nenhuma.

## Impact

- Novo `src/security/`; `agents/ec-studio-security.md`; o instalador já liga agentes novos.
- Usa `gh api` com o login da pessoa, que pode precisar do escopo `security_events`.
