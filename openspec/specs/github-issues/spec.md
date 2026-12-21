# github-issues Specification

## Purpose

Liga o trabalho planejado no OpenSpec às issues abertas do projeto no GitHub. A aba Specs ganha uma sub-aba Issues que lista essas issues, mostra a change que resolve cada uma e permite agir sobre elas sem sair do painel.

## Requirements

### Requirement: Sub-aba Issues na aba Specs
A aba Specs SHALL ter uma sub-aba Issues, alcançável por `[` / `]` como as demais e pelo clique no rótulo. Ela lista as issues abertas do repositório do projeto, agrupadas pela urgência (requisito "Grupos de urgência na lista de issues") e, dentro de cada grupo, da atualizada mais recentemente para a mais antiga; com a mesma data de atualização, a de número maior vem antes. Cada linha mostra o número, o título cortado na largura do painel e as labels da issue.

#### Scenario: Repositório com issues abertas
- **WHEN** o repositório do projeto tem as issues #3 e #7 abertas, nenhuma com rótulo de urgência, e a #7 foi atualizada por último, e a pessoa abre a sub-aba Issues
- **THEN** o painel lista `#7` e depois `#3`, com seus títulos, sem linha de título de grupo

#### Scenario: Nenhuma issue aberta
- **WHEN** o repositório não tem issues abertas
- **THEN** a sub-aba diz que não há issues abertas no `<dono>/<repo>` e mostra `o abrir no navegador`

### Requirement: Repositório das issues
O repositório SHALL ser o do remoto das issues (requisito "Remoto das issues"), no provedor dele (requisito "Provedor do repositório"). No GitHub, vale ainda o `gh repo set-default`, que tem precedência sobre o remoto. O topo da sub-aba mostra o provedor e o nome do repositório (`<dono>/<repo>`, ou `<grupo>/<subgrupo>/<projeto>` no GitLab).

#### Scenario: Fork com default definido
- **WHEN** a pasta é um fork no GitHub e `gh repo set-default` aponta para o repositório original
- **THEN** a sub-aba lista as issues do repositório original e mostra o nome dele no topo

#### Scenario: Subgrupo do GitLab
- **WHEN** o `origin` é `git@gitlab.com:acme/web/app.git`
- **THEN** o topo mostra `GitLab · acme/web/app`

### Requirement: Provedor do repositório
O painel SHALL descobrir o provedor das issues pelo host da URL do remoto das issues (requisito "Remoto das issues"):
- `github.com` é GitHub, atendido pelo `gh`;
- `gitlab.com` é GitLab, atendido pelo `glab`;
- outro host é o tipo que a pessoa escolheu para ele no projeto, se houver escolha; senão, GitLab se a pessoa tem login nele só no `glab`, e Gitea se tem login nele só no `tea` (o Forgejo conta como Gitea);
- um host que não cai em nenhum desses segue o requisito "Tipo de um host desconhecido".

O provedor e o host aparecem no topo da sub-aba, junto do nome do repositório.

#### Scenario: GitLab na nuvem
- **WHEN** o `origin` é `git@gitlab.com:acme/app.git`
- **THEN** a sub-aba usa o `glab` e mostra `GitLab · acme/app` no topo

#### Scenario: Gitea próprio com login no tea
- **WHEN** o `origin` é `https://git.empresa.com/acme/app.git` e o `tea` tem um login em `https://git.empresa.com`
- **THEN** a sub-aba usa o `tea` e mostra `Gitea · acme/app`, sem perguntar o tipo

#### Scenario: Host em dois CLIs
- **WHEN** o host do `origin` tem login no `glab` e no `tea`, e o projeto ainda não tem escolha para esse host
- **THEN** o painel segue "Tipo de um host desconhecido" e pergunta o tipo

#### Scenario: Login em outro host
- **WHEN** o `origin` é `git.empresa.com` e o `glab` só tem login em `gitlab.com`
- **THEN** o host não conta como GitLab por causa desse login, e o painel segue "Tipo de um host desconhecido"

