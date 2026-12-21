# manual-problem-issues Specification

## Purpose

Lista de problemas do manual técnico dentro da sub-aba Issues do ec-studio: transformar um problema, ou todos os visíveis, em issues do provedor, sem duplicar as que já existem.

## Requirements

### Requirement: Teclas da lista de problemas do manual
Na lista de problemas do manual, em CODE, SHALL valer: `j`/`k` andam, `a` abre e publica a issue do problema, `i` cria as issues dos problemas visíveis sem issue (dois toques), `o` abre a página do módulo, `f` filtra, `r` relê o manual e as issues ligadas, e `m` ou `h` voltam às issues. O rodapé e a ajuda MUST listar essas teclas.

#### Scenario: Rodapé da lista
- **WHEN** a pessoa está na lista de problemas
- **THEN** o rodapé mostra `a`, `o`, `f` e `m`

#### Scenario: i na ajuda
- **WHEN** a pessoa abre a ajuda (`0`) na lista de problemas
- **THEN** a ajuda lista `i` como `cria as issues dos problemas visíveis sem issue (dois toques)`

### Requirement: Botão dos problemas do manual
A sub-aba Issues SHALL mostrar o botão clicável `problemas do manual (<n>)` e armar a tecla `m` somente quando todas estas condições valem:
- o manual do projeto foi lido sem falha;
- a raiz do manual, com os links simbólicos resolvidos, é a raiz do repositório do projeto;
- o manual tem ao menos um problema;
- o repositório das issues é conhecido e a sub-aba consegue criar issue, nas mesmas condições do botão `nova issue` (vale também quando só a última releitura da lista falhou).

`<n>` é o total de problemas do manual, contando os já ligados a issues e sem depender de filtro. Enquanto o manual é lido pela primeira vez, ou se a leitura falhou, o botão não aparece e não há aviso nesta sub-aba: o erro aparece na sub-aba Manual. Abrir a sub-aba Issues MUST ler o manual se ele ainda não foi lido na sessão, e abrir a lista de problemas MUST reler o manual.

#### Scenario: Manual com problemas
- **WHEN** o projeto tem manual com 170 problemas e a pessoa abre a sub-aba Issues de `acme/app`
- **THEN** a sub-aba mostra `problemas do manual (170)`, e `m` está no rodapé

#### Scenario: Projeto sem manual
- **WHEN** o projeto não tem `manual_tecnico/`
- **THEN** a sub-aba Issues não mostra o botão, e `m` não faz nada

#### Scenario: Manual sem problemas
- **WHEN** o manual foi lido e todos os módulos estão sem problemas
- **THEN** o botão não aparece

#### Scenario: Sem acesso ao GitHub
- **WHEN** o `gh` não está logado
- **THEN** a sub-aba mostra só o aviso da causa, sem o botão

### Requirement: Lista dos problemas do manual
O botão (ou `m`) SHALL trocar a lista de issues pela lista de todos os problemas do manual, na ordem Crítica, Alta, Média, Baixa. Dentro de cada urgência, a ordem é o número do módulo e depois a ordem do manual. Cada linha MUST mostrar a urgência, o número do módulo e o texto do problema. Sob o problema do cursor aparecem a evidência, o título do módulo e, se houver, a issue ligada a ele. Clicar numa linha põe o cursor nela.

#### Scenario: Ordem por urgência
- **WHEN** o manual tem 2 críticos no módulo 03 e altos nos módulos 01 e 05
- **THEN** a lista começa pelos 2 críticos do 03, seguidos dos altos do 01 e depois do 05

### Requirement: Filtro e saída da lista de problemas
O filtro (`f`) SHALL achar o texto digitado, sem distinguir maiúsculas, no texto do problema, na evidência, no número do módulo ou na urgência. Sem resultado, a lista diz `nada com «<texto>»`. `m` ou `h` MUST voltar à lista de issues, como estava. Trocar de sub-aba e voltar a Issues mostra a lista de issues.

#### Scenario: Filtro pela evidência
- **WHEN** a pessoa filtra por `git.ts`
- **THEN** a lista mostra só os problemas cuja evidência ou texto contém `git.ts`

#### Scenario: Voltar às issues
- **WHEN** a pessoa está na lista de problemas e tecla `h`
- **THEN** a sub-aba volta a mostrar as issues, com o cursor onde estava

