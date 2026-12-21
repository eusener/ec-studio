---
change: forge-issues
created: 2026-12-21
depends_on: [openspec-panel-parity, git-tab-parity]
issues: []
alerts: []
---

# Intent: Issues do GitHub, GitLab e Gitea na aba Specs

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

No OpenCode não há como ver as issues do projeto, criar uma change a partir delas nem fechá-las quando a change é arquivada. A versão do Claude faz isso nos três provedores.

## Objetivo

Ver, criar, comentar e fechar issues pelo painel do OpenCode, ligadas às changes, no provedor do repositório.

## Fora de escopo

- Issues a partir dos problemas do manual técnico, que são da change `tech-manual-tab`.
- Pedir ou guardar tokens: o login é o do CLI de cada provedor.
- Editar, reabrir ou atribuir issues.
- Vídeo de lançamento e capturas animadas.
- Qualquer alteração no `ec-studio-claude`.

## Critérios de sucesso

- Os cenários de `github-issues` passam com respostas gravadas dos três provedores.
- No GitHub, criar, comentar e fechar funcionam num repositório de teste real.
- Uma falha ambígua na criação nunca gera uma issue duplicada.

## Premissas e restrições

- A referência é o `ec-studio-claude` 0.12.0, commit `56b6d09`, em `../ec-studio-claude`. Ele é só lido: nenhuma tarefa escreve, commita ou roda script nele.
- Alvo: OpenCode 2.5.1 ou mais novo, no Linux. As specs desta change são as da referência, adaptadas ao OpenCode; onde diferirem, vale a spec daqui.
- Commits e PRs saem só em nome do usuário, sem coautoria nem menção a IA.
- `glab` e `tea` não estão instalados nesta máquina: GitLab e Gitea/Forgejo são validados só com respostas gravadas, e o README diz isso.
- O teste real no GitHub usa um repositório indicado pelo usuário, com autorização na hora.
- O painel, o Workbench, o modelo de linhas e cursor, os dois toques (5 segundos), a escrita no prompt, a abertura no Helix e a regra "Só aparece o que funciona" vêm da change `native-panel-foundation`.
- "Ações da change", que enviam direto, são só executar, revisar, reconciliar, arquivar e nova change, da aba Specs (capability `agent-requests`, da change `native-panel-foundation`). Todo o resto vai ao prompt sem enviar.
- Os termos da aba Specs vêm da change `openspec-panel-parity`. A capability mantém o nome `github-issues` da referência, mesmo valendo para os três provedores.
- Se o usuário não indicar um repositório de teste, a tarefa de validação real fica aberta e a change não é arquivada.
- A `native-panel-foundation` é dependência indireta, pelas changes de `depends_on`. `github-issues` é o nome da capability; a change que a cria é `forge-issues`.
