# git-workflow Specification

## Purpose

Aba Git do ec-studio: o ciclo completo de versionamento sem sair do OpenCode. Cobre stage, mensagem de commit gerada por IA ciente da change do OpenSpec, commit, sincronização, stash, branches, merge, rebase, descarte, resolução de conflitos e últimos commits.

## Requirements

### Requirement: Stage e unstage
A aba Git SHALL listar os arquivos modificados em duas seções, em stage e fora do stage. `l` ou clique num arquivo alterna o stage dele. `a` põe tudo em stage, e `u` tira tudo do stage.

#### Scenario: Stage de um arquivo
- **WHEN** a pessoa tecla `l` em `src/a.ts`, que está fora do stage
- **THEN** `src/a.ts` passa à seção em stage

### Requirement: Mensagem de commit com IA ciente da change
A tecla `m` SHALL gerar uma mensagem de commit a partir do diff em stage, no padrão Conventional Commits e em pt-BR, e pô-la no campo da mensagem para revisão. Quando há uma change do OpenSpec em execução, ou uma cujo branch `feat/<change>` é o atual, o pedido MUST incluir o nome e o objetivo da change. O pedido MUST proibir citar Claude, IA, ferramentas ou coautoria, e o painel remove do resultado as linhas `Co-Authored-By:` e `Generated with`, sem mexer no resto do texto.

#### Scenario: Commit no branch da change
- **WHEN** o branch atual é `feat/add-export` e a pessoa tecla `m`
- **THEN** o campo recebe uma mensagem que reflete o diff e o objetivo da change `add-export`, sem trailer de coautoria

#### Scenario: Nada em stage
- **WHEN** a pessoa tecla `m` sem nada em stage
- **THEN** o painel avisa que não há nada em stage e não chama o modelo

#### Scenario: Texto que cita o próprio projeto
- **WHEN** a mensagem gerada diz `feat(opencode): abre o painel` e traz uma linha `Co-Authored-By:`
- **THEN** o campo recebe `feat(opencode): abre o painel`, sem a linha de coautoria

#### Scenario: Geração indisponível
- **WHEN** o OpenCode instalado não gera texto para plugins e a pessoa tecla `m`
- **THEN** um aviso diz `geração indisponível: i escreve a mensagem`, e nenhuma sessão é criada

### Requirement: Commit e sincronização
A tecla `i` SHALL ir ao campo da mensagem, onde Enter commita. Fora do campo:
- `c` commita;
- `s` faz push (com `--set-upstream` quando o branch não tem upstream);
- `t` faz fetch;
- `p` faz pull com merge, sem rebase.

Cada ação avisa o resultado, e uma falha mostra a primeira linha do erro.

#### Scenario: Push de branch novo
- **WHEN** a pessoa tecla `s` num branch sem upstream
- **THEN** o branch é publicado no `origin` com upstream configurado

### Requirement: Stash
A tecla `w` SHALL guardar as mudanças em stash, ou aplicar e remover a mais recente (`pop`) quando não há mudanças. A seção de stash SHALL listar as entradas, e por ela se aplica, faz `pop` ou descarta (dois toques) cada uma.

#### Scenario: Guardar e recuperar
- **WHEN** a pessoa tecla `w` com mudanças e depois `w` de novo com a árvore limpa
- **THEN** as mudanças vão para o stash e depois voltam

### Requirement: Branches
A aba SHALL ter uma seção de branches em que `n` cria um branch e troca para ele; `b` troca para um branch local ou remoto, criando o local que acompanha o remoto; `renomear`, na linha do branch atual, o renomeia; e `d` num branch local o deleta (dois toques) com `-d`, oferecendo `-D` com outro par de toques se o git recusar por não estar mesclado. O branch atual MUST NOT ser deletado.

#### Scenario: Branch não mesclado
- **WHEN** a pessoa confirma `d` num branch não mesclado
- **THEN** o painel avisa que o branch não está mesclado e mostra `forçar? d de novo`, que deleta com `-D`