#### Scenario: Trocar de sub-aba
- **WHEN** a pessoa está na lista de problemas, vai à sub-aba Changes e volta a Issues
- **THEN** a sub-aba mostra a lista de issues

### Requirement: Manual relido com a lista aberta
Se uma releitura do manual tira o problema do cursor, o cursor SHALL ir para o primeiro problema. Se o manual deixar de estar disponível ou ficar sem problemas, a lista MUST mostrar `o manual não está disponível` e aceitar `h` ou `m` para voltar.

#### Scenario: Problema corrigido some
- **WHEN** o cursor está num problema e o `r` relê um manual em que ele não existe mais
- **THEN** o cursor vai para o primeiro problema da lista

### Requirement: Identidade de um problema do manual
Um problema SHALL ser identificado pelo número do módulo e pelo texto do problema normalizado: Unicode em NFC, cada sequência de espaços e quebras de linha trocada por um espaço, sem espaços nas pontas, com maiúsculas preservadas. A evidência e a urgência ficam fora da identidade. O mesmo texto em dois módulos MUST valer como dois problemas. Dois problemas com o mesmo texto no mesmo módulo valem como problemas distintos, pela ordem em que aparecem no manual.

#### Scenario: Mesmo texto em dois módulos
- **WHEN** o texto "Arquivos com acento no nome ficam invisíveis" aparece nos módulos 02 e 08, e o do 02 já tem a issue #40
- **THEN** o problema do 02 mostra #40, e o do 08 aparece sem issue

#### Scenario: Linha da evidência mudou
- **WHEN** o problema do módulo 03 tem a issue #41 e uma atualização do manual muda a evidência de `git.ts:408` para `git.ts:412`
- **THEN** o problema continua mostrando #41

#### Scenario: Mesmo texto duas vezes no módulo
- **WHEN** o módulo 05 tem duas vezes o problema "Sem teste", e o primeiro tem a issue #42
- **THEN** só o primeiro mostra #42

### Requirement: Rascunho da issue de um problema
Num problema, `a` SHALL abrir o campo da nova issue já preenchido. A primeira linha é o texto do problema, com as quebras de linha trocadas por espaço e, acima de 256 caracteres, cortado em 255 com `…`; o texto inteiro continua no corpo. O corpo traz a urgência, o número e o título do módulo, o problema, a evidência e o caminho da página do módulo no repositório (`manual_tecnico/modulos/<arquivo>`). O texto e a evidência vão no corpo de modo que menções (`@nome`), referências (`#123`) e HTML não sejam interpretados. Valem as regras do campo da nova issue (capability `github-issues`): limites do texto, título vazio, Enter guarda e arma `publicar issue "<título>" em <repo>? a de novo`, e outra tecla desarma sem perder o texto.

#### Scenario: Rascunho preenchido
- **WHEN** a pessoa tecla `a` no crítico "Descartar um arquivo marcado com git add -N o deixa com 0 byte" do módulo 03
- **THEN** o campo abre com esse texto na primeira linha, e o corpo traz `Crítica`, `03 · Git: status, commit e sincronização`, a evidência `mods/ec-studio/hooks/git.ts:408` e `manual_tecnico/modulos/03-git.html`

#### Scenario: Problema longo
- **WHEN** o texto do problema tem 300 caracteres
- **THEN** a primeira linha do campo tem 256 caracteres, terminando em `…`, e o corpo traz o texto inteiro

#### Scenario: Editar antes de publicar
- **WHEN** a pessoa troca o título no campo e tecla Enter
- **THEN** nada é publicado, e o rótulo arma a publicação com o título editado

#### Scenario: Menção no texto do problema
- **WHEN** o texto do problema contém `@admin` e `#12`
- **THEN** o corpo da issue publicada não menciona `@admin` nem faz referência à issue 12

#### Scenario: Rascunho de outra origem
- **WHEN** o campo da nova issue guarda texto de outra origem e a pessoa tecla `a` num problema
- **THEN** o painel arma `substituir rascunho? a de novo`, e só o segundo `a` troca o texto

### Requirement: Limite do corpo com a marca
O limite do corpo no Enter SHALL ser 65536 caracteres menos o tamanho da marca e da linha em branco antes dela. Acima disso, o painel recusa sem armar, diz o limite e mantém o texto no campo.

#### Scenario: Corpo no limite
- **WHEN** o corpo do campo tem 1 caractere a mais que o limite descontado
- **THEN** nada é armado, o painel diz o limite, e o texto continua no campo

