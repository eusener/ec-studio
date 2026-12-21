---
change: security-alerts-tab
created: 2026-12-21
depends_on: [forge-issues]
issues: []
alerts: []
---

# Intent: Sub-aba Segurança na aba Git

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

Os alertas de segurança do GitHub não aparecem no OpenCode, e não há agente que analise o alcance deles no código antes de propor a correção.

## Objetivo

Ver os alertas abertos no painel do OpenCode e pedir a change de correção com análise de um agente especialista.

## Fora de escopo

- Dispensar, reabrir ou mudar alertas.
- Alertas do GitLab e do Gitea.
- Vídeo de lançamento e capturas animadas.
- Qualquer alteração no `ec-studio-claude`.

## Critérios de sucesso

- Os cenários de `security-alerts` passam com respostas gravadas.
- O painel nunca recebe do GitHub o valor de um segredo: nem na memória, nem na tela, no prompt ou num log.
- O agente de segurança não consegue editar arquivos nem rodar comandos.

## Premissas e restrições

- A referência é o `ec-studio-claude` 0.12.0, commit `56b6d09`, em `../ec-studio-claude`. Ele é só lido: nenhuma tarefa escreve, commita ou roda script nele.
- Alvo: OpenCode 2.5.1 ou mais novo, no Linux. As specs desta change são as da referência, adaptadas ao OpenCode; onde diferirem, vale a spec daqui.
- Commits e PRs saem só em nome do usuário, sem coautoria nem menção a IA.
- O painel, o Workbench, o modelo de linhas e cursor, os dois toques (5 segundos), a escrita no prompt, a abertura no Helix e a regra "Só aparece o que funciona" vêm da change `native-panel-foundation`.
- "Ações da change", que enviam direto, são só executar, revisar, reconciliar, arquivar e nova change, da aba Specs (capability `agent-requests`, da change `native-panel-foundation`). Todo o resto vai ao prompt sem enviar.
- Issues e provedor vêm de `forge-issues`, que por sua vez depende de `openspec-panel-parity` (campo `alerts`) e de `git-tab-parity` (aba Git).
- A `native-panel-foundation` é dependência indireta, pelas changes de `depends_on`. `github-issues` é o nome da capability; a change que a cria é `forge-issues`.