### Requirement: Merge e rebase
A tecla `v` no branch do cursor SHALL abrir um menu com merge padrão, `--no-ff`, `--squash`, `--ff-only`, `--no-commit`, rebase do branch atual sobre ele e cherry-pick. Cada escolha de merge ou rebase pede confirmação de dois toques. Num conflito, a aba passa ao estado de operação interrompida. `--no-commit` para o merge antes do commit, deixando a operação à espera de `continuar`.

#### Scenario: Merge squash
- **WHEN** a pessoa escolhe `--squash` para `feat/x` e confirma
- **THEN** as mudanças de `feat/x` ficam em stage no branch atual, sem commit de merge

#### Scenario: Merge sem commit
- **WHEN** a pessoa escolhe `--no-commit` para `feat/x` e confirma, sem conflitos
- **THEN** a aba mostra o merge à espera de `continuar`, com as mudanças de `feat/x` em stage e nenhum commit novo

### Requirement: Descartar alteração
A tecla `x` num arquivo fora do stage SHALL descartar as mudanças dele, com dois toques. Num arquivo novo, o descarte o apaga: tanto um não rastreado (`??`) quanto um marcado com `git add -N`, que também sai do índice. O git mostra este último como ` A`, ou como ` R` quando o reconhece como a renomeação de um arquivo rastreado apagado da árvore; nesse caso só o arquivo novo é apagado, e o antigo continua listado como apagado (` D`). O descarte MUST NOT deixar com 0 byte um arquivo que tinha conteúdo, e MUST NOT tocar no que está em stage nem no índice de outros arquivos. Nos arquivos novos, a tecla do rodapé diz `apagar`, o primeiro toque mostra `apagar? x de novo` na linha e no rodapé e, depois, o aviso diz `<arquivo> apagado`; nos demais, `descartar`, `descartar? x de novo` e `<arquivo> voltou ao índice`. Se o comando do git falhar, o painel mostra o erro, não diz `apagado`, e a lista relida mostra o arquivo como ele ficou.

#### Scenario: Descarte confirmado
- **WHEN** a pessoa tecla `x` duas vezes em `a.ts` modificado
- **THEN** `a.ts` volta ao conteúdo do índice

#### Scenario: Arquivo marcado com git add -N
- **WHEN** `novo.txt` tem conteúdo, foi marcado com `git add -N` e aparece como ` A`, e a pessoa tecla `x` duas vezes nele
- **THEN** `novo.txt` é apagado e sai do índice, some da lista, e o aviso diz `novo.txt apagado`

#### Scenario: Confirmação de um arquivo novo
- **WHEN** a pessoa tecla `x` uma vez em `novo.txt` com status ` A` ou `??`
- **THEN** a linha e o rodapé mostram `apagar? x de novo` e nada é apagado ainda

#### Scenario: Não rastreado apagado
- **WHEN** a pessoa tecla `x` duas vezes em `solto.txt` com status `??`
- **THEN** `solto.txt` é apagado e o aviso diz `solto.txt apagado`

#### Scenario: Renomeação marcada com git add -N
- **WHEN** `antigo.txt`, rastreado, foi movido para `novo.txt`, que foi marcado com `git add -N` e aparece como ` R antigo.txt -> novo.txt`, e a pessoa tecla `x` duas vezes em `novo.txt`
- **THEN** `novo.txt` é apagado e sai do índice, e `antigo.txt` continua na lista como apagado (` D`)

#### Scenario: Falha ao apagar
- **WHEN** o `git rm` de um arquivo ` A` falha
- **THEN** o painel mostra o erro do git, não diz `apagado`, e o arquivo continua na lista

#### Scenario: Arquivo adicionado e depois modificado
- **WHEN** `b.ts` foi posto em stage como novo e depois modificado (`AM`), e a pessoa tecla `x` duas vezes nele
- **THEN** `b.ts` volta ao conteúdo em stage, e a entrada dele no índice não muda