### Requirement: Publicar a issue de um problema
O `a` seguinte ao Enter SHALL criar a issue no repositório da sub-aba Issues, uma vez só, com o título e o corpo do campo, os rótulos `manual-tecnico` e o da urgência do problema (requisito "Rótulo de urgência") e, no fim do corpo, uma marca oculta (comentário HTML) com a identidade do problema. A marca MUST ser acrescentada na publicação e não aparece no campo. Antes de criar, o painel MUST conferir de novo as issues ligadas: se o problema já tiver issue, não cria, e avisa `já tem #<n>`. Depois de criar, o campo é esvaziado, o painel avisa `issue #<n> criada`, e o problema passa a mostrar `#<n>`. A falha ambígua segue a regra "Falha ambígua não duplica" da capability `github-issues`: se a issue foi criada, o problema é ligado a ela do mesmo jeito.

#### Scenario: Issue criada com o rótulo
- **WHEN** a pessoa confirma com `a` a issue do crítico do módulo 03
- **THEN** o GitHub recebe uma issue com os rótulos `manual-tecnico` e `Crítica` e a marca do problema no corpo, o painel avisa `issue #41 criada`, e o problema mostra `#41`

#### Scenario: Outra pessoa criou a issue antes
- **WHEN** entre abrir o campo e confirmar, a issue #43 com a marca do problema é criada por outra pessoa
- **THEN** nenhuma issue é criada, o painel avisa `já tem #43`, e o texto continua no campo

#### Scenario: Releitura falha depois de criar
- **WHEN** a issue #41 é criada e a releitura das issues ligadas falha
- **THEN** o painel avisa `issue #41 criada`, o problema mostra `#41`, e a lista mostra o aviso da falha da leitura

### Requirement: Rótulo manual-tecnico
Antes de criar a issue de um problema, o painel SHALL conferir se o repositório tem o rótulo `manual-tecnico`, sem distinguir maiúsculas. Se não tiver, cria o rótulo, com a cor `5319E7` e a descrição `Problema do manual técnico`, sem mudar nenhum rótulo existente. O `manual-tecnico` é conferido antes do rótulo da urgência. Se a criação do rótulo falhar e ele continuar ausente, nenhuma issue é criada, o painel mostra a primeira linha do erro e o texto continua no campo. Na mesma sessão, um rótulo já conferido num repositório não é conferido de novo. Se uma criação de issue falhar, a próxima confere de novo os rótulos daquela issue: `manual-tecnico` e o da urgência.

#### Scenario: Rótulo inexistente
- **WHEN** o repositório não tem o rótulo `manual-tecnico` e a pessoa publica a issue de um problema
- **THEN** o rótulo é criado, e a issue é criada com ele

#### Scenario: Ordem dos rótulos
- **WHEN** o repositório não tem nenhum dos dois rótulos e a pessoa publica a issue de um crítico
- **THEN** o painel cria primeiro `manual-tecnico`, depois `Crítica`, e então a issue

#### Scenario: Rótulo com outra caixa
- **WHEN** o repositório tem o rótulo `Manual-Tecnico`
- **THEN** o `manual-tecnico` não é criado, o `Manual-Tecnico` não é alterado, e a issue é criada

#### Scenario: Falha ao criar o rótulo
- **WHEN** a criação do rótulo falha com `HTTP 403: Resource not accessible`
- **THEN** nenhuma issue é criada, o painel mostra `HTTP 403: Resource not accessible`, e o texto continua no campo

### Requirement: Rótulo de urgência
A issue de um problema do manual SHALL levar, além de `manual-tecnico`, o rótulo da urgência do problema, com o nome que o manual usa. A urgência é sempre uma das quatro abaixo, porque a lista só lê essas quatro do manual. Antes de criar a issue, o painel confere esse rótulo como confere o `manual-tecnico`, um rótulo de cada vez, na hora de cada issue: sem distinguir maiúsculas nem a forma Unicode dos acentos (NFC e NFD contam como o mesmo nome), criando-o só se faltar. Um rótulo existente MUST NOT ser alterado, mesmo com outra cor ou descrição. Rótulos criados pelo painel:

| Rótulo | Cor | Descrição |
|---|---|---|
| `Crítica` | `B60205` | `Urgência crítica (manual técnico)` |
| `Alta` | `D93F0B` | `Urgência alta (manual técnico)` |
| `Média` | `FBCA04` | `Urgência média (manual técnico)` |
| `Baixa` | `C5DEF5` | `Urgência baixa (manual técnico)` |

Se a criação do rótulo da urgência falhar e ele continuar ausente, a issue não é criada, e vale o mesmo aviso da falha do `manual-tecnico`; num lote, vale a parada no primeiro erro, e as issues já criadas continuam ligadas. A conferência só uma vez por sessão e a reconferência depois de uma falha seguem o requisito "Rótulo manual-tecnico".

#### Scenario: Rótulo de urgência inexistente
- **WHEN** o repositório tem `manual-tecnico` mas não `Crítica`, e a pessoa publica a issue de um crítico
- **THEN** só o rótulo `Crítica` é criado, com a cor `B60205` e a descrição `Urgência crítica (manual técnico)`, e a issue sai com `manual-tecnico` e `Crítica`

#### Scenario: Rótulo de urgência com outra caixa
- **WHEN** o repositório tem `Manual-Tecnico` e `crítica`
- **THEN** nenhum rótulo é criado nem alterado, e a issue do crítico é criada

#### Scenario: Rótulo de urgência com os acentos decompostos
- **WHEN** o repositório tem `manual-tecnico` e `Crítica` escrito com o acento decomposto (NFD)
- **THEN** nenhum rótulo é criado, e a issue do crítico é criada

#### Scenario: Falha ao criar o rótulo de urgência
- **WHEN** o repositório tem `manual-tecnico`, não tem `Crítica`, e a criação de `Crítica` falha com `HTTP 403: Resource not accessible`
- **THEN** nenhuma issue é criada, o painel mostra `HTTP 403: Resource not accessible`, e o texto continua no campo

#### Scenario: Segunda issue da mesma urgência
- **WHEN** a sessão já publicou a issue de um crítico e a pessoa publica a de outro crítico
- **THEN** nenhum rótulo é listado nem criado de novo

#### Scenario: Conferir de novo depois de uma falha
- **WHEN** a criação de uma issue de crítico falha, e a pessoa tenta de novo
- **THEN** o painel confere de novo `manual-tecnico` e `Crítica` antes de criar

#### Scenario: Rótulo de urgência falha no meio do lote
- **WHEN** num lote de 8 (2 de cada urgência, na ordem Crítica, Alta, Média, Baixa) a criação do rótulo `Média` falha com `HTTP 403: Resource not accessible`
- **THEN** o painel diz `parou em 5 de 8: gh: HTTP 403: Resource not accessible`, as 4 issues críticas e altas continuam criadas e ligadas, e as 4 restantes não são tentadas

### Requirement: Issues já ligadas a problemas
O painel SHALL ler as issues do repositório com o rótulo `manual-tecnico`, abertas e fechadas, ao abrir a lista de problemas, depois de publicar e com `r`. A cada problema ele liga a issue cuja marca tem a identidade dele. Com mais de uma issue para o mesmo problema, vale a aberta de menor número; sem aberta, a fechada de maior número. Um problema ligado MUST mostrar `#<n> aberta` ou `#<n> fechada`. Uma issue com o rótulo e sem marca reconhecida MUST NOT ser ligada a nenhum problema.

#### Scenario: Problema com issue aberta
- **WHEN** o crítico do módulo 03 tem a issue #41 aberta com a sua marca
- **THEN** a linha dele mostra `#41 aberta`

#### Scenario: Issue fechada
- **WHEN** a issue #41 do problema foi fechada
- **THEN** o problema mostra `#41 fechada`

#### Scenario: Issue com o rótulo criada à mão
- **WHEN** a issue #50 tem o rótulo `manual-tecnico` e nenhuma marca
- **THEN** nenhum problema mostra #50

### Requirement: Confirmação de duplicada
Num problema ligado, o primeiro `a` SHALL armar `já tem #<n>: nova issue? a de novo` para aquele problema. Só o segundo `a` no mesmo problema abre o campo. Mover o cursor ou outra tecla desarma.

#### Scenario: Criar outra issue para um problema ligado
- **WHEN** o problema tem #41 aberta e a pessoa tecla `a` duas vezes
- **THEN** o primeiro `a` arma `já tem #41: nova issue? a de novo`, e o segundo abre o campo preenchido