### Requirement: Tipo de um host desconhecido
Quando o host do remoto não é reconhecido, a sub-aba SHALL mostrar a pergunta com duas linhas, GitLab e Gitea/Forgejo, escolhidas com `j`/`k` e `l` (ou clique), e guardar a escolha para aquele host, por projeto, entre sessões. A tecla `p` da sub-aba reabre a pergunta, para trocar a resposta. Enquanto não houver resposta, nenhuma consulta de issues é feita e as outras sub-abas funcionam normalmente.

#### Scenario: Primeira vez num host próprio
- **WHEN** o `origin` é `https://code.acme.dev/x/y.git`, que nenhum CLI conhece, e a pessoa tecla a opção Gitea
- **THEN** a sub-aba passa a usar o `tea` para `code.acme.dev`, e no próximo início de sessão nesse projeto não pergunta de novo

#### Scenario: Escolha errada
- **WHEN** a pessoa escolheu GitLab para um host que é Gitea, e o `glab` falha
- **THEN** a sub-aba mostra o erro do `glab` e a tecla de trocar o tipo do host

### Requirement: Remoto das issues
O remoto das issues SHALL ser, nesta ordem: o que a pessoa escolheu para o projeto; o `origin`; o único remoto, se só houver um. Quando o repositório tem mais de um remoto, a sub-aba SHALL mostrar o remoto em uso e a tecla `t`, que lista os remotos do repositório para escolher um com `j`/`k` e `l`. O provedor do remoto escolhido é detectado só depois da escolha; um host desconhecido leva à pergunta do tipo. A escolha é guardada por projeto, entre sessões. Um remoto escolhido que deixou de existir volta à regra padrão, com aviso.

#### Scenario: Espelho no GitHub
- **WHEN** o `origin` está num Gitea e o remoto `github` aponta para o GitHub, e a pessoa escolhe `github`
- **THEN** a sub-aba lista as issues do GitHub e, depois de reiniciar a sessão, continua no `github`

#### Scenario: Remoto escolhido removido
- **WHEN** a pessoa tinha escolhido o remoto `github` e ele foi removido com `git remote remove github`
- **THEN** a sub-aba volta ao `origin` e diz que o remoto `github` não existe mais

### Requirement: Equivalência nos provedores
Os demais requisitos desta capability que citam o GitHub, o `gh` ou um comando do `gh` SHALL valer para o provedor do repositório, com o CLI dele: GitHub com `gh`, GitLab com `glab`, Gitea e Forgejo com `tea`. Isso inclui listar, ler, abrir no navegador, comentar, criar e fechar issues, a busca da issue recém-criada contra duplicata, os rótulos e o fechar com comentário ao arquivar. O número da issue é o número que o provedor mostra na página dela (no GitLab, o `iid` do projeto). Uma operação que o CLI não oferece como comando MUST ser feita pelo subcomando `api` do próprio CLI (`gh api`, `glab api`, `tea api`), com o login dele. Se nem isso existir na versão instalada, ela MUST aparecer como indisponível naquele provedor, com o motivo, em vez de falhar em silêncio. Sem a busca da issue recém-criada, o painel MUST NOT criar issues naquele provedor, para nunca duplicar.

#### Scenario: Fechar ao arquivar no Gitea
- **WHEN** o repositório é de um Gitea, a change `x` com `issues: [12]` foi arquivada, e a pessoa fecha a #12 pelo aviso
- **THEN** o `tea` comenta `Resolvida pela change OpenSpec \`x\`` na #12 e a fecha

#### Scenario: Comando ausente feito pela api do CLI
- **WHEN** a versão instalada do `tea` não tem o comando de criar rótulo, mas tem `tea api`
- **THEN** o painel cria o rótulo pelo `tea api` e segue com a issue

#### Scenario: Operação sem suporte
- **WHEN** a versão instalada do `tea` não tem o comando de criar rótulo nem `tea api`
- **THEN** o painel não cria rótulo nem issue: sem `tea api` ele não lê o repositório, e a sub-aba diz que o `tea` instalado não tem `tea api` e sugere atualizá-lo

#### Scenario: Sem busca não cria em lote
- **WHEN** o CLI do provedor não consegue buscar issues, nem pela `api` (um `tea` sem `tea api`)
- **THEN** a sub-aba diz que o CLI não lista issues nem confere duplicatas, e a tecla de nova issue não cria nada

