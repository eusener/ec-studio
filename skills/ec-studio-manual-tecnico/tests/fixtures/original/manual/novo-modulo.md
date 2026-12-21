---
description: "Manual técnico: cadastra e documenta um módulo novo"
argument-hint: "<nome do módulo> [globs do escopo]"
---

Use a skill `manual-tecnico`, **Fluxo 4 — Módulo novo**, para: `$ARGUMENTS`.

1. Rode `python3 .claude/skills/manual-tecnico/scripts/manual.py cobertura --detalhe` e proponha o escopo (globs do backend e do frontend) com base no nome informado e no código sem dono. Confirme comigo o número, o título e o escopo antes de gravar.
2. Acrescente o módulo em `manual_tecnico/dados/modulos.json`, sem o campo `analisado`. Se o código já pertencia a outro módulo, mova-o para o `excluir` daquele.
3. Gere o prompt (`manual.py prompt NN`; sai em modo CRIAÇÃO) e dispare um subagente `general-purpose` com ele.
4. Ao terminar, rode `manual.py validar NN`, revise o consolidado se surgirem críticos e rode `manual.py marcar NN`, depois `manual.py indice` e `manual.py validar`.
