---
change: test-management-tab
---

# Revisão elephant-goldfish

## Rodada 1 · 2026-12-21

Um revisor com as três lentes.

- [x] **[bloqueante]** (D1, D3) O script aceita o hash sem ser alterado?
  - Elephant: Sim, `--hash` já existe nele. D7.
- [x] **[bloqueante]** (critérios) Como provar que o histórico serve aos dois?
  - Elephant: Teste cruzado com a cópia da referência. D8.
- [x] **[importante]** (D4) 585 ou 600 segundos, e quem grava?
  - Elephant: O script encerra aos 585; a TUI espera 600. D6.
- [x] **[importante]** (tasks) Onde ficam retenção, instáveis e cobertura?
  - Elephant: No script; a 1.1 os cita.
- [x] **[importante]** (depends_on) O que vem das outras changes, e o que envia direto?
  - Elephant: Premissas escritas; a falha vai ao prompt.
- [x] **[importante]** (detecção) Um clone pode trazer um config já aprovado?
  - Elephant: Só idêntico ao aprovado no mesmo projeto, o que é aceito. D7. A ordem dos runners está em D9.
- [x] **[menor]** (`a`) Runners sem caminho?
  - Elephant: D9.
- [x] **[menor]** (tasks 1.2) Verificação subjetiva.
  - Elephant: Lista de termos proibidos.

## Rodada 2 · 2026-12-21

Um revisor novo, com a lente de verificação.

- [x] **[importante]** (D3, D7) Onde fica o registro de aprovação, e se ele faltar?
  - Elephant: No armazenamento do plugin; faltando, nada está aprovado. Requisito e cenário novos.
- [x] **[importante]** (spec) 585 segundos ou 10 minutos?
  - Elephant: Os dois estão no requisito agora. Cenário para o script que morre sem gravar.
- [x] **[importante]** (spec) Claude junto com OpenCode, e trava órfã?
  - Elephant: A trava é do script, comum aos dois, e a de processo morto é ignorada. Dois cenários.
- [x] **[menor]** (tasks 2.1) Expiração, 20 hashes e processos filhos sem tarefa.
  - Elephant: Incluídos na 2.1.
- [x] **[menor]** (detecção) Dois marcadores juntos?
  - Elephant: Cenário com Vitest e Jest.
