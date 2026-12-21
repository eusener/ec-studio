---
change: openspec-panel-parity
created: 2026-12-21
depends_on: [native-panel-foundation]
issues: []
alerts: []
---

# Intent: Aba Specs e skills iguais às do Claude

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

A aba Specs do OpenCode mostra as changes e age sobre elas, mas ficou para trás: não lê `issues` e `alerts` do INTENT.md, não acompanha edições do Helix para reconciliar, não distingue todas as falhas do CLI, e usa skills com os nomes antigos e textos desatualizados.

## Objetivo

Conduzir uma change do OpenSpec pelo painel do OpenCode com os mesmos recursos e as mesmas skills do Claude.

## Fora de escopo

- Sub-aba Issues, que é da change `forge-issues`.
- Mudar o CLI do OpenSpec.
- Vídeo de lançamento e capturas animadas.
- Qualquer alteração no `ec-studio-claude`.

## Critérios de sucesso

- As quatro sub-abas Changes, Detalhe, Docs e Deps têm os recursos da referência.
- Uma change criada pelo OpenCode nasce com INTENT.md e passa pela revisão goldfish usando `ec-studio-*`.
- Um INTENT.md escrito pelo Claude é lido pelo OpenCode, e o contrário também.

## Premissas e restrições

- A referência é o `ec-studio-claude` 0.12.0, commit `56b6d09`, em `../ec-studio-claude`. Ele é só lido: nenhuma tarefa escreve, commita ou roda script nele.
- Alvo: OpenCode 2.5.1 ou mais novo, no Linux. As specs desta change são as da referência, adaptadas ao OpenCode; onde diferirem, vale a spec daqui.
- Commits e PRs saem só em nome do usuário, sem coautoria nem menção a IA.
- Os campos `issues` e `alerts` já são lidos e mostrados aqui, sem consultar o GitHub.
- O painel, o Workbench, o modelo de linhas e cursor, os dois toques (5 segundos), a escrita no prompt, a abertura no Helix e a regra "Só aparece o que funciona" vêm da change `native-panel-foundation`.
- "Ações da change", que enviam direto, são só executar, revisar, reconciliar, arquivar e nova change, da aba Specs (capability `agent-requests`, da change `native-panel-foundation`). Todo o resto vai ao prompt sem enviar.
- Os cenários que citam as sub-abas Issues e Segurança valem aqui para o texto das skills e das extensões. As sub-abas em si são das changes `forge-issues` e `security-alerts-tab`.
