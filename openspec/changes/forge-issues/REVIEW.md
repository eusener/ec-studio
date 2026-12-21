---
change: forge-issues
---

# Revisão elephant-goldfish

## Rodada 1 · 2026-12-21

Um revisor com as três lentes.

- [x] **[bloqueante]** (D1, D2) De onde vem o argv esperado de cada provedor?
  - Elephant: D6: dos arquivos nomeados da referência e das próprias fixtures.
- [x] **[bloqueante]** (Equivalência) `m`, lote e rótulo do manual são desta change?
  - Elephant: Não. Saíram daqui e ficam em `tech-manual-tab`.
- [x] **[importante]** (tasks) Cenários sem tarefa.
  - Elephant: Tarefas 1.2 e 2.1 os citam. "Estado guardado da versão anterior" saiu: não há versão anterior aqui.
- [x] **[importante]** (limite de 1000) A ordem e a paginação valem nos três?
  - Elephant: A ordem é pedida no comando; valores em D7 e teste nos três.
- [x] **[importante]** (nova change) Corte em 8000, nome da skill e do bloco?
  - Elephant: D7.
- [x] **[importante]** (D4) O aviso consulta com a aba escondida?
  - Elephant: Uma consulta única por arquivamento; D8 e cenário novo.
- [x] **[menor]** (nomes) Termos e nome da capability.
  - Elephant: Premissa escrita.
- [x] **[menor]** (tasks 4.3) E sem repositório de teste?
  - Elephant: A change não é arquivada; a issue de teste fica fechada e identificada.

## Rodada 2 · 2026-12-21

Um revisor novo, com a lente de verificação.

- [x] **[importante]** (tasks 4.3) Fechar pelo aviso não é testado de verdade.
  - Elephant: A 4.3 agora arquiva uma change de teste e fecha pelo aviso.
- [x] **[importante]** (D6) Fixtures sintéticas bastam?
  - Elephant: Para os cenários, sim, conforme decidido com o usuário. O README lista o que não foi conferido num servidor real.
- [x] **[importante]** (tasks) Cenários sem tarefa.
  - Elephant: O `check-scenarios.mjs`, criado na base e rodado no fim da change, exige teste ou passo manual para cada cenário.
- [x] **[importante]** (Atualização) A consulta do aviso contradiz o requisito.
  - Elephant: O requisito cita a exceção.
- [x] **[importante]** (depends_on) Falta a base.
  - Elephant: É indireta; premissa escrita.
- [x] **[menor]** (textos) Mensagens nos outros provedores?
  - Elephant: Troca do nome do provedor e do CLI, em D7.
- [x] **[menor]** (tasks 3.2) O que é "em edição"?
  - Elephant: O rascunho da sub-aba Docs; escrito na tarefa.
