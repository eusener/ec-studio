---
change: git-tab-parity
created: 2026-12-21
depends_on: [native-panel-foundation]
issues: []
alerts: []
---

# Intent: Aba Git igual à do Claude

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

A aba Git do OpenCode cobre o básico, mas faltam previsão de conflitos, resolver conflitos com o agente, cherry-pick, reverter, emendar, tags, histórico, blame, clonar, limpar branches mescladas, apagar branch remota e ajustar upstream. E a mensagem de commit cria uma sessão auxiliar que aparece na lista de sessões.

## Objetivo

Fazer pela aba Git do OpenCode tudo o que a do Claude faz, com as mesmas proteções.

## Fora de escopo

- Sub-abas CI e Segurança, que têm changes próprias.
- Clonar pelos CLIs do GitLab e do Gitea: eles usam a URL com o `git`, como na referência.
- Vídeo de lançamento e capturas animadas.
- Qualquer alteração no `ec-studio-claude`.

## Critérios de sucesso

- Todos os cenários de `git-workflow` e `git-worktrees` passam em repositórios temporários reais.
- Nenhuma ação alcança um arquivo que a pessoa não escolheu, mesmo com `*`, `?` ou `[` no nome.
- `m` gera a mensagem sem criar sessão.

## Premissas e restrições

- A referência é o `ec-studio-claude` 0.12.0, commit `56b6d09`, em `../ec-studio-claude`. Ele é só lido: nenhuma tarefa escreve, commita ou roda script nele.
- Alvo: OpenCode 2.5.1 ou mais novo, no Linux. As specs desta change são as da referência, adaptadas ao OpenCode; onde diferirem, vale a spec daqui.
- Commits e PRs saem só em nome do usuário, sem coautoria nem menção a IA.
- Exige git 2.23; a previsão de conflitos exige 2.38 e, sem ele, aparece como indisponível.
- O painel, o Workbench, o modelo de linhas e cursor, os dois toques (5 segundos), a escrita no prompt, a abertura no Helix e a regra "Só aparece o que funciona" vêm da change `native-panel-foundation`.
- "Ações da change", que enviam direto, são só executar, revisar, reconciliar, arquivar e nova change, da aba Specs (capability `agent-requests`, da change `native-panel-foundation`). Todo o resto vai ao prompt sem enviar.
- Os cenários que citam CI e Segurança são verificados nas changes `ci-runs-tab` e `security-alerts-tab`; aqui se verifica que elas não aparecem.
- "Change em execução" e o objetivo vêm da leitura do OpenSpec que a versão 1.0.0 já faz.
- "Repositórios temporários reais" vale para o git. O caminho pelo `gh` usa CLI simulado.
