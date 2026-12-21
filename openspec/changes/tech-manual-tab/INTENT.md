---
change: tech-manual-tab
created: 2026-12-21
depends_on: [forge-issues, test-management-tab]
issues: []
alerts: []
---

# Intent: Aba Projeto completa com o Manual Técnico

## Pedido original

> acesse somente como leitura @../ec-studio-claude/ e implemente todas as melhorias na versao para o opencode recursos quero 1 para 1 , interface construa a melhor possivel para o opencode , me entreviste para clarificar

Respostas da entrevista (2026-12-21):

- Interface: painel nativo do OpenCode ao lado da conversa, com Workbench em tela cheia, e a sidebar só com um resumo.
- Divisão: várias changes em ordem, uma por área, ligadas por `depends_on`.
- Pedidos ao agente: postos no prompt sem enviar, como no Claude; as ações da change enviam direto.
- Nomes: skills e agentes `ec-studio-*`, sem manter os `ec-spec-*`.
- Atalhos: no prompt, só `<leader>j`, que entra no painel; dentro dele, as mesmas teclas do Claude (`0` a `6`, `.`). Os acordes `<leader><dígito>`, `<leader>w` e `<leader>i` ficam com o OpenCode (decisão de 2026-12-21, depois do protótipo).
- Extras: scripts de publicação, manual técnico do projeto e tema do Omarchy. O vídeo de lançamento ficou de fora.
- GitLab e Gitea/Forgejo: testes com respostas gravadas; só o GitHub é testado de verdade.

## Problema

A aba Projeto do OpenCode só mostra o resumo. Não há a skill do manual técnico, a sub-aba que mostra o que está desatualizado, nem a criação de issues a partir dos problemas do manual.

## Objetivo

Criar, acompanhar e atualizar o Manual Técnico pelo OpenCode, e transformar os problemas dele em issues sem duplicar.

## Fora de escopo

- Criar o manual deste repositório, que é da change `release-and-own-manual`.
- Mudar o formato do manual.
- Vídeo de lançamento e capturas animadas.
- Qualquer alteração no `ec-studio-claude`.

## Critérios de sucesso

- Um manual criado no Claude abre, atualiza e valida no OpenCode, e o contrário.
- Os cenários de `tech-manual`, `project-overview` e `manual-problem-issues` passam.
- A criação em lote para no primeiro erro e pode ser retomada sem duplicar.

## Premissas e restrições

- A referência é o `ec-studio-claude` 0.12.0, commit `56b6d09`, em `../ec-studio-claude`. Ele é só lido: nenhuma tarefa escreve, commita ou roda script nele.
- Alvo: OpenCode 2.5.1 ou mais novo, no Linux. As specs desta change são as da referência, adaptadas ao OpenCode; onde diferirem, vale a spec daqui.
- Commits e PRs saem só em nome do usuário, sem coautoria nem menção a IA.
- O painel, o Workbench, o modelo de linhas e cursor, os dois toques (5 segundos), a escrita no prompt, a abertura no Helix e a regra "Só aparece o que funciona" vêm da change `native-panel-foundation`.
- "Ações da change", que enviam direto, são só executar, revisar, reconciliar, arquivar e nova change, da aba Specs (capability `agent-requests`, da change `native-panel-foundation`). Todo o resto vai ao prompt sem enviar.
- A sub-aba Issues, o campo da nova issue e a proteção contra duplicata são da capability `github-issues`, criada pela change `forge-issues`.
- A change `test-management-tab` cria o `skills/ORIGEM.md` e o teste de origem que esta usa.