#### Scenario: Cursor muda entre os toques
- **WHEN** a pessoa tecla `a` no problema com #41, desce o cursor e tecla `a` noutro problema ligado
- **THEN** o segundo `a` só arma a confirmação do outro problema

### Requirement: Sem conferir as ligações, não cria
Este bloqueio vem antes da confirmação de duplicada e vale mesmo quando ligações de uma leitura anterior continuam na tela. Enquanto a leitura das issues ligadas roda, `a` SHALL dizer `conferindo as issues já criadas…` e não abrir o campo nem publicar. Se a leitura falhar, a lista continua visível com a primeira linha do erro, e `a` diz `não consegui conferir as issues já criadas: r tenta de novo`. Se o repositório tiver mais de 500 issues com o rótulo, o painel diz `mais de 500 issues com o rótulo manual-tecnico: não dá para conferir duplicadas aqui`, e `a` MUST NOT criar.

#### Scenario: Leitura do rótulo falha
- **WHEN** a leitura das issues com o rótulo falha com `HTTP 502`
- **THEN** a lista mostra os problemas e o aviso `HTTP 502`, e `a` só diz `não consegui conferir as issues já criadas: r tenta de novo`

#### Scenario: r depois da falha
- **WHEN** depois da falha a pessoa tecla `r` e a leitura funciona
- **THEN** os problemas ligados mostram os números, e `a` volta a abrir o campo

#### Scenario: Mais de 500 issues com o rótulo
- **WHEN** a leitura traz mais de 500 issues com o rótulo
- **THEN** a lista mostra o aviso dos 500, e `a` não abre o campo

### Requirement: Página do módulo a partir do problema
Na lista de problemas, `o` SHALL abrir no navegador a página do módulo do problema do cursor, com as mesmas regras do `o` da sub-aba Manual (só páginas `.html` de nome simples dentro do manual).

#### Scenario: Abrir a página do módulo
- **WHEN** o cursor está num problema do módulo 03 e a pessoa tecla `o`
- **THEN** o navegador abre `manual_tecnico/modulos/03-git.html`

### Requirement: Botão de criar as issues em lote
Sob o título da lista de problemas do manual, o painel SHALL mostrar um botão que conta os problemas visíveis sem issue, e armar `i`. Visíveis são os que o filtro atual mostra; sem filtro, todos. O rótulo é `criar as issues dos <n> problemas sem issue`, ou `criar a issue do problema sem issue` com um só, e com filtro acrescenta ` do filtro`.

#### Scenario: Sem filtro
- **WHEN** a lista mostra 8 problemas e um deles já tem issue
- **THEN** o botão diz `criar as issues dos 7 problemas sem issue`

#### Scenario: Com filtro de um só
- **WHEN** o filtro `Crítica` mostra 2 problemas e um deles já tem issue
- **THEN** o botão diz `criar a issue do problema sem issue do filtro`

#### Scenario: Todos com issue
- **WHEN** todos os problemas visíveis já têm issue
- **THEN** não há botão nem `i`

### Requirement: Botão escondido sem conferir as ligações
O botão e o `i` MUST NOT aparecer enquanto as issues com o rótulo `manual-tecnico` não estiverem conferidas: leitura em andamento, leitura que falhou, ou mais de 500 issues com o rótulo. A lista continua mostrando o aviso que já mostrava. Durante a criação de um lote, o botão e o `i` também somem, e um `i` nesse intervalo MUST NOT começar outro lote.

#### Scenario: Leitura falhou
- **WHEN** a leitura das issues com o rótulo falhou com `HTTP 502`
- **THEN** não há botão nem `i`, e nenhum `gh issue create` roda

#### Scenario: Leitura em andamento
- **WHEN** a lista acabou de abrir e a leitura das issues com o rótulo ainda não respondeu
- **THEN** não há botão nem `i`

#### Scenario: Mais de 500 com o rótulo
- **WHEN** a leitura traz 501 issues com o rótulo
- **THEN** não há botão nem `i`

#### Scenario: i durante um lote
- **WHEN** um lote está criando a primeira de duas issues e a pessoa tecla `i`
- **THEN** nenhum outro lote começa, e saem só as duas issues do primeiro