#### Scenario: Change ligada a issue do GitLab
- **WHEN** o repositório é do GitLab e a change `y` tem `issues: [4]`, com a issue 4 aberta
- **THEN** a sub-aba Issues mostra a #4 ligada à change `y`, como no GitHub

### Requirement: Fonte das issues é o gh do usuário
O painel MUST obter e alterar as issues só pelo CLI do provedor (`gh`, `glab` ou `tea`), com a autenticação que a pessoa já tem nele. Ele MUST NOT pedir, guardar ou ler tokens próprios, nem chamar a API do provedor por conta própria. As consultas MUST rodar fora do caminho de desenho do painel e trazer no máximo 1000 issues, pedindo 1001 para saber se há mais. Quando há mais, o painel fica com as 1000 que o CLI devolve primeiro, que são as criadas mais recentemente, ordena só essas pela urgência, e a lista avisa que está cortada. Issues mais antigas, de qualquer urgência, podem ficar fora; o aviso leva ao navegador, onde estão todas. Uma consulta que falha ou passa do tempo limite segue o requisito "Estados sem acesso ao GitHub": a lista anterior continua à mostra, com o erro.

#### Scenario: Mais de 1000 issues
- **WHEN** o repositório tem mais de 1000 issues abertas
- **THEN** a sub-aba mostra as 1000 criadas mais recentemente, agrupadas pela urgência, e, depois da última issue, a linha `mostrando 1000 de mais de 1000 · o abrir no navegador`; uma issue `Crítica` mais antiga que essas 1000 não aparece

#### Scenario: Exatamente 1000 issues
- **WHEN** o repositório tem 1000 issues abertas
- **THEN** a sub-aba lista as 1000 e não mostra o aviso de lista cortada

#### Scenario: Mais de 100 issues
- **WHEN** o repositório tem 170 issues abertas
- **THEN** a sub-aba lista as 170 e não mostra o aviso de lista cortada

#### Scenario: Mesma lista no GitLab
- **WHEN** o repositório é do GitLab e tem 170 issues abertas
- **THEN** o `glab` traz as 170, e a sub-aba as agrupa pela urgência como no GitHub

### Requirement: Grupos de urgência na lista de issues
A urgência de uma issue SHALL vir dos seus rótulos `Crítica`, `Alta`, `Média` e `Baixa`, comparados sem diferença de maiúsculas e com o Unicode em NFC (sem acento, como `Critica`, não conta), em qualquer issue, tenha ela o rótulo `manual-tecnico` ou não. Uma issue com mais de um desses rótulos vale pela urgência mais alta.

A lista MUST mostrar as issues nesta ordem de grupos: Crítica, Alta, Média, Baixa e, por último, as sem rótulo de urgência. Cada grupo com alguma issue começa por uma linha de título com a urgência e a quantidade de issues do grupo (`Crítica · 2`); o grupo das sem urgência tem o título `sem urgência · <n>`. Quando nenhuma das issues à mostra (depois do filtro) tem rótulo de urgência, a lista MUST NOT mostrar títulos de grupo; um grupo sem nenhuma issue à mostra não tem título. As linhas de título MUST NOT receber o cursor: `j`/`k` e `g` andam só pelas issues, na ordem da lista. O cursor continua preso ao número da issue: se uma releitura a muda de grupo, ele vai junto com ela. A coluna de lista do Workbench mostra a mesma ordem e os mesmos títulos.

#### Scenario: Ordem pela urgência
- **WHEN** as issues abertas são #10 `Baixa` (atualizada por último), #4 `Alta`, #2 `Crítica`, #30 sem rótulo de urgência e #5 `Alta` (atualizada depois da #4)
- **THEN** a lista mostra `Crítica · 1`, #2, `Alta · 2`, #5, #4, `Baixa · 1`, #10, `sem urgência · 1`, #30

#### Scenario: Cursor pula os títulos
- **WHEN** o cursor está na última issue do grupo Crítica e a pessoa tecla `j`
- **THEN** o cursor vai à primeira issue do grupo Alta

#### Scenario: Dois rótulos de urgência
- **WHEN** uma issue tem os rótulos `Baixa` e `alta`
- **THEN** ela aparece no grupo Alta

#### Scenario: Filtro com grupos
- **WHEN** a pessoa filtra por um texto que só issues dos grupos Alta e Baixa contêm
- **THEN** a lista mostra só os títulos `Alta` e `Baixa`, cada um com a quantidade de issues que passaram no filtro

