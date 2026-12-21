---
description: "Manual técnico: registra um benchmark (medição antes/depois de uma change) em docs/ e o inclui no índice"
argument-hint: "<nome-da-change>"
allowed-tools: Bash(python3 .claude/skills/manual-tecnico/scripts/manual.py:*)
---

Use a skill `manual-tecnico`, **Fluxo 5 — Benchmark / documento de mudança**, para a change `$ARGUMENTS`.

Ao final:

```bash
python3 .claude/skills/manual-tecnico/scripts/manual.py indice
python3 .claude/skills/manual-tecnico/scripts/manual.py validar
```

Informe o caminho da página, os destaques e os erros e avisos da validação. Se a validação acusar um possível segredo, remova o valor do arquivo indicado antes de qualquer outra coisa e rode de novo.