### Requirement: Confirmação do lote
O primeiro toque (`i` ou o botão) SHALL armar o botão como `criar <n> issues em <repo>? i de novo` (`criar 1 issue em <repo>? i de novo` com um só), sem criar nada. Só um segundo toque em até 5 segundos cria. Passados os 5 segundos, o botão volta ao rótulo normal e o próximo toque só arma de novo. Qualquer outra tecla entre os dois toques MUST desarmar. Se a contagem mudar entre os toques (outro filtro, releitura), o segundo toque arma a contagem nova em vez de criar.

#### Scenario: Primeiro toque
- **WHEN** a pessoa tecla `i` com 1 problema visível sem issue em `acme/app`
- **THEN** o botão diz `criar 1 issue em acme/app? i de novo`, e nenhum `gh issue create` roda

#### Scenario: Outra tecla no meio
- **WHEN** a pessoa tecla `i`, depois `j`, depois `i`
- **THEN** nada é criado, e o botão volta a estar armado

#### Scenario: Segundo toque tarde demais
- **WHEN** a pessoa tecla `i` e só tecla `i` de novo 6 segundos depois
- **THEN** nada é criado, e o botão está armado de novo

#### Scenario: Contagem mudou entre os toques
- **WHEN** a pessoa tecla `i` com 7 problemas sem issue, filtra por `Crítica` (1 sem issue) e tecla `i`
- **THEN** nada é criado, e o botão diz `criar 1 issue em acme/app? i de novo`

### Requirement: Criação do lote
No segundo toque, o painel SHALL reler as issues com o rótulo `manual-tecnico` antes de criar, mostrando `conferindo as issues já criadas…`. Se a releitura não puder conferir as ligações, nada é criado, e o painel avisa com o mesmo texto que o `a` usa nesse caso (`não consegui conferir as issues já criadas: r tenta de novo`, ou o dos 500). O lote é o que estiver visível e sem issue depois da releitura. As issues MUST sair uma por uma, na ordem da lista, com o título, o corpo, os rótulos e a marca do rascunho que `a` monta, sem abrir o campo. Entre o fim de um problema (issue criada e ligada, ou ligada pela releitura) e o começo do seguinte, o lote MUST esperar 2 segundos; o primeiro problema não espera. Cada rótulo (`manual-tecnico` e o de cada urgência do lote) é criado uma vez, se faltar, como no `a`. Cada issue criada é ligada ao seu problema na hora. No fim, o painel diz `<n> issues criadas` (ou `1 issue criada`) e relê a lista de issues e as ligações. Fechar ou recolher o painel não interrompe o lote.

#### Scenario: Lote com filtro
- **WHEN** o filtro `Crítica` deixa visível só um crítico sem issue e a pessoa tecla `i` duas vezes
- **THEN** sai uma issue com o texto do problema como título, a marca no fim do corpo e os rótulos `manual-tecnico` e `Crítica`; o problema mostra o número dela; o botão some

#### Scenario: Lote sem filtro
- **WHEN** nenhum dos 8 problemas tem issue e a pessoa toca o botão duas vezes
- **THEN** saem 8 issues na ordem da lista, cada uma com `manual-tecnico` e o rótulo da sua urgência; cada um dos cinco rótulos é criado uma vez; e o painel diz `8 issues criadas`

#### Scenario: Ligado por outra pessoa entre os toques
- **WHEN** entre os dois toques outra pessoa cria a issue de um dos problemas do lote
- **THEN** a releitura do segundo toque tira esse problema do lote, e ele não ganha uma segunda issue

#### Scenario: Releitura falha no segundo toque
- **WHEN** as ligações estavam conferidas no primeiro toque e a releitura do segundo falha com `HTTP 502`
- **THEN** nada é criado, e o painel diz `não consegui conferir as issues já criadas: r tenta de novo`

#### Scenario: Progresso
- **WHEN** um lote de 2 está criando a primeira issue
- **THEN** a lista mostra `criando 1 de 2…`, e a linha some quando o lote termina

#### Scenario: Espera entre as issues
- **WHEN** um lote de 2 acabou de criar e ligar a primeira issue
- **THEN** a lista mostra `criando 2 de 2…`, a segunda issue não é pedida ao GitHub antes de passarem 2 segundos, e é pedida logo depois deles

### Requirement: Parada no primeiro erro
Se o `gh` falhar ao criar o rótulo ou uma issue do lote por um motivo que não é o limite do GitHub (requisito "Limite do GitHub no lote"), o painel SHALL parar e dizer `parou em <k> de <n>: gh: <primeira linha do erro>`. As issues já criadas continuam ligadas aos seus problemas, e as que faltam MUST NOT ser tentadas. Um corpo acima de 65 536 caracteres menos a marca também para o lote, com `parou em <k> de <n>: o corpo passa de <limite> caracteres`.

