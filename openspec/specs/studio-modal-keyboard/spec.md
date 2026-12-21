# studio-modal-keyboard Specification

## Purpose

Define como a pessoa usa o ec-studio só pelo teclado, num modelo modal no estilo vim: NORMAL no prompt, CODE no painel e INSERT num campo. Também define o atalho do prompt e o mapa de teclas de cada aba.

## Requirements

### Requirement: Modos NORMAL, CODE e INSERT
O painel SHALL ter três modos:
- **NORMAL**: o teclado é do prompt, e as teclas soltas não chegam ao painel.
- **CODE**: o painel tem o foco, e as teclas do mapa agem nele. `esc` devolve o foco ao prompt (NORMAL).
- **INSERT**: um campo do painel tem o foco, e as teclas vão para o campo.

O modo vale igual na doca e no Workbench.

#### Scenario: Sair do CODE
- **WHEN** a pessoa tecla `esc` em CODE
- **THEN** o foco volta ao prompt, e a etiqueta `CODE` some da régua e da linha de status

### Requirement: Atalho do prompt
Do prompt, o único atalho do ec-studio SHALL ser `<leader>j`: abre o painel, se fechado ou recolhido, e entra no CODE, na última aba usada. Fora de uma sessão, abre o Workbench. Em CODE, os dígitos `1` a `6` trocam de aba e `.` abre o Workbench. O ec-studio MUST NOT registrar outro acorde `<leader>`, `ctrl+<dígito>` nem `alt+<dígito>`: `<leader>0` a `<leader>9`, `<leader>w` e `<leader>i` são do OpenCode. A pessoa pode trocar o atalho pela opção `enterKey` do plugin, e os textos do painel mostram o que estiver valendo.

#### Scenario: Entrar no painel
- **WHEN** o painel está recolhido na aba Git e a pessoa tecla `<leader>j` no prompt
- **THEN** o painel abre na aba Git, em CODE

#### Scenario: Ir a uma aba
- **WHEN** a pessoa tecla `<leader>j` e depois `4`
- **THEN** o painel mostra a aba Specs, em CODE

#### Scenario: Atalhos do OpenCode preservados
- **WHEN** a pessoa tecla `<leader>w` ou `<leader>1` com o ec-studio instalado
- **THEN** o OpenCode faz o que faria sem ele, e o ec-studio não reage

#### Scenario: Atalho trocado
- **WHEN** a opção `enterKey` do plugin é outra tecla
- **THEN** essa tecla entra no painel, e o rodapé e a ajuda a mostram

### Requirement: Teclas comuns em CODE
Em CODE, em todas as abas, SHALL valer:

| Tecla | Faz |
| --- | --- |
| `j` / `k` | desce / sobe o cursor, dando a volta nas pontas |
| `l` ou Enter | aciona a linha |
| `h` ou Backspace | volta um nível |
| `g` | alterna entre a primeira e a última linha |
| `1`–`6` | troca de aba |
| `[` / `]` | troca de sub-aba, nas abas que têm sub-abas |
| `0` | ajuda |
| `-` | recolhe |
| `r` | atualiza |
| `.` | Workbench |
| PgDn / PgUp | rola o texto do detalhe, ou a lista na doca |

#### Scenario: Volta nas pontas
- **WHEN** o cursor está na última linha e a pessoa tecla `j`
- **THEN** o cursor vai para a primeira linha

### Requirement: Teclas das abas Arquivos e Diffs
Em CODE, nas abas Arquivos e Diffs, SHALL valer `f` filtro, `e` Helix e `y` ou `@` envia ao agente. Uma tecla que não age na aba atual MUST NOT fazer nada, ir ao prompt ou tirar o painel do CODE.

#### Scenario: Tecla sem efeito na aba
- **WHEN** a pessoa tecla `w` em CODE na aba Projeto
- **THEN** nada acontece, e o painel continua em CODE

### Requirement: Teclas de stage, commit e sincronização na aba Git
Em CODE, na aba Git, SHALL valer `a` stage de tudo, `u` unstage de tudo, `i` campo da mensagem, `m` gera a mensagem, `c` commit, `s` push, `t` fetch, `p` pull e `w` stash.

#### Scenario: Gerar mensagem
- **WHEN** a pessoa tecla `m` na aba Git com arquivos em stage
- **THEN** a mensagem gerada aparece no campo de commit

### Requirement: Teclas de branches, worktrees e operações na aba Git
Em CODE, na aba Git, SHALL valer `n` nova branch (ou nova worktree, com o cursor na seção Worktrees), `b` trocar branch, `v` merge/rebase, `d` deletar branch, `x` descartar, `o` continuar, `z` abortar ou remover, `e` Helix e `y`/`@` agente.

#### Scenario: Nova worktree
- **WHEN** a pessoa tecla `n` na aba Git com o cursor numa linha da seção Worktrees
- **THEN** abre o campo da nova worktree; com o cursor fora dela, `n` abre o campo do novo branch

