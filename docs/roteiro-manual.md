# Roteiro manual

O que os testes automáticos não alcançam: o foco, os painéis e os atalhos do OpenCode de verdade. Cada passo se faz num OpenCode com o ec-studio instalado, num repositório git com mudanças e uma change do OpenSpec.

"Conferido" é o que foi visto no OpenCode 2.5.1, num ambiente isolado (tmux, HOME próprio). "Com o usuário" é preenchido na conferência em conjunto.

| # | Passo | Esperado | Conferido | Com o usuário |
| --- | --- | --- | --- | --- |
| 1 | Abrir uma sessão num terminal de 160 colunas ou mais | O painel abre ao lado, e o que se digita vai ao prompt | sim, em 170 colunas | ok, no 2.6.4 |
| 2 | Abrir uma sessão num terminal de 120 colunas | O painel não abre; a linha `ec-studio [+] ^x j abre` aparece sobre o prompt | sim | ok, no 2.6.4 |
| 3 | `<leader>j`, `3`, `j`, `esc` | Entra no painel, vai à aba Git, desce, e o teclado volta ao prompt | sim | ok, no 2.6.4 |
| 4 | Na aba Git, `i`, digitar um texto com `z` e `1`, `esc`, `<leader>j` | As letras entram no campo; o texto continua lá na volta | sim | ok, no 2.6.4 |
| 5 | `.` no painel, depois `esc` | O Workbench ocupa a janela, e a sessão volta com o painel na mesma aba | sim, com `.` e `y` | ok, no 2.6.4 |
| 6 | No Workbench, `y` num arquivo | A conversa volta à tela com `@arquivo` no prompt, sem enviar | sim | ok, no 2.6.4 |
| 7 | Terminal com menos de 108 colunas: `<leader>j`, depois `.` | O painel usa a tela toda; `.` fecha e a conversa volta | sim, em 95 colunas | ok, no 2.6.4 |
| 8 | Arrastar a borda do painel | As linhas se ajustam, sem quebrar | | ok, no 2.6.4 |
| 9 | Abrir o diff do OpenCode e trocar de sessão | O OpenCode fecha o diff sozinho; o ec-studio só abre na sessão nova | sim | ok, no 2.6.4 |
| 10 | Com o diff aberto por cima, `<leader>j` | O ec-studio volta na mesma aba e cursor | sim, com o acorde depois do diff | ok, no 2.6.4 |
| 11 | Abrir o terminal embutido (`<leader>t`) e trocar de sessão | O ec-studio não toma o lugar do terminal | sim | ok, no 2.6.4 |
| 12 | `<leader>w`, `<leader>i` e `<leader>1` no prompt | O OpenCode faz o de sempre, e o ec-studio não reage | só `<leader>w`: fechou a aba da sessão | ok, no 2.6.4 |
| 13 | Recolher com `-`, sair do OpenCode, abrir de novo na mesma sessão | O painel continua recolhido | sim | ok, no 2.6.4 |
| 14 | Clicar em `[-]`, no `[+]`, numa aba e numa linha do resumo da sidebar | Cada clique faz o mesmo que a tecla | sim, menos a linha da sidebar | ok, no 2.6.4 |
| 15 | Opção `enterKey` com `<leader>k` | `<leader>k` entra, e os textos mostram `^x k` | sim | |
| 16 | `m` na aba Git com um arquivo em stage e um modelo configurado | A mensagem gerada aparece no campo | | ok, no 2.6.4 |
| 17 | `e` num arquivo, fora do herdr e dentro dele | O Helix abre no terminal padrão; no herdr, num pane em zoom que fecha com ele | | ok, no 2.6.4 |
| 18 | Trocar o tema do Omarchy com o OpenCode no tema `system` | O painel muda de cores em até 2 segundos | | ok, no 2.6.4 |
| 19 | `x` numa change, na tela inicial | Uma sessão nova abre com o pedido enviado | | ok, no 2.6.4 |
| 20 | `/ec-projeto` | O resumo do projeto aparece no chat | | ok, no 2.6.4 |