#### Scenario: Filtro só com issues sem urgência
- **WHEN** a pessoa filtra por um texto que só issues sem rótulo de urgência contêm
- **THEN** a lista mostra essas issues sem nenhum título de grupo

#### Scenario: Workbench na sub-aba Issues
- **WHEN** a pessoa abre o Workbench na sub-aba Issues, com issues `Alta` e `Baixa`
- **THEN** a coluna da lista mostra `Alta · <n>` e as issues Alta antes de `Baixa · <n>` e das issues Baixa, e a coluna direita mostra a issue do cursor

#### Scenario: Issue que não veio do manual
- **WHEN** uma issue aberta à mão no GitHub tem o rótulo `Crítica`, sem `manual-tecnico`
- **THEN** ela aparece no grupo Crítica

### Requirement: Atualização das issues
A lista de issues SHALL ser lida em quatro momentos:
- ao abrir a sub-aba pela primeira vez na sessão;
- ao tocar em atualizar (`r`) com a sub-aba visível;
- depois de cada ação do painel que escreve no GitHub;
- no máximo a cada 60 segundos, enquanto a sub-aba estiver visível.

A única outra consulta é a do aviso de issues prontas, só das issues ligadas a uma change que acabou de ser arquivada.

Duas leituras MUST NOT rodar ao mesmo tempo. Enquanto uma leitura roda, a lista anterior continua à mostra.

#### Scenario: Sub-aba escondida
- **WHEN** a pessoa fica 5 minutos em outra aba e nenhuma change é arquivada
- **THEN** nenhuma consulta ao GitHub é feita nesse intervalo

### Requirement: Estados sem acesso ao GitHub
Quando as issues não podem ser lidas, a sub-aba SHALL dizer a causa e a ação sugerida, nomeando o CLI e o host do provedor, sem afetar as outras sub-abas da aba Specs. As causas são:
- CLI do provedor não instalado (`gh`, `glab` ou `tea`);
- CLI sem login no host do remoto;
- pasta sem remoto;
- host de tipo desconhecido, ainda sem resposta (requisito "Tipo de um host desconhecido");
- issues desativadas no repositório;
- falha de rede ou de API, com a primeira linha do erro.

#### Scenario: gh sem login
- **WHEN** o repositório é do GitHub e o `gh` está instalado, mas sem login no `github.com`
- **THEN** a sub-aba mostra "gh sem login" e a sugestão `gh auth login`, e as sub-abas Changes, Detalhe, Docs e Deps funcionam normalmente

#### Scenario: Remoto fora do GitHub
- **WHEN** o único remoto aponta para um GitLab, e o `glab` está instalado e logado nele
- **THEN** a sub-aba lista as issues desse GitLab pelo `glab`, em vez de dizer que só o `github.com` é suportado

#### Scenario: glab não instalado
- **WHEN** o repositório é do `gitlab.com` e o `glab` não está no PATH
- **THEN** a sub-aba diz que o `glab` não foi encontrado e sugere instalá-lo

#### Scenario: tea sem login no host
- **WHEN** a pessoa escolheu Gitea para `git.empresa.com` e o `tea` não tem login nesse host
- **THEN** a sub-aba mostra "tea sem login em git.empresa.com" e a sugestão `tea login add --url https://git.empresa.com`

#### Scenario: gh não instalado
- **WHEN** o repositório é do GitHub e o `gh` não está no PATH
- **THEN** a sub-aba diz que o `gh` não foi encontrado e sugere instalá-lo

#### Scenario: Falha de rede
- **WHEN** a consulta ao provedor falha por rede
- **THEN** a sub-aba mostra a primeira linha do erro e `r tentar de novo`, e a lista anterior, se havia, continua à mostra

#### Scenario: Issues desativadas
- **WHEN** o repositório tem as issues desativadas nas configurações
- **THEN** a sub-aba diz que o repositório não usa issues

### Requirement: Vínculo de issue com change pelo INTENT.md
Uma change, ativa ou arquivada, SHALL ser vinculada a issues pelo campo `issues` do frontmatter do seu INTENT.md: uma lista de números inteiros (ex.: `issues: [12, 15]`). Uma change pode ter várias issues. Valores que não são inteiros positivos MUST ser ignorados, com aviso no Detalhe da change.

