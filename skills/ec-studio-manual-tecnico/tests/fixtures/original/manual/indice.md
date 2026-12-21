---
description: "Manual técnico: regenera o index.html a partir dos resumos e valida o manual"
allowed-tools: Bash(python3 .claude/skills/manual-tecnico/scripts/manual.py:*)
---

Use a skill `manual-tecnico`, **Fluxo 3 — Só o índice**.

```bash
python3 .claude/skills/manual-tecnico/scripts/manual.py indice
python3 .claude/skills/manual-tecnico/scripts/manual.py validar
```

Informe a contagem de problemas por urgência e os erros e avisos da validação. Se a validação acusar um possível segredo, remova o valor do arquivo indicado antes de qualquer outra coisa e rode de novo.
