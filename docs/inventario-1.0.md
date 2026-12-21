# Inventário da versão 1.0.0

Tudo o que o ec-studio 1.0.0 faz, por aba, para conferir que nada se perde na 2.0.0. A coluna "Onde ficou" diz o lugar de cada um na 2.0.0; "igual" quer dizer a mesma tecla e o mesmo lugar.

Percorrido no OpenCode 2.6.4, num ambiente isolado. Ficaram só com os testes automáticos: executar renomear, `--squash`, `--ff-only`, rebase e pular; apply e drop de stash; os avisos de pasta sem git, sem OpenSpec e sem CLI; e o preview de arquivo binário ou cortado.

Tecla `—` quer dizer que o recurso só tinha linha ou botão.

## Entrada, comandos e janela

| # | Recurso | Tecla ou comando na 1.0.0 | Onde ficou |
| --- | --- | --- | --- |
| G1 | Entrar no modo CODE (`ec-studio.enter`) | `<leader>0` | `<leader>j` (`ec-studio.enter`) |
| G2 | Abrir e fechar o painel (`ec-studio.toggle`) | `<leader>i`, `/ec-studio` (`/ec-sidebar`, `/ec-ide`, `/ec-spec`) | `/ec-studio`, `-`, `[-]` e `[+]`. Os nomes `/ec-sidebar`, `/ec-ide` e `/ec-spec` saíram (spec `studio-distribution`) |
| G3 | Abrir e fechar o Workbench (`ec-studio.workbench`) | `<leader>w`, `/ec-workbench`, `/ec-wb`, `Tab` e `W` em CODE | `.` no painel, `/ec-workbench`, `/ec-wb`. `Tab` e `W` saíram |
| G4 | Resumo do projeto (`ec-studio.project`, e o comando do servidor) | `/ec-projeto` | `/ec-projeto`, e o mesmo na paleta |
| G5 | Ir a uma aba pelo prompt (`ec-studio.tab.*`) | `<leader>1` a `<leader>5` | `<leader>j` e o número da aba |
| G6 | Comandos na paleta | paleta do OpenCode | Paleta |
| G7 | Linha do painel recolhido, clicável | `session.composer.top` | Linha acima do prompt |
| G8 | Modo, contagem de changes, change em execução e perguntas abertas na linha de status | `prompt.footer.status` | Linha de status |
| G9 | Atualização automática e depois de cada execução do agente | — | Igual, e também depois de cada ação |

## Cabeçalho, rodapé e ajuda

| # | Recurso | Tecla na 1.0.0 | Onde ficou |
| --- | --- | --- | --- |
| C1 | Título, versão e etiqueta de modo | — | Régua do cabeçalho |
| C2 | Botões entrar, expandir, atualizar e recolher | `r`, `-` | Régua: título (entra), `↻` e `[-]`. Expandir é `.`, também clicável no rodapé |
| C3 | Barra das 5 abas, clicável, com rótulo curto e longo | `1` a `5` | Linha das abas |
| C4 | Linha do trabalho em andamento | — | Linha acima do conteúdo |
| C5 | Rodapé com as teclas da aba e as comuns | — | Rodapé, só com as teclas que valem na linha do cursor |
| C6 | Ajuda | `0` | `0` |
| C7 | Descer, subir, topo e fim | `j` `↓`, `k` `↑`, `g` | Iguais, mais `PgDn` e `PgUp` |
| C8 | Acionar e voltar | `l` `→` `Enter`, `h` `←` `Backspace` | Iguais |
| C9 | Sair | `Esc`, `q` | `esc` vai ao prompt; `q` fecha o Workbench |
| C10 | Trocar de sub-aba na aba Specs | `[` `]` | Igual |
| C11 | No Workbench: branch com ↑↓, stashes e change atual no cabeçalho | — | À direita da linha das abas, no Workbench |

## Arquivos

| # | Recurso | Tecla na 1.0.0 | Onde ficou |
| --- | --- | --- | --- |
| A1 | Caminho da pasta atual | — | Primeira linha da aba |
| A2 | Entrar numa pasta, subir (linha `..`) | `l`, `h` | Igual |
| A3 | Ícone por tipo de arquivo | — | Igual |
| A4 | Marca de estado git no arquivo e ponto na pasta com mudança | — | Badges por arquivo, e o mais grave na pasta |
| A5 | Filtro, com `×` para limpar | `f` | Campo no painel; `×` clicável ou filtro vazio |
| A6 | Abrir no Helix | `e`, `l` | `e`; `l` no Workbench. No painel, `l` mostra o conteúdo |
| A7 | Enviar ao agente | `y`, `@` | Igual, e também pastas |
| A8 | Preview numerado no Workbench, com total de linhas, binário e corte | — | No Workbench e no painel, com limite de 1 MiB |
| A9 | Pasta vazia e filtro sem resultado | — | Igual |

## Diffs

| # | Recurso | Tecla na 1.0.0 | Onde ficou |
| --- | --- | --- | --- |
| D1 | Lista com estado, caminho e `+N -M` | — | Igual, com os não rastreados contados |
| D2 | Filtro, com `×` para limpar | `f` | Campo no painel |
| D3 | Abrir o diff no painel e voltar | `l`, `h` | Igual |
| D4 | Diff colorido no Workbench, seguindo o cursor | — | Igual |
| D5 | Abrir no Helix | `e` | Igual |
| D6 | Pedir revisão ao agente | `y`, `@` | Igual, agora no prompt sem enviar |
| D7 | Árvore limpa, filtro sem resultado, sem diferenças, fora de um repositório, git ausente | — | Igual |

