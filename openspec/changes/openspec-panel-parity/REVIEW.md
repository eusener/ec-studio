---
change: openspec-panel-parity
---

# Revisão elephant-goldfish

## Rodada 1 · 2026-12-21

Um revisor com as três lentes.

- [x] **[bloqueante]** (INTENT, openspec-panel) A sub-aba Issues é desta change?
  - Elephant: Não. O requisito diz que ela só aparece quando existir, e a premissa explica os cenários de skill.
- [x] **[bloqueante]** (depends_on) O que já vem pronto da base?
  - Elephant: Listado nas premissas.
- [x] **[importante]** (ações) Quais ações enviam direto?
  - Elephant: As cinco da change, nomeadas nas premissas e na tarefa 2.4.
- [x] **[importante]** (D2) Qual a cadência, e a atividade fica presa depois de um travamento?
  - Elephant: 2 e 8 segundos com papéis definidos; expira em 5 minutos; limpeza em 7 dias.
- [x] **[importante]** (D3) Onde está o texto das extensões e qual é o marcador?
  - Elephant: Escrito em D3, com a troca do texto antigo.
- [x] **[importante]** (D5) E a janela entre comparar e renomear, e um link criado no meio?
  - Elephant: Risco aceito e conferência refeita; escrito em D5.
- [x] **[menor]** (tasks 4.1) A regra de busca por `ec-spec` contradiz D3.
  - Elephant: Exceções nomeadas.
- [x] **[menor]** (tasks 1.1) Quem testa OpenCode para Claude?
  - Elephant: A 1.1 lê um INTENT.md daqui com o leitor da referência.
- [x] **[menor]** (telas) Larguras, chips e 0 tarefas?
  - Elephant: Larguras nas tarefas e `sem tarefas` no requisito. As cores dos chips já estavam na spec.

## Rodada 2 · 2026-12-21

Um revisor novo, com a lente de verificação.

- [x] **[importante]** (ações) A spec não diz se enviam direto.
  - Elephant: Diz agora, nas ações e em `nova change`.
- [x] **[importante]** (atividade) 2 segundos, 5 minutos e 7 dias sem verificação.
  - Elephant: Prazo na spec; os três na tarefa 1.3.
- [x] **[importante]** (tasks 4.1) Apagar `ec-spec-*` e o instalador citar `ec-spec` se contradizem?
  - Elephant: Não. Apagam-se as pastas do repositório; o instalador, da base, precisa do nome para remover links antigos. A 4.1 confere que ele troca os links.
- [x] **[menor]** (larguras) A spec não cita largura.
  - Elephant: Fica nas tarefas de propósito: é teste de tela, não comportamento.
- [x] **[menor]** (Issues) Como se sabe que ela existe?
  - Elephant: Quem a implementa a registra; texto ajustado.