#### Scenario: Falha na terceira
- **WHEN** num lote de 8 o `gh` falha na terceira com `HTTP 422: Validation Failed`
- **THEN** o painel diz `parou em 3 de 8: gh: HTTP 422: Validation Failed`, duas issues ficam criadas e ligadas, e as outras cinco não são tentadas

#### Scenario: Falha ao criar o rótulo
- **WHEN** o repositório não tem o rótulo e `gh label create` falha com `HTTP 403: Resource not accessible`
- **THEN** o painel diz `parou em 1 de <n>: gh: HTTP 403: Resource not accessible`, e nenhuma issue é criada

#### Scenario: Corpo acima do limite
- **WHEN** o segundo problema de um lote de 2 tem um texto de 70 000 caracteres
- **THEN** a primeira issue sai, e o painel diz `parou em 2 de 2: o corpo passa de <limite> caracteres`

### Requirement: Limite do GitHub no lote
Quando a criação de um rótulo ou de uma issue do lote esbarrar no limite do provedor, o lote SHALL esperar 60 segundos e refazer o mesmo problema (rótulos e issue), até 3 repetições por problema. Limite é: o CLI não responder no prazo do painel, ou sair com um erro que fala em `timeout`, `timed out`, `rate limit`, `submitted too quickly`, `Retry later`, `HTTP 429` ou `429 Too Many Requests`. Os outros erros seguem "Parada no primeiro erro", também numa repetição.

#### Scenario: Limite e depois sucesso
- **WHEN** num lote de 8 a terceira issue falha com `HTTP 403: You have exceeded a secondary rate limit`, e a repetição cria a issue
- **THEN** nenhum `gh issue create` roda nos 60 segundos seguintes, saem as 8 issues, e o painel diz `8 issues criadas`

#### Scenario: Tempo esgotado sem a issue
- **WHEN** o `gh issue create` da terceira não responde no prazo, e a issue não aparece nem na procura pelo título entre as abertas da pessoa nos últimos 10 minutos (requisito "Falha ambígua não duplica", de `github-issues`) nem na releitura das ligações
- **THEN** o lote espera 60 segundos e cria a terceira de novo

#### Scenario: Rótulo limitado
- **WHEN** a criação do rótulo `Média` falha com `HTTP 429: Too Many Requests`, e a repetição cria o rótulo
- **THEN** o lote espera 60 segundos, confere e cria o rótulo, cria a issue média, e segue

#### Scenario: Erro comum numa repetição
- **WHEN** a terceira esbarra no limite, e a repetição falha com `HTTP 422: Validation Failed`
- **THEN** o painel diz `parou em 3 de 8: gh: HTTP 422: Validation Failed`, e a terceira não é tentada de novo

#### Scenario: Erro de rede não é limite
- **WHEN** a terceira falha com `connection reset by peer`
- **THEN** o painel diz `parou em 3 de 8: gh: connection reset by peer`, sem esperar nem repetir

#### Scenario: Limite do GitLab
- **WHEN** num lote no GitLab o `glab` falha com `429 Too Many Requests` na quinta issue
- **THEN** nenhum `glab issue create` roda nos 60 segundos seguintes, e a quinta é tentada de novo

### Requirement: Aviso da espera pelo limite
Durante a espera de um limite, a lista SHALL mostrar `o GitHub limitou a criação: tento <k> de <n> de novo em 60 s (repetição <r> de 3)`, e o botão e o `i` continuam escondidos. `<k>` é a posição do problema no lote e `<n>` o tamanho do lote, os dois fixados no segundo toque; `<r>` é a repetição que vem.

#### Scenario: Texto da espera
- **WHEN** a terceira de um lote de 8 esbarra no limite pela primeira vez
- **THEN** a lista mostra `o GitHub limitou a criação: tento 3 de 8 de novo em 60 s (repetição 1 de 3)`

#### Scenario: i durante a espera
- **WHEN** o lote está esperando o limite do GitHub e a pessoa tecla `i`
- **THEN** não há botão nem `i`, e nenhum outro lote começa

