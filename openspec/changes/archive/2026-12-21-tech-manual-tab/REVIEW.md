---
change: tech-manual-tab
---

# Revisão elephant-goldfish

## Rodada 1 · 2026-12-21

Um revisor com as três lentes.

- [x] **[bloqueante]** (depends_on) Quem define a sub-aba Issues e o "de hoje"?
  - Elephant: Capability `github-issues`, criada por `forge-issues`. Os textos citam as regras pelo nome.
- [x] **[bloqueante]** (D1) `ORIGEM.md` vem de uma change não declarada.
  - Elephant: `test-management-tab` entrou no `depends_on`.
- [x] **[importante]** (tech-manual) Como provar a igualdade com o script original?
  - Elephant: Com as fixtures copiadas. D8.
- [x] **[importante]** (skill) Como achar o script, e quando não há subagentes?
  - Elephant: D7 e D2.
- [x] **[importante]** (tasks 2.1) Requisitos de atualização sem verificação.
  - Elephant: A 2.1 os lista.
- [x] **[importante]** (identidade) Qual é o formato exato da marca?
  - Elephant: D4, com teste contra a referência.
- [x] **[importante]** (lote) Prazos e a "busca do título"?
  - Elephant: D6.
- [x] **[menor]** (git num lugar só) Quem muda a linha de status?
  - Elephant: Esta change. D9 registra a diferença da sidebar.

## Rodada 2 · 2026-12-21

Um revisor novo, com a lente de verificação.

- [x] **[importante]** (tasks 2.x) Muitos cenários sem tarefa.
  - Elephant: O `check-scenarios.mjs`, criado na base e rodado no fim da change, exige teste ou passo manual para cada cenário.
- [x] **[importante]** (tech-manual) O que é novo e o que é cópia?
  - Elephant: O script já faz tudo isso na 0.12.0; escrito em D1.
- [x] **[importante]** (tasks 4.2) E o sentido OpenCode para Claude?
  - Elephant: A 4.2 valida com o script da referência.
- [x] **[importante]** (lote) O que é a "busca do título"?
  - Elephant: Descrita no próprio cenário, com o nome do requisito.
- [x] **[importante]** (D7, D2) De onde vêm o caminho da skill e os subagentes?
  - Elephant: O caminho foi confirmado no binário. O uso de subagentes é conferido no roteiro manual.
- [x] **[menor]** (tasks 1.2) Quem confere as citações ao corePlatform?
  - Elephant: A 1.2.
- [x] **[menor]** (lote) Recarga e retomada?
  - Elephant: Na 3.3; rótulos e GitLab, pelo conferidor de cenários.
- [x] **[menor]** (python3) Versão antiga?
  - Elephant: Mesma mensagem, com a versão mínima.