### Requirement: Teclas da aba Specs
Em CODE, na aba Specs, SHALL valer `x` executar, `v` revisar, `y` validar, `z` arquivar, `b` branch da change, `n` nova change, `s` reconciliar, `f` filtro, `e` Helix e `i` editar.

#### Scenario: Validar pela tecla
- **WHEN** a pessoa tecla `y` na aba Specs com uma change selecionada
- **THEN** o painel valida a change e mostra o resultado, e nada vai para o prompt

### Requirement: Confirmação de dois toques
As ações destrutivas ou que escrevem fora da máquina SHALL exigir um segundo toque da mesma tecla. O primeiro troca o rótulo para `<ação>? <tecla> de novo`. Qualquer outra tecla, ou 5 segundos sem toque, cancela. A lista das ações está nos cenários e nas specs de cada aba.

#### Scenario: Ações com dois toques
- **WHEN** a pessoa aciona descartar (`x`), abortar, remover worktree ou arquivar (`z`), deletar branch (`d`), executar com dependência pendente (`x`), ou merge, `nosso` e `deles` pelo cursor (`l`)
- **THEN** o primeiro toque só troca o rótulo, e só o segundo executa

#### Scenario: Confirmação cancelada
- **WHEN** a pessoa tecla `d` numa branch e depois `j`
- **THEN** a branch não é deletada, e o rótulo volta ao normal

### Requirement: Campos de texto em INSERT
Num campo de texto, as teclas SHALL ir para o campo, e nenhuma tecla do mapa MUST agir. Os campos são: mensagem de commit, nova branch, renomear branch, nova worktree, nova change, filtro, edição rápida e os campos que cada aba definir. Enter confirma e volta ao CODE. `esc` vai ao prompt sem perder o texto.

#### Scenario: Letra no campo
- **WHEN** a pessoa digita `z` no campo da mensagem de commit
- **THEN** o `z` entra no texto, e nada é abortado

### Requirement: Ajuda
A tecla `0` em CODE SHALL abrir, no lugar da aba, a lista agrupada de todas as teclas: comuns, da aba e sub-aba atuais, e de entrada pelo prompt. `0` de novo ou `esc` fecha a ajuda e volta ao estado anterior.

#### Scenario: Ajuda na aba Git
- **WHEN** a pessoa tecla `0` na aba Git
- **THEN** a ajuda lista as teclas comuns, as da aba Git e o atalho do prompt

### Requirement: Modo visível
A régua SHALL mostrar `CODE` ou `INSERT` conforme o modo, e nada em NORMAL. A linha de status SHALL mostrar `CODE · ec-studio` ou `INSERT · ec-studio`, e nada em NORMAL. O modo também é gravado em `$XDG_RUNTIME_DIR/opencode-ec-studio/<sessão>/ec-studio.mode` (em `/tmp` sem essa variável), para outros plugins lerem.

#### Scenario: INSERT na linha de status
- **WHEN** a pessoa entra no campo de filtro
- **THEN** a linha de status mostra `INSERT · ec-studio`

### Requirement: Foco do painel e modo iguais
O modo CODE SHALL valer exatamente enquanto o painel do ec-studio tem o foco do OpenCode. Entrar em CODE dá o foco ao painel. Quando o foco sai por um atalho do OpenCode ou por um clique na conversa, o modo MUST voltar a NORMAL, sem nenhuma confirmação armada.

#### Scenario: Foco devolvido por atalho do OpenCode
- **WHEN** o painel está em CODE e a pessoa usa o atalho do OpenCode que foca a conversa
- **THEN** o modo passa a NORMAL, e a letra seguinte vai para o prompt

### Requirement: Teclas da aba Testes
Em CODE, na aba Testes, SHALL valer `t` roda todos os testes, `a` roda os do arquivo do cursor, `x` roda só os que falharam na última execução, `c` roda todos com cobertura, `f` filtro, `e` Helix no arquivo do cursor, e `y` (ou `@`) envia ao agente a falha do cursor. `r` relê o histórico. `[` e `]` trocam a sub-aba, como nas abas Specs e Projeto. Em qualquer aba, a tecla `6` leva à aba Testes. Nenhuma dessas teclas pede dois toques, porque nenhuma apaga nada. A exceção é a primeira execução de um `qualidade/config.json` que o painel não gravou (spec `test-management`).

#### Scenario: t na aba Testes
- **WHEN** a pessoa tecla `t` em CODE na aba Testes, sem nenhuma execução em andamento
- **THEN** a suíte do projeto começa a rodar, sem pedir confirmação

#### Scenario: Tecla 6 no CODE
- **WHEN** a pessoa está em CODE na aba Git e tecla `6`
- **THEN** o painel passa à aba Testes e continua em CODE

#### Scenario: Teclas na ajuda
- **WHEN** a pessoa abre a ajuda (`0`) na aba Testes
- **THEN** a ajuda lista `t`, `a`, `x`, `c`, `f`, `e` e `y` como teclas da aba, e `l`, `r`, `[`, `]` e `6` nas teclas comuns, com as palavras da tabela de teclas