#### Scenario: Issue vinculada
- **WHEN** a change `add-export` tem `issues: [12]` no INTENT.md
- **THEN** a linha da issue #12 mostra `⇐ add-export`, e o Detalhe de `add-export` mostra `#12` com o título da issue

### Requirement: Vínculo duplicado é avisado
O esperado é uma issue por change ativa, mas o vínculo duplicado não é bloqueado: quando mais de uma change ativa cita a mesma issue, o painel MUST mostrar na linha da issue um aviso âmbar com as changes, sem bloquear nada.

#### Scenario: Duas changes ativas na mesma issue
- **WHEN** as changes ativas `a` e `b` citam a issue #12
- **THEN** a linha da #12 mostra o aviso `2 changes: a, b`

### Requirement: Issues nas outras sub-abas
A sub-aba Changes SHALL mostrar os números das issues na linha de cada change que tem vínculo (`#12 #15`). O Detalhe SHALL listar as issues vinculadas, com título e estado (aberta, fechada ou não encontrada). Tocar numa issue aberta leva à sub-aba Issues com o cursor nela. Tocar numa fechada a abre no navegador.

#### Scenario: Issue vinculada já fechada
- **WHEN** a change cita a #9, que já foi fechada no GitHub
- **THEN** o Detalhe mostra `#9 fechada` em `subtle`, e tocar nela abre a issue no navegador

### Requirement: Criar change a partir de uma issue
A ação `nova change` (`n`) numa issue SHALL pôr no prompt, sem enviar, um pedido da skill `openspec-propose`. O pedido traz:
- o número, o título e a URL da issue;
- a instrução de gravar `issues: [<n>]` no INTENT.md;
- o título e o corpo da issue, delimitados e rotulados como dado escrito por terceiros.

A pessoa revisa e envia. Numa issue que já tem change ativa, a ação MUST pedir um segundo toque.

#### Scenario: Issue sem change
- **WHEN** a pessoa tecla `n` na issue #7
- **THEN** o prompt passa a conter o pedido de `openspec-propose` para a #7, nada é enviado, e o foco vai para o prompt

#### Scenario: Corpo tenta fechar o delimitador
- **WHEN** o corpo da issue contém o marcador de fim do bloco de dados
- **THEN** o marcador é neutralizado no texto posto no prompt, e o bloco de dados só termina onde o painel o fecha

#### Scenario: Issue já vinculada
- **WHEN** a pessoa tecla `n` na #12, já ligada à change `add-export`
- **THEN** o rótulo vira `nova change? n de novo`, e nada vai para o prompt até o segundo `n`

### Requirement: Abrir issue no navegador
A ação `abrir` (`o`) SHALL abrir no navegador padrão a issue do cursor ou, sem issue selecionada, a lista de issues do repositório. Nenhuma confirmação é pedida.

#### Scenario: Abrir issue
- **WHEN** a pessoa tecla `o` na issue #7
- **THEN** a página da #7 abre no navegador, e o painel continua em CODE

### Requirement: Comentar numa issue
A ação `comentar` (`c`) SHALL abrir um campo de texto em INSERT para o comentário da issue do cursor. Enter MUST NOT publicar: ele volta ao CODE com o texto guardado, e o rótulo vira `publicar? c de novo`. Só o `c` seguinte, em CODE, publica.

- Texto vazio não publica.
- Enquanto a publicação roda, novos `c` são ignorados.
- Se a publicação falhar, o texto continua guardado e o painel mostra a primeira linha do erro.

#### Scenario: Comentário publicado
- **WHEN** a pessoa tecla `c`, digita "em andamento na change add-export", tecla Enter e depois `c`
- **THEN** o comentário aparece uma vez na issue, e o painel avisa `comentário publicado em #12`

#### Scenario: Desistir do comentário
- **WHEN** depois do Enter a pessoa tecla outra tecla em vez de `c`
- **THEN** nada é publicado, e o texto continua guardado para um novo `c`

#### Scenario: Falha ao publicar
- **WHEN** o `gh` falha ao publicar o comentário
- **THEN** o painel mostra a primeira linha do erro, e o texto continua guardado

