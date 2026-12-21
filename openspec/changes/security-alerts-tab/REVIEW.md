---
change: security-alerts-tab
---

# Revisão elephant-goldfish

## Rodada 1 · 2026-12-21

Um revisor com as três lentes.

- [x] **[bloqueante]** (depends_on) `git-providers`, e as demais dependências?
  - Elephant: Trocado pela capability; a cadeia está nas premissas.
- [x] **[bloqueante]** (tasks) Quem cria as fixtures, e elas nascem sem o segredo?
  - Elephant: Vêm da referência, gravadas já com o filtro. D5.
- [x] **[importante]** (D1) O filtro vale para os locais?
  - Elephant: Sim, com lista de campos própria. D6.
- [x] **[importante]** (D2) Como separar as causas, e qual o limite?
  - Elephant: D6: HTTP, depois texto, 60 segundos.
- [x] **[importante]** (D3) Como garantir que o agente não usa outras ferramentas?
  - Elephant: Negar tudo por padrão, com teste. D9 também diz o que não é garantido.
- [x] **[importante]** (`n`) Quantas chamadas num grupo grande?
  - Elephant: No máximo 20, 5 por vez. D7.
- [x] **[menor]** (resumo) Desatualizados e releitura?
  - Elephant: D8.
- [x] **[menor]** (detalhe) Textos longos?
  - Elephant: D8.

## Rodada 2 · 2026-12-21

Um revisor novo, com a lente de verificação.

- [x] **[importante]** (tasks) Escape, filtro e provedores sem tarefa.
  - Elephant: Na 2.1. O `check-scenarios.mjs`, criado na base e rodado no fim da change, exige teste ou passo manual para cada cenário.
- [x] **[importante]** (depends_on) A base não está declarada, e o nome diverge.
  - Elephant: Premissa sobre dependência indireta e sobre capability e change.
- [x] **[importante]** (segredo) O teste cobre os locais e o log?
  - Elephant: Sim, a 1.2 agora procura o valor em tudo o que o plugin grava.
- [x] **[importante]** (D6) Como separar os 403?
  - Elephant: Ordem e textos exatos em D6. A menção a cabeçalhos saiu, porque a referência não os usa.
- [x] **[importante]** (D3) Quais ferramentas, e a verificação é manual?
  - Elephant: `read`, `glob` e `grep`; teste automático e passo no roteiro.
- [x] **[menor]** (D7) E os alertas depois do vigésimo?
  - Elephant: Não entram no bloco nem têm locais lidos; o pedido diz quantos ficaram de fora.
- [x] **[menor]** (tasks 3.2) E sem repositório adequado?
  - Elephant: Registra e avisa; os testes seguram a garantia.