### Requirement: Operação interrompida e conflitos
Durante merge, rebase, cherry-pick ou revert interrompido, a aba SHALL mostrar uma faixa com `continuar` (`o`, sem abrir editor), `pular` (só em rebase), `abortar` (`z`, dois toques) e as linhas do agente dos requisitos "Agente resolve todos os conflitos" e "Agente revisa o merge". Cada arquivo em conflito ganha `helix`, `nosso`, `deles` (dois toques), `agente` e `resolvido`. `resolvido` MUST recusar enquanto houver marcadores de conflito no arquivo.

#### Scenario: Resolver com o agente
- **WHEN** a pessoa aciona `agente` em `a.ts` em conflito
- **THEN** o prompt recebe, sem enviar, o pedido de resolver o conflito de `a.ts`, com o tipo de operação e os dois lados

#### Scenario: Marcadores restantes
- **WHEN** a pessoa aciona `resolvido` num arquivo que ainda tem `<<<<<<<`
- **THEN** o painel recusa e avisa que ainda há marcadores

### Requirement: Últimos commits
A aba SHALL mostrar os 10 últimos commits do branch atual, com hash curto, assunto e tempo relativo. Os ainda não enviados ao upstream ficam marcados. Cada commit SHALL ser uma linha acionável: `l` ou clique abre o menu do commit.

#### Scenario: Commit não enviado
- **WHEN** o branch está um commit à frente do upstream
- **THEN** o commit mais recente aparece marcado como não enviado

#### Scenario: Menu do commit
- **WHEN** a pessoa tecla `l` num commit da lista
- **THEN** o menu do commit aparece embaixo dele, com `reverter` e, só no mais recente, `emendar`

### Requirement: Sem repositório git
Sem o `git` instalado, ou fora de um repositório, a aba Git SHALL dizer a causa e o que fazer (`git init`), sem afetar as outras abas.

#### Scenario: Pasta sem git
- **WHEN** a sessão está numa pasta que não é repositório
- **THEN** a aba Git sugere `git init`

### Requirement: Apagar branch remota
`d` num branch remoto SHALL apagar o branch no remoto com dois toques, separando remoto e nome pelo maior prefixo que é um remoto de `git remote`. O rótulo armado MUST dizer o nome e o remoto.

#### Scenario: Apagar a branch remota
- **WHEN** a pessoa tecla `d` em `origin/feat/x`
- **THEN** o rótulo mostra `apagar feat/x no origin? d de novo`, e só o segundo `d` apaga `feat/x` no `origin`

#### Scenario: Recusa do remoto
- **WHEN** o remoto recusa apagar o branch (protegido, sem permissão)
- **THEN** o painel mostra a primeira linha da mensagem do git, e a lista de branches não muda

#### Scenario: Remoto com barra no nome
- **WHEN** o repositório tem o remoto `team/up` e a pessoa tecla `d` duas vezes em `team/up/feat/x`
- **THEN** o painel apaga `feat/x` no remoto `team/up`

### Requirement: Continuar o merge com a mensagem do campo
Num merge, `continuar` SHALL usar a mensagem do campo só quando ela foi escrita ou gerada enquanto o merge esperava, e então esvaziar o campo; senão, MUST usar a mensagem padrão do git e deixar o campo como estava.

#### Scenario: Continuar com a mensagem do campo
- **WHEN** um merge espera `continuar`, sem conflitos, e a pessoa escreveu `feat: junta o export` no campo depois que o merge parou
- **THEN** `continuar` cria o commit de merge com `feat: junta o export`, e o campo fica vazio

#### Scenario: Mensagem esquecida no campo
- **WHEN** o campo tinha `wip` antes de o merge começar, e a pessoa aciona `continuar` sem tocar no campo
- **THEN** o commit de merge usa a mensagem padrão do git, e `wip` continua no campo

