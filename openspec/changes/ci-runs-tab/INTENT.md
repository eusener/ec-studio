---
change: ci-runs-tab
created: 2026-12-21
depends_on: [forge-issues]
issues: []
alerts: []
---

# Intent: Sub-aba CI na aba Git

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

Depois do push, quem usa o OpenCode precisa sair para o navegador para saber se o CI passou, ler o log e levar a falha ao agente.

## Objetivo

Acompanhar e controlar o CI do commit pelo painel do OpenCode, como no Claude.

## Fora de escopo

- Ler, listar ou mudar secrets e variáveis.
- Editar arquivos de workflow.
- Vídeo de lançamento e capturas animadas.
- Qualquer alteração no `ec-studio-claude`.

## Critérios de sucesso

- Os cenários de `ci-runs` passam com respostas gravadas dos três provedores.
- No GitHub, ler um run, ver o log e mandá-lo ao prompt funcionam num repositório real.
- Um run acompanhado avisa ao terminar, mesmo com o painel recolhido.

## Premissas e restrições

- A referência é o `ec-studio-claude` 0.12.0, commit `56b6d09`, em `../ec-studio-claude`. Ele é só lido: nenhuma tarefa escreve, commita ou roda script nele.
- Alvo: OpenCode 2.5.1 ou mais novo, no Linux. As specs desta change são as da referência, adaptadas ao OpenCode; onde diferirem, vale a spec daqui.
- Commits e PRs saem só em nome do usuário, sem coautoria nem menção a IA.
- GitLab e Gitea/Forgejo são validados só com respostas gravadas.
- O painel, o Workbench, o modelo de linhas e cursor, os dois toques (5 segundos), a escrita no prompt, a abertura no Helix e a regra "Só aparece o que funciona" vêm da change `native-panel-foundation`.
- "Ações da change", que enviam direto, são só executar, revisar, reconciliar, arquivar e nova change, da aba Specs (capability `agent-requests`, da change `native-panel-foundation`). Todo o resto vai ao prompt sem enviar. Rodar de novo, cancelar e disparar vão ao CLI do provedor, não ao agente.
- A aba Git e as suas sub-abas vêm da change `git-tab-parity`, por meio de `forge-issues`.
- "Sessão", no acompanhamento, é a janela do OpenCode aberta.
- A `native-panel-foundation` é dependência indireta, pelas changes de `depends_on`. `github-issues` é o nome da capability; a change que a cria é `forge-issues`.
