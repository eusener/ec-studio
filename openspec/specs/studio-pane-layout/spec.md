# studio-pane-layout Specification

## Purpose

Define onde o ec-studio aparece no OpenCode e como distribui a informação: painel nativo ao lado da conversa, Workbench em tela cheia e resumo na sidebar. Cobre também cabeçalho, abas, rodapé, estados vazios e erros.

## Requirements

### Requirement: Painel nativo ao lado da conversa
O ec-studio SHALL abrir as suas abas no painel lateral nativo do OpenCode, ao lado da conversa, com a largura que a pessoa der a ele. Abaixo de 108 colunas, o OpenCode mostra qualquer painel em tela cheia, e o ec-studio se comporta como no Workbench. Nas specs do ec-studio, "doca" é esse painel. Fora de uma sessão, onde o OpenCode não tem painel lateral, abrir o ec-studio SHALL mostrar o Workbench.

#### Scenario: Abrir numa sessão
- **WHEN** a pessoa roda `/ec-studio` numa sessão com o painel fechado
- **THEN** o painel abre ao lado da conversa, na última aba usada, e a conversa continua visível

#### Scenario: Abrir na tela inicial
- **WHEN** a pessoa tecla `<leader>j` na tela inicial, sem sessão
- **THEN** o Workbench abre em tela cheia, e fechá-lo volta à tela inicial

#### Scenario: Redimensionar
- **WHEN** a pessoa arrasta a borda do painel
- **THEN** as linhas, a régua e o rodapé se ajustam à largura nova, sem linha quebrada: o texto que não cabe termina em `…`

### Requirement: Convivência com outros painéis
O OpenCode mostra um painel lateral por vez. O ec-studio MUST NOT tomar o lugar de outro painel aberto (diff, terminal) sem um pedido da pessoa. Quando outro painel toma o lugar do ec-studio, a aba, o cursor e os textos digitados SHALL continuar guardados.

#### Scenario: Diff do OpenCode aberto
- **WHEN** a pessoa entra numa sessão num terminal de 160 colunas e o visualizador de diff do OpenCode está à mostra nela
- **THEN** o ec-studio não abre sozinho

#### Scenario: Voltar depois do diff
- **WHEN** a pessoa abre o diff do OpenCode por cima do ec-studio e depois tecla `<leader>j`
- **THEN** o ec-studio reabre na mesma aba e no mesmo cursor

### Requirement: Resumo na sidebar
O OpenCode troca a sidebar pelo painel enquanto ele está aberto. Com o painel recolhido, a sidebar SHALL mostrar um resumo do ec-studio em no máximo 8 linhas de 32 colunas: branch com à frente/atrás, contagem de mudanças e conflitos, change em execução com o progresso, perguntas de revisão abertas e, quando essas áreas existirem, CI e alertas de segurança. O resumo MUST NOT repetir listas do painel. Uma linha sem dado não aparece, e o clique numa linha abre a aba correspondente.

#### Scenario: Repositório com mudanças
- **WHEN** a branch `main` está 2 commits à frente com 3 arquivos alterados, e a change `add-export` está em 4 de 9 tarefas
- **THEN** o resumo mostra `main ↑2`, `3 alterados` e `add-export 4/9`

#### Scenario: Clique no resumo
- **WHEN** a pessoa clica na linha da branch
- **THEN** o painel abre na aba Git

### Requirement: Só aparece o que funciona
Uma aba, sub-aba, tecla ou linha de resumo de uma área que a versão instalada não tem MUST NOT aparecer no painel, no rodapé nem na ajuda. As demais SHALL manter o número e a ordem definidos nas specs.

#### Scenario: Versão sem a aba Testes
- **WHEN** a versão instalada não tem a aba Testes e a pessoa tecla `6` em CODE
- **THEN** nada acontece, e a linha das abas vai de `1 Arq` a `5 Prj`

### Requirement: Cores do tema e acentos
O painel SHALL pintar só com as cores do tema ativo do OpenCode e três acentos: roxo para git e branch, azul para links, dependências e issues, e âmbar para revisão e avisos. Cada cor MUST ter um único papel, e nenhum estado MUST depender só da cor: há sempre um símbolo ou texto junto. Trocar o tema repinta o painel sem reabrir.

#### Scenario: Troca de tema
- **WHEN** a pessoa troca o tema do OpenCode com o painel aberto
- **THEN** o painel repinta com as cores do tema novo

#### Scenario: Tema claro
- **WHEN** o tema ativo é claro
- **THEN** o texto e os acentos têm contraste mínimo de 4,5:1 com o fundo

### Requirement: Régua do cabeçalho
O cabeçalho SHALL ocupar uma linha: `── ec-studio v<versão>` e a régua até a borda, com a versão do `package.json`. Na ponta direita ficam a etiqueta de modo (`CODE` ou `INSERT`; nada em NORMAL), o botão de atualizar e o `[-]` de recolher.

#### Scenario: Painel em CODE
- **WHEN** o painel tem o teclado
- **THEN** a régua mostra `── ec-studio v<versão> ─── CODE ↻ [-]`