### Requirement: Falhas das ações novas
Toda ação nova desta aba que roda o git ou o `gh` e falha SHALL mostrar a primeira linha da mensagem do comando, num aviso, e MUST deixar o estado da aba como estava antes da ação (o armado é desfeito, os campos guardam o texto).

#### Scenario: Falha de rede ao enviar uma tag
- **WHEN** a pessoa aciona `enviar` em `v1.2.0` e o push falha com `fatal: unable to access 'https://…': Could not resolve host`
- **THEN** o painel mostra `fatal: unable to access 'https://…': Could not resolve host`, e a tag continua na lista

### Requirement: Remoto de cada ação
As ações que falam com um remoto sem que a pessoa o escolha (enviar tag, o padrão do campo `upstream`) SHALL usar o remoto do upstream do branch atual; sem upstream, o `origin`; sem `origin`, o único remoto. Com vários remotos e nenhum desses, ou sem remoto, a ação MUST recusar dizendo que não há remoto definido.

#### Scenario: Repositório sem remoto
- **WHEN** o repositório não tem remoto e a pessoa aciona `enviar` numa tag
- **THEN** o painel diz que não há remoto definido e nada roda

### Requirement: Upstream sumido
Depois de cada leitura do repositório, uma branch local cujo upstream não existe mais no remoto SHALL aparecer marcada com `[gone]` na seção de branches. O fetch da tecla `t` MUST continuar podando as referências remotas apagadas.

#### Scenario: Branch apagada no remoto
- **WHEN** `feat/x` acompanha `origin/feat/x`, alguém apaga `feat/x` no remoto e a pessoa tecla `t`
- **THEN** a linha de `feat/x` passa a mostrar `[gone]`

### Requirement: Limpar branches mescladas
A ação `limpar mescladas` SHALL listar as branches locais mescladas no branch principal e as `[gone]`, cada uma com o motivo, relida a cada atualização da aba. Ficam de fora o branch atual, o principal e as que apontam para o mesmo commit do principal. Sem branch principal identificável, a ação MUST recusar dizendo isso.

#### Scenario: Branch recém-criada
- **WHEN** `feat/nova` foi criada agora a partir do `main` e ainda não tem commits
- **THEN** `feat/nova` não aparece na lista

#### Scenario: Nada a limpar
- **WHEN** a pessoa aciona `limpar mescladas` sem branches mescladas nem `[gone]`
- **THEN** o painel diz que não há branches para limpar

### Requirement: Apagar da lista de limpeza
Cada linha da lista SHALL apagar a branch em dois toques (`apagar <branch>? l de novo`) quando ela está contida no branch principal, seja qual for o branch atual; uma não contida é recusada e arma `forçar <branch> (-D)? l de novo`. `todas` SHALL apagar a lista com a mesma regra em dois toques, com o rótulo `apagar <N> branches (<nomes>)? l de novo`. Se a lista mudou entre os toques, o segundo MUST desarmar e avisar. As recusadas ficam na lista.

#### Scenario: Limpar todas
- **WHEN** `feat/a` está mesclada no `main`, `feat/b` está `[gone]` e mesclada, e a pessoa aciona `todas` duas vezes
- **THEN** `feat/a` e `feat/b` são apagadas, e o painel diz `2 apagadas`

#### Scenario: Limpeza parcial
- **WHEN** a lista tem `feat/a` (mesclada) e `feat/c` (`[gone]`, não mesclada) e a pessoa aciona `todas` duas vezes
- **THEN** `feat/a` é apagada, o painel diz `1 apagada, 1 recusada`, e `feat/c` fica na lista com `forçar? l de novo` ao ser acionada

#### Scenario: Lista mudou
- **WHEN** a pessoa arma `todas` com duas branches e, antes do segundo toque, uma terceira passa a estar mesclada
- **THEN** o segundo toque não apaga nada, avisa que a lista mudou e mostra o rótulo com as três

#### Scenario: Limpeza fora do principal
- **WHEN** o branch atual é `feat/z`, `feat/a` está mesclada no `main` mas não em `feat/z`, e a pessoa aciona `apagar feat/a` duas vezes
- **THEN** `feat/a` é apagada

