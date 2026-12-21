---
change: native-panel-foundation
created: 2026-12-21
depends_on: []
issues: []
alerts: []
---

# Intent: Base do ec-studio no painel nativo do OpenCode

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

O ec-studio do OpenCode vive em 32 colunas dentro da sidebar, com quase toda a lógica num arquivo de 2380 linhas (`src/tui.tsx`). As áreas que faltam para igualar o Claude não cabem ali. Os atalhos `<leader>w` e `<leader>i` tomam funções do OpenCode, os pedidos ao agente são enviados sem revisão, e nesta máquina o plugin nem carrega: os links em `~/.config/opencode` apontam para `claude-mods/opencode/ec-studio`, pasta que não existe mais.

## Objetivo

O ec-studio abre no painel nativo ao lado da conversa, com teclado, Workbench e pedidos ao agente iguais aos do Claude, sobre uma base onde as outras áreas encaixam.

## Fora de escopo

- Recursos novos das abas Git, Specs, Projeto e Testes: cada um tem a sua change. As abas atuais continuam com os recursos que já têm.
- Mudar o tema do OpenCode.
- macOS e Windows.
- Vídeo de lançamento e capturas animadas.
- Qualquer alteração no `ec-studio-claude`.

## Critérios de sucesso

- Num terminal de 160 colunas, o painel abre ao lado da conversa; recolhido, a sidebar mostra só o resumo.
- `<leader>j` entra no painel, `1` a `5` e `.` funcionam dentro dele, e todos os outros acordes `<leader>` voltam a ser do OpenCode.
- Nenhum recurso atual das 5 abas se perde na mudança de lugar. Trocas listadas na proposal (atalhos e diálogos que viram campos) não contam como perda.
- `y` num diff põe o pedido no prompt sem enviar. A janela de cópia é só reserva: se for o único caminho, o critério não foi cumprido.
- O instalador conserta os links quebrados, e o plugin carrega.

## Premissas e restrições

- A referência é o `ec-studio-claude` 0.12.0, commit `56b6d09`, em `../ec-studio-claude`. Ele é só lido: nenhuma tarefa escreve, commita ou roda script nele.
- Alvo: OpenCode 2.5.1 ou mais novo, no Linux. As specs desta change são as da referência, adaptadas ao OpenCode; onde diferirem, vale a spec daqui.
- Commits e PRs saem só em nome do usuário, sem coautoria nem menção a IA.
- A árvore de trabalho tem mudanças não commitadas em `src/index.ts`, `src/tui.tsx` e `types/opencode.d.ts` (adaptação à API 2.5). Elas são a base desta change e não podem ser descartadas.
- O painel lateral só existe dentro de uma sessão. Na tela inicial vale o Workbench.
- Dos extras escolhidos, só o tema do Omarchy fica aqui; scripts de publicação e manual técnico são da change `release-and-own-manual`.
- As teclas das abas Git e Specs citadas aqui são as que a versão 1.0.0 já tem. As novas entram com a change de cada aba.
- As skills e o agente são renomeados na change `openspec-panel-parity`; até lá o instalador liga os nomes que existem no repositório.
- O limite de 144 colunas vem da referência: 46 do painel e o resto para a conversa.
