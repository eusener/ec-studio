# git-worktrees Specification

## Purpose

Gestão das worktrees do repositório dentro da aba Git do ec-studio: ver, criar e remover worktrees ligadas a branches sem sair do painel.

## Requirements

### Requirement: Lista de worktrees
A aba Git SHALL ter uma seção Worktrees que lista cada worktree com o caminho compacto, o branch e se está limpa ou suja. A principal e a da sessão atual vêm marcadas.

#### Scenario: Duas worktrees
- **WHEN** o repositório tem a principal e `../app-feat-x` no branch `feat/x`
- **THEN** a seção lista as duas, com a principal marcada

### Requirement: Criar worktree
A tecla `n` com o cursor na seção Worktrees, ou o clique em `nova worktree`, SHALL abrir um campo para o nome do branch. Enter cria uma worktree ao lado da pasta do repositório principal, com o nome `<repositório>-<branch>` e cada `/` do branch trocada por `-`, num branch novo ou no branch existente com esse nome.

#### Scenario: Branch novo
- **WHEN** a pessoa digita `feat/y` e tecla Enter
- **THEN** uma worktree é criada no branch novo `feat/y` e aparece na lista

#### Scenario: Destino ou branch ocupados
- **WHEN** a pasta de destino já existe, o nome do branch é inválido ou o branch está em uso noutra worktree
- **THEN** nada é criado, o campo guarda o texto e um aviso diz a causa

### Requirement: Remover worktree
A tecla `z` numa worktree SHALL removê-la com dois toques. A principal e a da sessão atual MUST NOT ser removidas. Uma worktree suja (com mudanças ou arquivos não rastreados) pede um segundo par de toques (`forçar?`), que descarta essas mudanças. O branch nunca é apagado junto.

#### Scenario: Tentar remover a principal
- **WHEN** a pessoa tecla `z` na worktree principal
- **THEN** o painel avisa que a principal não se remove

#### Scenario: Remover uma suja
- **WHEN** a pessoa confirma `z` numa worktree com um arquivo não rastreado e depois confirma `forçar?`
- **THEN** a pasta é removida, e o branch continua na lista de branches

### Requirement: Lista vazia
Sem worktrees além da principal, a seção SHALL dizer isso e mostrar `n nova worktree`.

#### Scenario: Só a principal
- **WHEN** o repositório não tem worktrees extras
- **THEN** a seção mostra `nenhuma worktree além da principal · n nova worktree`