### Requirement: Upstream da branch atual
A ação `upstream`, na linha do branch atual, SHALL abrir um campo com o upstream atual ou, sem upstream, `<remoto>/<branch>` com o remoto do requisito "Remoto de cada ação". Ao confirmar, um upstream que já existe no remoto passa a ser acompanhado; um que não existe é criado por push com upstream. Um remoto que não existe MUST ser recusado sem acessar a rede.

#### Scenario: Trocar o upstream
- **WHEN** a pessoa confirma `origin/release` no campo, e `origin/release` existe
- **THEN** o branch atual passa a acompanhar `origin/release`, sem push

#### Scenario: Upstream novo
- **WHEN** a pessoa confirma `origin/feat/y`, que não existe no remoto
- **THEN** o branch atual é enviado como `feat/y` no `origin` e passa a acompanhá-lo

### Requirement: Clonar repositório
A aba Git, e o estado sem repositório, SHALL ter `clonar`: um campo para URL (`https://`, `ssh://` ou `git@host:caminho`) ou `dono/repo`. O clone vai para uma pasta nova, com o nome do repositório, ao lado do repositório principal (numa worktree, o principal; sem repositório, na pasta da sessão). Com `gh` e alvo do GitHub, usa o `gh`; senão, o `git`. Ao terminar, mostra o caminho.

#### Scenario: Clone pelo nome curto
- **WHEN** o repositório atual é `~/p/app`, o `gh` está instalado e a pessoa confirma `acme/lib`
- **THEN** `acme/lib` é clonado em `~/p/lib` e o painel mostra `~/p/lib`

#### Scenario: Pasta já existe
- **WHEN** a pasta de destino já existe
- **THEN** o painel recusa, diz o caminho, e nada é clonado

#### Scenario: Nome curto sem gh
- **WHEN** o `gh` não está instalado e a pessoa confirma `acme/lib`
- **THEN** o painel diz que `dono/repo` precisa do `gh` e pede uma URL

#### Scenario: Alvo recusado
- **WHEN** a pessoa confirma `--upload-pack=touch x`, `ext::sh -c x` ou uma URL cujo nome final é `..`
- **THEN** o painel recusa o alvo, e nenhum comando roda

### Requirement: Prever conflitos do merge
Ao abrir o menu do `v` num branch, a aba SHALL prever o merge desse branch no atual sem mudar a árvore de trabalho, o índice, o HEAD nem as refs (objetos soltos no banco são permitidos), e mostrar no menu os arquivos que vão conflitar ou que não há conflitos previstos, rotulando a previsão como do merge. Enquanto roda, o menu mostra `prevendo…`; um git sem suporte, ou 20 s sem resposta, MUST mostrar que a previsão não está disponível, sem impedir as escolhas.

#### Scenario: Conflitos previstos
- **WHEN** `feat/x` e o branch atual mudam as mesmas linhas de `a.ts` e a pessoa tecla `v` em `feat/x`
- **THEN** o menu mostra `a.ts` como conflito previsto, e o status, o índice, o HEAD e as refs continuam iguais

#### Scenario: Sem conflitos
- **WHEN** o merge de `feat/x` não tem conflitos
- **THEN** o menu diz `sem conflitos previstos`

#### Scenario: Git sem merge-tree
- **WHEN** o git instalado não aceita `merge-tree --write-tree`
- **THEN** o menu diz `previsão indisponível` e mostra as escolhas

### Requirement: Agente resolve todos os conflitos
Com uma operação parada em conflitos e o cursor fora das linhas de arquivo, `y`, ou o botão `agente: resolver tudo` da faixa, SHALL pôr no prompt, sem enviar, o pedido para resolver todos os arquivos em conflito, com a operação, os dois lados e os arquivos, pedindo que o agente não faça commit nem continue a operação.

