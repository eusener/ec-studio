---
change: release-and-own-manual
created: 2026-12-21
depends_on: [native-panel-foundation, openspec-panel-parity, git-tab-parity, forge-issues, ci-runs-tab, security-alerts-tab, test-management-tab, tech-manual-tab]
issues: []
alerts: []
---

# Intent: Publicação e manual do próprio ec-studio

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

O ec-studio do OpenCode não tem script de publicação nem de atualização, nada confere se o README acompanha o painel, e o projeto não tem manual técnico.

## Objetivo

Publicar e atualizar o ec-studio do OpenCode com um comando, com a documentação conferida e um manual técnico próprio.

## Fora de escopo

- Publicar no npm.
- Publicar uma release sem autorização do usuário na hora.
- Vídeo de lançamento e capturas animadas.
- Qualquer alteração no `ec-studio-claude`.

## Critérios de sucesso

- `scripts/release.sh` publica uma versão com tag e página, e recusa quando algo falha.
- `scripts/update.sh` leva outra máquina à última versão.
- O manual do projeto valida sem erro e aparece atualizado na sub-aba Manual.
- Uma conferência final compara cada tecla da referência com a daqui.

## Premissas e restrições

- A referência é o `ec-studio-claude` 0.12.0, commit `56b6d09`, em `../ec-studio-claude`. Ele é só lido: nenhuma tarefa escreve, commita ou roda script nele.
- Alvo: OpenCode 2.5.1 ou mais novo, no Linux. As specs desta change são as da referência, adaptadas ao OpenCode; onde diferirem, vale a spec daqui.
- Commits e PRs saem só em nome do usuário, sem coautoria nem menção a IA.
- O `origin` é `github.com/eusener/ec-studio`.