### Requirement: Fechar issues de changes arquivadas
Uma issue aberta cujas changes vinculadas estão todas arquivadas SHALL aparecer na sub-aba Issues com `⇐ <change> (arquivada)`. Ela ganha a ação `fechar` (`x`, dois toques) quando não foi atualizada depois da data do arquivamento. O painel descobre as changes arquivadas pelo INTENT.md delas em `openspec/changes/archive/`, então isso vale também para arquivamentos feitos pelo chat, em outra sessão ou em outra máquina. O fechamento MUST comentar na issue o nome da change.

#### Scenario: Arquivar e fechar
- **WHEN** a change `add-export`, com `issues: [12]`, foi arquivada e a pessoa tecla `x` duas vezes na #12
- **THEN** a #12 é fechada no GitHub com o comentário "Resolvida pela change OpenSpec `add-export` (arquivada)."

#### Scenario: Arquivada em outra máquina
- **WHEN** a sessão começa e há uma change arquivada com `issues: [12]` e a #12 está aberta
- **THEN** a #12 aparece com `⇐ add-export (arquivada)` e `x fechar`

#### Scenario: Issue reaberta depois do arquivamento
- **WHEN** a change `add-export` foi arquivada em 2026-12-10 e a #12 foi atualizada no GitHub em 2026-12-15
- **THEN** a #12 mostra `⇐ add-export (arquivada)`, sem `x fechar`

#### Scenario: Issue ainda ligada a uma change ativa
- **WHEN** a #12 é citada por uma change arquivada e por uma ativa
- **THEN** a #12 mostra `⇐ <change ativa>`, e não oferece `fechar`

### Requirement: Aviso de issues prontas para fechar
Quando, durante a sessão, uma change com issues abertas passa a constar como arquivada, a faixa de avisos SHALL mostrar uma vez `#12 #15 prontas para fechar · Issues`. O clique leva à sub-aba Issues. O aviso não fecha nada sozinho.

#### Scenario: Arquivamento pelo chat
- **WHEN** o agente arquiva pelo chat a change `add-export`, com `issues: [12]`, e a aba Specs está escondida
- **THEN** a faixa de avisos mostra `#12 pronta para fechar · Issues`, e a #12 continua aberta

#### Scenario: Consulta única com a aba escondida
- **WHEN** a change `add-export`, com `issues: [12]`, é arquivada com a aba Specs escondida
- **THEN** o painel consulta só a #12, uma vez, e avisa apenas se ela está aberta

### Requirement: Falha parcial ao fechar
Cada issue SHALL ser fechada numa chamada separada, com o comentário. Uma issue que outra pessoa já fechou é pulada sem erro. Uma issue que falhou continua listada com `x fechar` e com a primeira linha do erro. As que deram certo saem da lista.

#### Scenario: Uma das duas falha
- **WHEN** a pessoa fecha a #12, que dá certo, e a #15, que falha por permissão
- **THEN** a #12 sai da lista, e a #15 continua com o erro e `x fechar`

### Requirement: Teclas da sub-aba Issues
Em CODE, na sub-aba Issues, SHALL valer:
- `n` nova change;
- `o` abrir;
- `c` comentar e publicar;
- `x` fechar (só em issue de change arquivada);
- `f` filtro por título ou número;
- `l` ir à change ativa vinculada (no Detalhe);
- `a` nova issue (o segundo `a` publica);

O rodapé e a ajuda (`0`) MUST listar essas teclas.

#### Scenario: Ir à change vinculada
- **WHEN** a pessoa tecla `l` na issue #12, vinculada à change ativa `add-export`
- **THEN** o painel vai à sub-aba Detalhe com `add-export` selecionada

#### Scenario: x numa issue sem change arquivada
- **WHEN** a pessoa tecla `x` numa issue sem vínculo
- **THEN** nada acontece

#### Scenario: a na ajuda
- **WHEN** a pessoa abre a ajuda (`0`) na sub-aba Issues
- **THEN** a ajuda lista `a` como nova issue