#### Scenario: Merge com três conflitos
- **WHEN** um merge de `feat/x` em `main` parou com conflitos em `a.ts`, `b.ts` e `c.ts`, e a pessoa tecla `y` com o cursor na faixa
- **THEN** o prompt recebe o pedido com `main`, `feat/x`, os commits de cada lado e os três arquivos, e nada é enviado

#### Scenario: y numa linha de arquivo
- **WHEN** um merge parou com conflitos e a pessoa tecla `y` na linha de `a.ts`
- **THEN** o prompt recebe só o pedido de resolver `a.ts`

### Requirement: Lados no pedido de resolver tudo
O pedido de resolver tudo SHALL dizer os lados conforme a operação: no merge, os dois branches e os commits de cada lado desde a base comum (até 20 de cada); no rebase, o branch de destino, o branch sendo reaplicado e o commit da vez; no cherry-pick e no revert, o commit aplicado (hash curto e assunto) e o branch atual.

#### Scenario: Cherry-pick com conflito
- **WHEN** o cherry-pick de `c4d5e6f` em `main` parou com conflito em `a.ts`, e a pessoa aciona `agente: resolver tudo`
- **THEN** o prompt recebe o pedido com `c4d5e6f` e o assunto dele, `main` e `a.ts`, e nada é enviado

### Requirement: Agente revisa o merge
Num merge à espera de `continuar`, sem conflitos restantes e com o cursor fora das linhas de arquivo, `y`, ou o botão `agente: revisar` da faixa, SHALL pôr no prompt, sem enviar, um pedido de revisão: o diff do resultado contra cada um dos dois lados, e que o agente aponte o que se perdeu ou ficou incoerente, sem fazer commit.

#### Scenario: Revisar antes de continuar
- **WHEN** a pessoa resolveu todos os conflitos de um merge e tecla `y` com o cursor na faixa
- **THEN** o prompt recebe o pedido de revisão com os dois lados nomeados, e o merge continua à espera

### Requirement: Mensagem do commit de merge com IA
Enquanto um merge espera `continuar` sem conflitos restantes, `m` SHALL gerar a mensagem do commit de merge a partir dos commits que entram (até 30), do resumo das mudanças e, quando o branch que entra é `feat/<change>` de uma change do OpenSpec, do nome e do objetivo dela, e pô-la no campo. A mensagem segue as regras da de commit: Conventional Commits, pt-BR, sem citar Claude, IA ou coautoria. Um `--squash` não deixa merge à espera: ali, `m` continua gerando a mensagem do diff em stage.

#### Scenario: m com conflitos abertos
- **WHEN** um merge tem conflitos ainda não resolvidos e a pessoa tecla `m`
- **THEN** o painel pede para resolver os conflitos antes, e o modelo não é chamado

#### Scenario: Merge da branch de uma change
- **WHEN** um merge de `feat/add-export` espera `continuar` e a pessoa tecla `m`
- **THEN** o campo recebe uma mensagem que descreve o que entra e reflete o objetivo da change `add-export`, sem trailer de coautoria

### Requirement: Reverter commit
O menu de um commit da lista SHALL ter `reverter`, que, com dois toques, cria um commit que desfaz aquele. O rótulo armado MUST dizer o hash curto. Um commit de merge MUST ser recusado com o motivo. Um conflito leva ao estado de operação interrompida.

#### Scenario: Reverter
- **WHEN** a pessoa aciona `reverter` duas vezes no commit `a1b2c3d`
- **THEN** um commit novo desfaz `a1b2c3d`, com a mensagem padrão do git

### Requirement: Emendar o último commit
O menu do commit mais recente SHALL ter `emendar`, que, com dois toques, junta ao commit o que está em stage e, se o campo da mensagem tem texto, troca a mensagem por ele e esvazia o campo. O rótulo armado MUST dizer se a mensagem muda (`emendar com a mensagem do campo?`) ou fica (`emendar mantendo a mensagem?`).