## Git

| # | Recurso | Tecla na 1.0.0 | Onde ficou |
| --- | --- | --- | --- |
| R1 | Branch, `↑N ↓M` ou `local`, contagem de stashes | — | Primeira linha da aba |
| R2 | Listas "Em stage" e "Alterações", com estado e contagem | — | Igual |
| R3 | Stage e unstage de um arquivo | `l` | Igual |
| R4 | Stage e unstage de tudo | `a`, `u` | Igual |
| R5 | Descartar, com dois toques | `x` | Igual |
| R6 | Mensagem do commit: editar | `i` | Campo no painel |
| R7 | Mensagem do commit: gerar, citando a change ativa | `m` | Igual, e agora funciona (na 1.0 vinha vazia) |
| R8 | Commit; sem mensagem, gera e pede para confirmar | `c` | Igual |
| R9 | Push, com upstream criado quando falta | `s` | Igual |
| R10 | Fetch e pull | `t`, `p` | Igual |
| R11 | Stash: guardar, ou restaurar com a árvore limpa | `w` | Igual |
| R12 | Stash: `pop` e lista com pop, apply e drop | — | Botões `restaurar` e `lista` |
| R13 | Nova branch | `n` | Campo no painel; na seção Worktrees, `n` é nova worktree |
| R14 | Trocar de branch, escolhendo entre locais e remotas | `b` | Menu no painel |
| R15 | Renomear a branch atual ou outra | — | Botão `renomear` e menu de opções |
| R16 | Por branch: trocar, merge (dois toques), opções e deletar | `l` | Botões da branch |
| R17 | Opções: merge padrão, `--no-ff`, `--squash`, `--ff-only`, rebase, trocar, renomear, deletar, forçar | `v` | Menu no painel |
| R18 | Escolher a branch do merge quando o cursor não está numa | `v` | Menu no painel |
| R19 | Deletar branch (dois toques), e `-D` com nova confirmação se não mesclada | `d`, `z` | `d`; `z` ficou só para abortar e remover worktree |
| R20 | Marcas "merged" e "worktree" | — | Igual |
| R21 | Worktrees: lista, nova, remover com dois toques | `z` | Igual |
| R22 | Operação em andamento: continuar, pular, abortar (dois toques) | `o`, `z` | Igual |
| R23 | Conflito: Helix, nosso e deles (dois toques), marcar resolvido com checagem de marcadores | `l`, `e` | Botões do conflito |
| R24 | Conflito: enviar ao agente | `y`, `@` | Igual, agora no prompt sem enviar |
| R25 | Workbench: diff do arquivo do cursor e últimos commits | — | Igual |
| R26 | Helix e agente no arquivo do cursor | `e`, `y` | Igual |

## Specs

| # | Recurso | Tecla na 1.0.0 | Onde ficou |
| --- | --- | --- | --- |
| S1 | Sub-abas Changes, Detalhe, Docs e Deps | `[` `]` | Igual |
| S2 | Lista de changes: execução, bloqueio, progresso, artefatos, revisão e atividade | — | Igual |
| S3 | Filtro das changes | `f` | Campo no painel |
| S4 | Executar, com aviso e dois toques quando há dependência pendente | `x` | Igual |
| S5 | Revisar | `v` | Igual |
| S6 | Validar | `y` | Igual |
| S7 | Arquivar, com dois toques | `z` | Igual |
| S8 | Criar ou trocar para a branch da change | `b` | `b`; ao criar, um campo no painel já traz `feat/<change>` |
| S9 | Nova change | `n`, e `i` na lista | `n`, num campo do painel. `i` ficou só para editar documentos |
| S10 | Detalhe: esquema, estado, intenção, dependências, artefatos, perguntas abertas e tarefas | — | Igual |
| S11 | Abrir o arquivo de um artefato | `l` | Igual |
| S12 | Docs: lista dos arquivos e leitura colorida | `l`, `h` | Igual |
| S13 | Abrir o documento no Helix, marcando para reconciliar se mudou | `e` | Igual |
| S14 | Edição rápida, com aviso de conflito: sobrescrever, recarregar, cancelar | `i` | Campo no painel |
| S15 | Bloqueio de troca durante a edição | — | Igual |
| S16 | Reconciliar | `s` | Igual |
| S17 | Deps: entre changes, o que bloqueia, ordem sugerida, ciclo, capabilities em comum e artefatos | — | Igual |
| S18 | Sem OpenSpec na pasta, CLI ausente, `list` com erro, nenhuma change | — | Igual |

## Projeto

| # | Recurso | Tecla na 1.0.0 | Onde ficou |
| --- | --- | --- | --- |
| P1 | Nome, versão, pasta e remoto | — | Igual |
| P2 | Branch, `↑↓`, HEAD solto, contagens e árvore limpa | — | Igual |
| P3 | Último commit | — | Igual |
| P4 | Linguagens, com barra e porcentagem | — | Igual |
| P5 | Stack | — | Igual |
| P6 | Workbench: linguagens com barras e últimos commits | — | Igual |

## Janelas da 1.0.0

Janelas de texto: instrução ao agente, filtro, mensagem do commit, nova branch, renomear, nova worktree, nova change, edição de documento. Janelas de escolha: trocar branch, opções da branch, merge, deletar, stashes. Janelas de confirmação: forçar a remoção de uma branch. Janela de aviso: resumo do projeto e texto a copiar.

Com o OpenCode 2.5.1, as janelas de texto abriam vazias e as de escolha sem rótulo, porque os nomes dos campos mudaram na API (`value` e `title`).
