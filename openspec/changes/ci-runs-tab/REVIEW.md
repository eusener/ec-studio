---
change: ci-runs-tab
---

# Revisão elephant-goldfish

## Rodada 1 · 2026-12-21

Um revisor com as três lentes.

- [x] **[bloqueante]** (spec, depends_on) `git-providers` é qual change?
  - Elephant: É da referência. Trocado pela capability `github-issues`; a origem da aba Git está nas premissas.
- [x] **[bloqueante]** (spec, INTENT) O que envia direto, e o que acontece com o rascunho?
  - Elephant: Só ações da aba Specs enviam. O log substitui o rascunho com dois toques, regra de `agent-requests`.
- [x] **[importante]** (D2) Um relógio de 30 segundos e dois intervalos?
  - Elephant: Regra da batida escrita em D2.
- [x] **[importante]** (D3) O que é "sessão"?
  - Elephant: A janela do OpenCode; aviso duplo aceito.
- [x] **[importante]** (tasks) De onde vem a tabela, e quem testa segredos?
  - Elephant: D7 e tarefa 2.6.
- [x] **[importante]** (D4) Duas colunas ou navegação?
  - Elephant: As duas: navegação no painel, colunas no Workbench.
- [x] **[importante]** (spec) Upstream ausente, `=`, subgrupos e log sem teto?
  - Elephant: D6.
- [x] **[menor]** (resumo) Prioridade entre falha e em andamento?
  - Elephant: Escrita no requisito, com cenário.

## Rodada 2 · 2026-12-21

Um revisor novo, com a lente de verificação.

- [x] **[importante]** (depends_on) `github-issues` e `forge-issues` são a mesma coisa?
  - Elephant: Capability e change; premissa escrita.
- [x] **[importante]** (log) O teto de 16 MiB só está no design.
  - Elephant: No requisito, com cenário; `=` também.
- [x] **[importante]** (`y`) O que acontece com o rascunho?
  - Elephant: Dois toques, no requisito e em cenário.
- [x] **[importante]** (resumo) Casos mistos?
  - Elephant: `n` exclui cancelados e pulados nos dois casos; cenário novo.
- [x] **[menor]** (D4) Workbench sem verificação.
  - Elephant: Largura e teste na tarefa 1.3.
- [x] **[menor]** (D3) Aviso duplo não está na spec.
  - Elephant: Agora está.