#### Scenario: Emendar com mensagem nova
- **WHEN** o último commit não foi enviado, `b.ts` está em stage, o campo tem `fix: corrige o export` e a pessoa aciona `emendar` duas vezes
- **THEN** o último commit passa a ter `b.ts` e a mensagem `fix: corrige o export`, e o campo fica vazio

### Requirement: Recusas do emendar
Antes de armar `emendar`, o painel SHALL recusar com o motivo quando o commit está em algum branch remoto conhecido (desde o último fetch), quando há operação em andamento, com HEAD solto, ou com nada em stage e o campo vazio.

#### Scenario: Commit já enviado
- **WHEN** a pessoa aciona `emendar` num commit que já está no `origin`
- **THEN** o painel recusa e diz que o commit já foi enviado

#### Scenario: Nada a emendar
- **WHEN** não há nada em stage, o campo está vazio e a pessoa aciona `emendar`
- **THEN** o painel diz que não há nada a emendar, sem armar

### Requirement: Cherry-pick de outro branch
A escolha `cherry-pick` no menu do `v` SHALL listar os commits do branch do cursor que o branch atual ainda não tem (até 20, do mais recente), e cada um, com dois toques, é aplicado no branch atual. Sem commits a trazer, o painel diz isso. Um conflito leva ao estado de operação interrompida.

#### Scenario: Cherry-pick de um commit
- **WHEN** a pessoa escolhe `cherry-pick` em `feat/x` e aciona duas vezes o commit `c4d5e6f`
- **THEN** o branch atual ganha um commit com as mudanças de `c4d5e6f`

### Requirement: Tags
A aba SHALL ter uma seção `Tags` com as 10 tags mais recentes e `nova tag`, que abre um campo para o nome e cria uma tag leve no HEAD. Cada tag da lista SHALL ter `enviar`, que a envia ao remoto do requisito "Remoto de cada ação". Um nome inválido ou que já existe MUST ser recusado com o motivo.

#### Scenario: Criar e enviar
- **WHEN** a pessoa cria `v1.2.0` e aciona `enviar` nela, num repositório com `origin`
- **THEN** `v1.2.0` aponta para o HEAD e está no `origin`

#### Scenario: Tag repetida
- **WHEN** a pessoa tenta criar `v1.2.0`, que já existe
- **THEN** o painel recusa e diz que a tag já existe

### Requirement: Histórico e blame do arquivo
`v` numa linha de arquivo da aba Git SHALL abrir um menu com `histórico` e `blame`. `histórico` abre no Helix os últimos 50 commits que mudaram o arquivo, seguindo renomeações, com hash, data, autor, assunto e o diff de cada um. `blame` abre no Helix o arquivo anotado linha a linha com hash, autor e data. Um arquivo novo, ainda sem commit, MUST ser recusado com o motivo.

#### Scenario: Histórico
- **WHEN** a pessoa tecla `v` em `src/a.ts` e escolhe `histórico`
- **THEN** o Helix abre um arquivo da sessão com os commits que mudaram `src/a.ts`

#### Scenario: Arquivo sem commit
- **WHEN** a pessoa escolhe `blame` num arquivo não rastreado
- **THEN** o painel diz que o arquivo ainda não tem commits

### Requirement: Teclas novas no mapa
Os sentidos novos das teclas da aba Git (`d` no branch remoto, `v` no arquivo, `y` fora das linhas de arquivo durante uma operação, `m` com um merge à espera) SHALL estar no mapa de teclas, no README e na ajuda. A aba Git MUST NOT ganhar letra nova, e em nenhum contexto do cursor duas ações MUST NOT disputar a mesma tecla.

#### Scenario: Ajuda da aba Git
- **WHEN** a pessoa abre a ajuda (`0`) na aba Git
- **THEN** a ajuda descreve `d`, `v`, `y` e `m` com os sentidos novos

#### Scenario: Sem tecla duplicada por contexto
- **WHEN** o cursor passa por um branch local, um remoto, um arquivo, um conflito, um commit, uma tag e a faixa de uma operação
- **THEN** em cada posição, as teclas registradas são únicas