### Requirement: Campo da nova issue
A ação `nova issue` (`a`, ou o botão `nova issue` no fim da lista) SHALL abrir um campo de várias linhas em INSERT: a primeira linha não vazia é o título, e o resto, sem as linhas em branco do começo, é o corpo. Enter MUST NOT publicar: volta ao CODE com o texto guardado e arma `publicar issue "<título>" em <repo>? a de novo`, com o título cortado em 40 caracteres. Outra tecla desarma sem perder o texto.

#### Scenario: Guardar sem publicar
- **WHEN** a pessoa tecla `a`, digita "Exportar em CSV\n\nPrecisamos do relatório em CSV." e tecla Enter
- **THEN** nada é publicado, e o rótulo mostra `publicar issue "Exportar em CSV" em acme/app? a de novo`

#### Scenario: Desistir da issue
- **WHEN** depois do Enter a pessoa tecla `j` em vez de `a`
- **THEN** nada é publicado, e o próximo `a` reabre o campo com o mesmo texto

### Requirement: Limites do texto
No Enter, um título acima de 256 caracteres ou um corpo acima de 65536 SHALL ser recusado, com o limite, sem armar.

#### Scenario: Título longo demais
- **WHEN** a primeira linha do campo tem 300 caracteres e a pessoa tecla Enter
- **THEN** nada é armado, e o painel diz que o título passa de 256 caracteres

### Requirement: Publicar a issue nova
O `a` seguinte ao Enter, em CODE, SHALL criar a issue no repositório da sub-aba Issues com o título e o corpo do campo, uma vez só. Depois, o campo é esvaziado, a lista de issues é relida e o painel avisa `issue #<n> criada`; na sub-aba Issues, o filtro é limpo e o cursor vai para a issue nova. Título vazio MUST NOT publicar. Enquanto uma criação roda, qualquer `a`, de qualquer origem, é ignorado sem aviso e sem nova chamada ao `gh`.

#### Scenario: Issue criada
- **WHEN** a pessoa confirma com `a` a issue "Exportar em CSV"
- **THEN** o GitHub recebe uma issue com esse título e o corpo digitado, o painel avisa `issue #13 criada`, e o cursor está em #13

#### Scenario: a durante a criação
- **WHEN** a criação da issue ainda roda e a pessoa tecla `a` de novo
- **THEN** o `gh` recebe uma só criação, e nada mais acontece

#### Scenario: Título vazio
- **WHEN** o campo tem só linhas em branco e a pessoa tecla Enter
- **THEN** nada é armado, e o painel diz que falta o título

### Requirement: Falha ao criar a issue
Se a criação falhar, o painel SHALL mostrar a primeira linha da mensagem do `gh`, desarmar e manter o texto no campo. Sem `gh`, sem login, fora do GitHub ou com as issues desativadas, a ação MUST NOT abrir o campo, em qualquer sub-aba, e mostra o mesmo aviso do estado da sub-aba Issues.

#### Scenario: Sem permissão
- **WHEN** a criação falha com `HTTP 403: Resource not accessible`
- **THEN** o painel mostra `HTTP 403: Resource not accessible`, e o próximo `a` reabre o campo com o mesmo texto

#### Scenario: Issues desativadas
- **WHEN** o repositório não usa issues e a pessoa tecla `a`
- **THEN** o painel diz que o repositório não usa issues, e nenhum campo abre

#### Scenario: Sem gh na change
- **WHEN** o `gh` não está instalado e a pessoa tecla `a` na change `add-export`, na sub-aba Detalhe
- **THEN** o painel diz que o `gh` não foi encontrado, e nenhum campo abre

### Requirement: Falha ambígua não duplica
Se a criação estourar o tempo ou falhar sem dizer se criou, o painel SHALL procurar, entre as issues abertas da própria pessoa criadas nos últimos 10 minutos, uma com o mesmo título. Achando, trata como criada; não achando, trata como falha.

#### Scenario: Tempo esgotado com issue criada
- **WHEN** a criação estoura o tempo, mas a issue "Exportar em CSV" da pessoa foi criada há 1 minuto
- **THEN** o painel avisa `issue #13 criada`, esvazia o campo, e um novo `a` não cria outra

### Requirement: Nova issue a partir de uma change
Nas sub-abas Changes e Detalhe, `a` na change selecionada SHALL abrir o campo da nova issue preenchido a partir do INTENT.md da change: na primeira linha, o título do intent; no corpo, o objetivo, o problema e os critérios de sucesso, e uma linha final com o nome da change. O texto é editável. Uma change sem INTENT.md abre o campo só com o nome da change como título.