### Requirement: Releitura antes de repetir
Quando a tentativa que esbarrou no limite foi um `gh issue create` sem resposta no prazo, o lote SHALL reler as issues com o rótulo `manual-tecnico` antes de repetir. Se o problema já tiver issue, o lote o liga a ela, a conta entre as criadas e segue, sem repetir. Se a releitura esbarrar no limite, conta como mais uma repetição limitada. Se falhar por outro motivo, o lote para com `parou em <k> de <n>: ` e o texto que o `a` usa nesse caso.

#### Scenario: A tentativa que esgotou o tempo criou a issue
- **WHEN** o `gh issue create` da terceira de 8 não responde no prazo, a procura pelo título não a acha, e a releitura traz a issue #50 com a marca do terceiro problema
- **THEN** o terceiro problema mostra `#50`, nenhuma outra issue é criada para ele, a quarta é pedida 2 segundos depois, e no fim o painel diz `8 issues criadas`

#### Scenario: Releitura falha antes de repetir
- **WHEN** o `gh issue create` da terceira não responde no prazo, e a releitura falha com `HTTP 502`
- **THEN** o painel diz `parou em 3 de 8: não consegui conferir as issues já criadas: r tenta de novo`, e a terceira não é tentada de novo

#### Scenario: Releitura limitada
- **WHEN** o `gh issue create` da terceira de 8 não responde no prazo, e a releitura falha com `HTTP 403: You have exceeded a secondary rate limit`
- **THEN** a lista mostra `o GitHub limitou a criação: tento 3 de 8 de novo em 60 s (repetição 2 de 3)`, e depois da espera o lote relê de novo antes de repetir

#### Scenario: Erro de limite explícito não relê
- **WHEN** a terceira falha com `HTTP 429: Too Many Requests`
- **THEN** a repetição acontece sem reler as issues com o rótulo

### Requirement: Parada pelo limite do GitHub
Se o mesmo problema esbarrar no limite na primeira tentativa e nas 3 repetições, o lote SHALL parar e dizer `parou em <k> de <n>: o GitHub limitou a criação; i de novo em alguns minutos continua de onde parou`. As issues já criadas continuam ligadas, e as que faltam MUST NOT ser tentadas.

#### Scenario: Limite que não passa
- **WHEN** num lote de 8 a terceira esbarra no limite em todas as 4 tentativas
- **THEN** o painel diz `parou em 3 de 8: o GitHub limitou a criação; i de novo em alguns minutos continua de onde parou`, duas issues ficam criadas e ligadas, e as outras cinco não são tentadas

#### Scenario: i depois da parada
- **WHEN** o lote parou pelo limite na terceira de 8, e a pessoa tecla `i` duas vezes minutos depois
- **THEN** o novo lote tem os 6 problemas sem issue, começando pelo terceiro

### Requirement: Lote interrompido pela recarga
Se o mod recarregar ou a sessão recomeçar com um lote em andamento, o lote para onde estava, sem aviso. A linha de progresso MUST sumir, e o botão e o `i` MUST voltar assim que as ligações forem conferidas, para que o `i` retome o lote.

#### Scenario: Recarga no meio do lote
- **WHEN** a lista mostra `criando 3 de 8…` e o mod recarrega
- **THEN** a linha de progresso some, e depois da leitura das ligações o botão volta com os problemas que ainda não têm issue

### Requirement: Problemas do manual nos provedores
A lista de problemas e a criação de issues SHALL valer nos provedores suportados pela capability `github-issues`, com o CLI e as regras de indisponibilidade dela.

#### Scenario: Problema do manual no GitLab
- **WHEN** o repositório é do GitLab, o rótulo `Alta` não existe, e a pessoa cria a issue de um problema `Alta` do manual
- **THEN** o painel cria os rótulos `manual-tecnico` e `Alta` pelo `glab` e cria a issue com os dois, com a marca do problema no corpo

### Requirement: Tecla dos problemas do manual
Na sub-aba Issues, `m` SHALL abrir a lista de problemas do manual, e voltar às issues, só quando o botão dos problemas aparece. A tecla consta na ajuda e no rodapé na mesma condição.

#### Scenario: Projeto com manual
- **WHEN** o botão dos problemas aparece e a pessoa tecla `0` na sub-aba Issues
- **THEN** a ajuda lista `m` como problemas do manual

#### Scenario: Projeto sem manual
- **WHEN** o projeto não tem `manual_tecnico/` e a pessoa tecla `m`
- **THEN** nada acontece