### Requirement: Caminho de arquivo literal
Toda ação do painel que roda o git sobre um arquivo escolhido (stage, unstage, descartar, apagar um arquivo novo, resolver conflito com `nosso`, `deles` ou `resolvido`, diff, histórico e blame) MUST agir só sobre o arquivo com aquele nome exato. Os caracteres `*`, `?`, `[` e `]` no nome MUST NOT ser lidos como padrão, e nenhum outro arquivo do repositório pode mudar, no disco ou no índice, por causa da ação.

#### Scenario: Descartar arquivo com colchetes no nome
- **WHEN** `a1.txt` é rastreado e tem uma edição não commitada, `a[0-9].txt` foi marcado com `git add -N`, e a pessoa tecla `x` duas vezes em `a[0-9].txt`
- **THEN** só `a[0-9].txt` é apagado; `a1.txt` continua no disco com a edição e no índice como estava

#### Scenario: Stage de arquivo com asterisco no nome
- **WHEN** `x*.ts` e `xy.ts` estão modificados fora do stage e a pessoa põe `x*.ts` em stage
- **THEN** só `x*.ts` vai para o stage; `xy.ts` continua fora dele

#### Scenario: Descartar arquivo rastreado com colchetes no nome
- **WHEN** `a1.txt` e `a[0-9].txt` são rastreados e os dois têm edições não commitadas, e a pessoa descarta `a[0-9].txt`
- **THEN** só `a[0-9].txt` volta ao conteúdo do índice; `a1.txt` mantém a edição

#### Scenario: Comando com a opção
- **WHEN** o painel roda um comando git em qualquer ação, inclusive pelas funções que recebem um caminho (stage, unstage, descarte, conflitos, diff, histórico, blame e a contagem de linhas dos não rastreados)
- **THEN** o argv começa com `git --literal-pathspecs`, seguido do subcomando e dos argumentos de antes
- **AND** a única exceção é o `git stash push`, que roda sem a opção e sem receber nenhum caminho: com ela, o git guarda os arquivos novos mas não os tira da pasta

### Requirement: Sub-abas da aba Git
A aba Git SHALL ter as sub-abas Status, CI e Segurança, nessa ordem, das quais só aparecem as que a versão instalada tem; com só Status, a linha de sub-abas não aparece. Elas são alcançáveis por `[` / `]` e pelo clique no rótulo. Status reúne stage, commit, sincronização, stash, branches, commits, tags e worktrees; CI segue a capability `ci-runs` e Segurança a capability `security-alerts`, cada uma com teclas próprias. A aba Git abre na última sub-aba usada na sessão, e em Status na primeira vez.

#### Scenario: Trocar para CI
- **WHEN** a sub-aba CI existe, a pessoa está em Status e tecla `]`
- **THEN** a sub-aba CI aparece, e `[` volta para Status

#### Scenario: Primeira abertura
- **WHEN** a pessoa abre a aba Git pela primeira vez na sessão
- **THEN** a sub-aba Status aparece

#### Scenario: Dar a volta
- **WHEN** a sub-aba Segurança existe, a pessoa está nela e tecla `]`
- **THEN** a sub-aba Status aparece, e `[` em Status leva a Segurança

#### Scenario: Só Status
- **WHEN** a versão instalada não tem CI nem Segurança
- **THEN** a linha de sub-abas não aparece, e `[` e `]` não fazem nada

### Requirement: Detalhe do Git no Workbench
No Workbench, a coluna direita da aba Git SHALL mostrar o detalhe do item do cursor: o diff de um arquivo, os commits de uma branch ou os arquivos e a mensagem de um commit. Os demais itens mostram as suas ações.

#### Scenario: Cursor num commit
- **WHEN** o Workbench está na aba Git e o cursor vai a um commit
- **THEN** a coluna direita mostra a mensagem e os arquivos desse commit