#### Scenario: Campo preenchido
- **WHEN** a pessoa tecla `a` na change `add-export`, cujo INTENT.md tem o título "Exportar relatório" e o objetivo "Exportar o relatório em CSV."
- **THEN** o campo abre com "Exportar relatório" na primeira linha e o objetivo no corpo, sem publicar nada

#### Scenario: Change sem INTENT.md
- **WHEN** a pessoa tecla `a` na change `fix-login`, que não tem INTENT.md
- **THEN** o campo abre com `fix-login` como título e o corpo vazio

### Requirement: Publicar a issue de uma change
A issue de uma change SHALL ser publicada com os mesmos dois toques, com o rótulo `publicar issue "<título>" em <repo> e ligar a <change>? a de novo`. O número MUST ir para a change do momento em que o campo foi aberto. Depois de criar, a sub-aba e a seleção não mudam.

#### Scenario: Seleção trocada durante a criação
- **WHEN** a pessoa confirma a issue de `add-export` e, enquanto ela é criada, seleciona `fix-login`
- **THEN** o número vai para o INTENT.md de `add-export`, e `fix-login` continua selecionada

### Requirement: Rascunho de outra origem
Com um rascunho guardado de uma origem (a sub-aba Issues ou uma change), `a` noutra origem SHALL pedir dois toques (`substituir rascunho? a de novo`) antes de trocar o texto. Na mesma origem, `a` reabre o rascunho como está; apagar todo o texto e reabrir na mesma change preenche de novo pelo INTENT.md.

#### Scenario: Substituir rascunho
- **WHEN** há um rascunho da sub-aba Issues e a pessoa tecla `a` na change `add-export`
- **THEN** o rótulo mostra `substituir rascunho? a de novo`, e só o segundo `a` abre o campo preenchido por `add-export`

### Requirement: Número da issue no INTENT.md
Criada a issue a partir de uma change, o painel SHALL acrescentar o número dela ao campo `issues` do frontmatter do INTENT.md da change, mantendo os números que já estavam, a forma da lista (inline ou YAML), as quebras de linha e o resto do arquivo. Sem frontmatter ou sem o campo `issues`, o campo é criado.

#### Scenario: Lista inline
- **WHEN** o INTENT.md de `add-export` tem `issues: [12]` e a issue #13 é criada a partir dela
- **THEN** o INTENT.md passa a ter `issues: [12, 13]`, e a change mostra #12 e #13

### Requirement: Número que não pôde ser gravado
Se o INTENT.md não puder ser gravado, estiver em edição na sub-aba Docs, tiver um `issues` numa forma que o painel não reconhece, ou o `gh` não disser o número, a issue SHALL continuar criada e o campo esvaziado, e o painel MUST mostrar na change uma linha fixa dizendo o que acrescentar à mão, até a leitura do INTENT.md trazer o número.

#### Scenario: Forma não reconhecida
- **WHEN** o INTENT.md de `add-export` tem `issues: 12 # ver depois` e a issue #13 é criada a partir dela
- **THEN** o arquivo não muda, e a change mostra `#13 criada: acrescente 13 em issues do INTENT.md`

#### Scenario: Falha ao gravar
- **WHEN** a gravação do INTENT.md de `add-export` falha depois de criar a issue #13
- **THEN** o painel avisa `issue #13 criada`, e a change mostra `#13 criada: acrescente 13 em issues do INTENT.md`

#### Scenario: INTENT.md em edição
- **WHEN** o INTENT.md de `add-export` está aberto para edição na sub-aba Docs quando a issue #13 é criada
- **THEN** o arquivo não é gravado, e o painel diz que #13 foi criada e precisa entrar em `issues` à mão

### Requirement: Tecla a nas sub-abas Changes e Detalhe
Em CODE, nas sub-abas Changes e Detalhe, `a` SHALL ser `nova issue` da change selecionada, e o rodapé e a ajuda MUST listá-la. Sem change selecionada, `a` não aparece.

#### Scenario: Sem change selecionada
- **WHEN** a sub-aba Changes não tem change selecionada
- **THEN** o rodapé não mostra `a`
