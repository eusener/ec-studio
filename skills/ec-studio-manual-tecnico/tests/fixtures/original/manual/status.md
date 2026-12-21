---
description: "Manual técnico: mostra quais módulos ficaram desatualizados e que código está sem módulo"
argument-hint: "[NN...] (opcional: restringe a módulos)"
allowed-tools: Bash(python3 .claude/skills/manual-tecnico/scripts/manual.py:*)
---

Use a skill `manual-tecnico`, **Fluxo 1 — Status**.

Rode a partir de `corePlatform/`:

```bash
python3 .claude/skills/manual-tecnico/scripts/manual.py status $ARGUMENTS --detalhe --max-arquivos 8
python3 .claude/skills/manual-tecnico/scripts/manual.py cobertura
```

Resuma em pt-BR:
- uma tabela com os módulos desatualizados, o nº de arquivos alterados e 2 ou 3 arquivos representativos de cada;
- o código de domínio sem módulo, se houver, e qual módulo deveria absorvê-lo;
- uma recomendação objetiva, por exemplo: "atualizar 05 e 06 com `/manual:atualizar 05 06`".

Não altere nenhum arquivo neste comando.