### Requirement: Linha das abas
Abaixo da régua, a linha das abas SHALL mostrar rótulos curtos (`1 Arq  2 Dif  3 Git  4 Spc  5 Prj  6 Tst`) e, com 60 colunas ou mais, os longos. A aba ativa fica em destaque. Nas abas com sub-abas, uma segunda linha mostra as sub-abas, com a ativa em destaque.

#### Scenario: Painel estreito
- **WHEN** o painel tem 46 colunas
- **THEN** a linha das abas mostra os rótulos curtos, numa linha só

### Requirement: Rodapé de teclas
O rodapé SHALL ser uma régua mais uma linha de teclas, preso ao fim do painel. Em NORMAL, mostra o atalho de entrar e o das abas. Em CODE, mostra só as teclas que valem na linha do cursor, depois as comuns, e `0 ajuda` na ponta. Nenhuma célula do rodapé MUST mostrar texto da aba que rola por trás.

#### Scenario: Aba mais alta que a janela
- **WHEN** a aba Git tem mais linhas que o painel e está rolada até o fim
- **THEN** a régua e a linha de teclas aparecem inteiras, sem restos da lista

### Requirement: Lista que acompanha o cursor
Quando a lista é mais alta que o painel, a rolagem SHALL manter a linha do cursor visível. Um menu ou campo que abre embaixo de uma linha também fica visível.

#### Scenario: Descer além da janela
- **WHEN** o cursor passa da última linha visível com `j`
- **THEN** a lista rola, e a linha do cursor aparece inteira

### Requirement: Recolher o painel
O `[-]`, a tecla `-` em CODE e o `/ec-studio` com o painel aberto SHALL fechar o painel, e a conversa ganha a largura toda. Enquanto recolhido, uma linha acima do prompt mostra `── ec-studio [+] <atalho> abre`. O clique nela ou `<leader>j` reabre na mesma aba e cursor.

#### Scenario: Reabrir pela linha
- **WHEN** o painel foi recolhido na aba Git com o cursor no terceiro arquivo e a pessoa clica no `[+]`
- **THEN** o painel reabre na aba Git com o cursor no terceiro arquivo

### Requirement: Abertura automática
O painel SHALL abrir sozinho ao entrar numa sessão quando o terminal tem 144 colunas ou mais, sem tirar o foco do prompt, a menos que a pessoa o tenha recolhido naquela sessão. A escolha de recolher vale também depois de reiniciar o OpenCode.

#### Scenario: Terminal estreito
- **WHEN** a sessão abre num terminal de 120 colunas
- **THEN** o painel não abre sozinho, e a linha recolhida aparece acima do prompt

#### Scenario: Sessão recolhida
- **WHEN** a pessoa recolheu o painel numa sessão, reinicia o OpenCode e volta a ela num terminal de 160 colunas
- **THEN** o painel continua recolhido

### Requirement: Estados vazios e de erro
Quando um comando de que uma aba depende falha, a aba SHALL dizer o que falhou, a causa provável (comando ausente, ou a primeira linha do erro) e a ação sugerida. Uma lista vazia SHALL dizer por que está vazia e mostrar a tecla do próximo passo, quando houver. A falha de uma aba MUST NOT impedir as outras de funcionar.

#### Scenario: Comando ausente
- **WHEN** o `openspec` não está no PATH e a pessoa abre a aba Specs
- **THEN** a aba mostra `npm i -g @fission-ai/openspec`, e as outras abas funcionam

#### Scenario: Erro ao desenhar uma aba
- **WHEN** o desenho da aba Git falha
- **THEN** o erro aparece no lugar dela, e o cabeçalho, as outras abas e o rodapé continuam funcionando

### Requirement: Workbench em duas colunas
O Workbench SHALL abrir o ec-studio na janela inteira: à esquerda a lista da aba atual, à direita o detalhe do item do cursor. Ele abre por `/ec-workbench` (`/ec-wb`) e por `.` em CODE, e usa as mesmas abas, cursor, teclas e estado do painel. Com menos de 100 colunas, a lista fica em cima e o detalhe embaixo.

#### Scenario: Abrir na aba Diffs
- **WHEN** a pessoa está em CODE na aba Diffs com o cursor em `src/a.ts` e tecla `.`
- **THEN** o Workbench ocupa a janela, com a lista à esquerda e o diff de `src/a.ts` à direita

#### Scenario: Cursor move o detalhe
- **WHEN** no Workbench a pessoa tecla `j`
- **THEN** o cursor desce, e a coluna direita mostra o item novo

#### Scenario: Terminal estreito
- **WHEN** o Workbench abre num terminal de 90 colunas
- **THEN** a lista aparece em cima e o detalhe embaixo

### Requirement: Sair do Workbench
`q`, `esc` ou `.` no Workbench SHALL fechá-lo e voltar à tela de onde ele foi aberto, com o painel na mesma aba e no mesmo cursor.

#### Scenario: Fechar com esc
- **WHEN** a pessoa tecla `esc` no Workbench aberto de uma sessão
- **THEN** a mesma sessão volta à tela, e o painel está na mesma aba e cursor

### Requirement: Recursos por clique e teclado
Todo recurso do painel SHALL ser acessível pelo clique e pelo teclado em CODE, com o mesmo comportamento.

#### Scenario: Stash pelo clique
- **WHEN** a pessoa clica em `stash` na aba Git
- **THEN** o efeito é o mesmo de teclar `w` em CODE
