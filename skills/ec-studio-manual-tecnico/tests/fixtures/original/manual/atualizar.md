---
description: "Manual técnico: atualiza módulos com subagentes, revisa o consolidado e regenera o índice"
argument-hint: "<NN...> | alterados | todos   (padrão: alterados)"
---

Use a skill `manual-tecnico`, **Fluxo 2 — Atualizar módulos**, com o argumento: `$ARGUMENTS` (vazio = `alterados`).

Resumo do fluxo (os detalhes estão na skill):
1. Defina os módulos. `alterados` = os marcados como DESATUALIZADO por `manual.py status`. Se o argumento estiver vazio e houver mais de 4, confirme comigo antes.
2. Para cada módulo, rode `python3 .claude/skills/manual-tecnico/scripts/manual.py prompt NN` e dispare um subagente `general-purpose` em background com a saída inteira. Dispare todos na mesma mensagem.
3. Ao final de cada um, rode `manual.py validar NN`.
4. Revise `manual_tecnico/dados/consolidado.html` (críticos distintos, erros sistêmicos, plano) seguindo `references/consolidado.md`.
5. Rode `manual.py marcar <NN...>`, depois `manual.py indice` e `manual.py validar`.
6. Relate: os módulos atualizados, os críticos novos e os corrigidos, e a contagem de problemas antes e depois.

Nunca execute comandos contra o banco para verificar algo do manual.
