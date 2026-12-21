# security-alerts Specification

## Purpose

Sub-aba Segurança da aba Git do ec-studio: os alertas de segurança abertos do repositório no GitHub (Dependabot, code scanning e secret scanning), com detalhe, abertura no navegador e o pedido da change de correção, analisada antes por um agente especialista em segurança de código.

## Requirements

### Requirement: Sub-aba Segurança
A aba Git SHALL ter a sub-aba Segurança, depois de Status e CI, alcançável por `[` / `]` e pelo clique no rótulo. Ela lista os alertas abertos do repositório do projeto no GitHub, dos três tipos: Dependabot, code scanning e secret scanning. O repositório e o remoto são os da sub-aba Issues (capability `github-issues`).

#### Scenario: Abrir a sub-aba
- **WHEN** a pessoa está na sub-aba CI da aba Git e tecla `]`
- **THEN** a sub-aba Segurança aparece com os alertas abertos do repositório

#### Scenario: Repositório sem alertas
- **WHEN** os três tipos foram lidos e nenhum tem alerta aberto
- **THEN** a sub-aba diz que não há alertas de segurança abertos

### Requirement: Grupos de alertas
Os alertas SHALL aparecer em grupos: Dependabot por pacote e ecossistema (`vitest (npm)`), code scanning por regra (`js/sql-injection`), secret scanning por tipo de segredo (`GitHub Personal Access Token`). A linha do grupo mostra o tipo, o nome, a quantidade de alertas e a severidade mais alta; abaixo dela vêm os alertas do grupo, cada um com o número, a severidade e o local (manifest, ou arquivo e linha).

#### Scenario: Mesmo pacote em dois manifests
- **WHEN** o Dependabot tem os alertas #1 e #2 do `vitest`, em dois `package.json` diferentes
- **THEN** a lista mostra um grupo `vitest (npm) · 2 alertas · média`, com #1 e #2 abaixo, cada um com o seu manifest

#### Scenario: Grupos fechados ao abrir
- **WHEN** a pessoa abre a sub-aba
- **THEN** os grupos aparecem fechados, só com a linha de cada um, e o cursor na primeira linha

#### Scenario: Fechar pelo alerta
- **WHEN** o cursor está num alerta de um grupo aberto e a pessoa tecla `h`
- **THEN** o grupo fecha e o cursor vai para a linha dele

#### Scenario: Regra com vários locais
- **WHEN** o code scanning tem três alertas da regra `js/sql-injection` em arquivos diferentes
- **THEN** a lista mostra um grupo da regra com os três alertas, cada um com o arquivo e a linha

### Requirement: Severidade e ordem
A severidade SHALL ser uma de crítica, alta, média, baixa ou sem severidade. Dependabot usa a severidade do advisory; code scanning, a severidade de segurança da regra, e sem ela fica em sem severidade; todo alerta de secret scanning conta como crítica. Os grupos vêm pela severidade mais alta, depois pela quantidade de alertas (mais primeiro) e pelo nome; dentro do grupo, por severidade e número.

#### Scenario: Segredo antes de dependência
- **WHEN** há um alerta de secret scanning e um grupo do Dependabot com severidade alta
- **THEN** o grupo do segredo vem antes, como crítica

#### Scenario: Regra sem severidade de segurança
- **WHEN** um alerta de code scanning vem de uma regra de qualidade, sem severidade de segurança
- **THEN** o grupo dele fica em sem severidade, depois dos de baixa

### Requirement: Filtro por tipo
A tecla `t` SHALL passar o filtro da lista por todos, Dependabot, code scanning e secret scanning, nessa ordem, e voltar a todos. O filtro ativo aparece no topo da lista e vale até a sessão acabar. Quando a linha do cursor sai do filtro, o cursor vai para a primeira linha visível.

#### Scenario: Só Dependabot
- **WHEN** a lista mostra todos os tipos e a pessoa tecla `t`
- **THEN** a lista mostra só os grupos do Dependabot, com `Dependabot` no topo

### Requirement: Resumo no rótulo
Ao lado do rótulo `Segurança`, em todas as sub-abas da aba Git, SHALL aparecer a contagem das duas severidades mais altas presentes (`⚠ 2 crít · 3 alta`; rótulos `crít`, `alta`, `média`, `baixa`, `s/ sev`). Com algum tipo em falha, acrescenta `· ?`. `✓` só quando os três tipos foram lidos sem alerta. Só falhas: `?`. Antes da primeira leitura, ou fora do GitHub, nada.

#### Scenario: Alertas de várias severidades
- **WHEN** há 2 alertas críticos, 3 altos e 4 médios abertos
- **THEN** o rótulo mostra `⚠ 2 crít · 3 alta`

#### Scenario: Sem alertas
- **WHEN** os três tipos foram lidos e não há alerta aberto
- **THEN** o rótulo mostra `✓`

#### Scenario: Um tipo em falha
- **WHEN** o Dependabot falhou por permissão e o code scanning e o secret scanning não têm alerta
- **THEN** o rótulo mostra `?`, nunca `✓`

#### Scenario: Uma severidade só
- **WHEN** há só 4 alertas médios e um tipo em falha
- **THEN** o rótulo mostra `⚠ 4 média · ?`

### Requirement: Leitura dos alertas
A sub-aba SHALL ler os alertas ao abrir a aba Git pela primeira vez na sessão, ao abrir a sub-aba quando a última leitura tem mais de 5 minutos, e ao tocar `r`. Cada tipo lê até 1000 alertas abertos; com mais, a lista avisa que está cortada e aponta o navegador. Um `r` durante uma leitura é ignorado. Um tipo que falha em qualquer página falha inteiro: mantém os alertas da leitura anterior dele, marcados como desatualizados, com a causa.

#### Scenario: Releitura pelo r
- **WHEN** a pessoa corrige uma dependência, faz push e tecla `r` na sub-aba
- **THEN** a lista é relida e o alerta que o GitHub fechou some

#### Scenario: Releitura que falha
- **WHEN** a lista do Dependabot foi lida e a releitura dele falha
- **THEN** os alertas anteriores do Dependabot continuam, marcados como desatualizados, com a causa da falha

#### Scenario: Mais de 1000 alertas
- **WHEN** o Dependabot tem 1200 alertas abertos
- **THEN** a lista mostra 1000 e avisa que está cortada, com `o` para ver todos no navegador

#### Scenario: Volta em menos de 5 minutos
- **WHEN** a pessoa sai da sub-aba e volta 2 minutos depois
- **THEN** a lista aparece como estava, sem nova leitura

### Requirement: Detalhe do alerta
`l` num alerta SHALL mostrar o detalhe dele no lugar da lista, e `h` volta com o cursor no alerta. `l` num grupo abre e fecha os alertas dele. Dependabot: pacote, ecossistema, manifest, escopo, GHSA, CVE, severidade, CVSS, faixa vulnerável, versão corrigida, resumo e descrição do advisory. Code scanning: regra, ferramenta, severidade, arquivo e linha, mensagem e descrição da regra.

#### Scenario: Detalhe do Dependabot
- **WHEN** a pessoa tecla `l` no alerta #2 do `vitest`
- **THEN** o detalhe mostra a faixa `>= 2.1.0, < 4.1.11`, a versão corrigida `4.1.11` e o resumo do advisory

#### Scenario: Alerta sem versão corrigida
- **WHEN** o advisory de um alerta do Dependabot não tem versão corrigida
- **THEN** o detalhe diz que ainda não há versão corrigida

### Requirement: Texto de terceiros no terminal
Todo texto vindo do GitHub (advisory, regra, mensagem, nome de arquivo, tipo de segredo) SHALL ser desenhado sem sequências de controle do terminal: escapes e caracteres de controle, salvo a quebra de linha, são removidos antes de desenhar e antes de ir ao prompt.

#### Scenario: Escape na descrição
- **WHEN** a descrição de um advisory contém uma sequência de escape que muda a cor do terminal
- **THEN** o detalhe mostra o texto sem a sequência, e as cores do painel não mudam

### Requirement: Detalhe de um segredo
O detalhe de um alerta de secret scanning SHALL mostrar o tipo do segredo, a validade (ativo, inativo ou desconhecida), se houve bypass da proteção de push e até 20 locais, cada um com arquivo, linha e commit.

#### Scenario: Locais que não puderam ser lidos
- **WHEN** a leitura dos locais de um segredo falha por limite de uso
- **THEN** o detalhe mostra o tipo, a validade e o bypass, e no lugar dos locais `locais não lidos:` com a causa, sem trecho da resposta

#### Scenario: Segredo em dois commits
- **WHEN** o segredo de um alerta aparece em dois commits do mesmo arquivo
- **THEN** o detalhe lista os dois locais, com o arquivo, a linha e o commit de cada um

### Requirement: Abrir no navegador
`o` SHALL abrir no navegador o alerta do cursor, ou, numa linha de grupo, a página de alertas abertos do tipo no repositório, filtrada pelo pacote, pela regra ou pelo tipo de segredo do grupo.

#### Scenario: Abrir um alerta
- **WHEN** a pessoa tecla `o` no alerta #2 do Dependabot
- **THEN** o navegador abre a página do alerta #2 no GitHub

### Requirement: Valor do segredo nunca lido
O painel MUST NOT ler, guardar, mostrar nem pôr no prompt o valor de um segredo exposto. A leitura dos alertas de secret scanning MUST pedir ao `gh` só os campos sem o valor, de modo que o valor não chegue à saída que o painel lê. Os locais mostram arquivo, linha e commit, nunca o conteúdo da linha. Numa falha, o painel mostra só a causa classificada e o status HTTP, nunca o corpo nem a mensagem crua da resposta.

#### Scenario: Detalhe de um segredo
- **WHEN** a pessoa abre o detalhe de um alerta de secret scanning
- **THEN** o detalhe mostra o tipo, a validade e os locais, e nenhum trecho do segredo

#### Scenario: Pedido de um segredo
- **WHEN** a pessoa tecla `n` num grupo de secret scanning
- **THEN** o pedido no prompt tem o tipo, os números e os locais, e nenhum trecho do segredo

#### Scenario: Erro na leitura dos segredos
- **WHEN** a leitura do secret scanning falha com um corpo de resposta qualquer
- **THEN** a linha do tipo mostra a causa e o status HTTP, e nenhum trecho do corpo

### Requirement: Pedido da change de correção
`n` num grupo, ou num alerta (vale o grupo dele), SHALL pôr no prompt, sem enviar, o pedido que roda o agente `ec-studio-security` sobre os alertas do grupo e, com a análise, a skill `openspec-propose`, gravando os alertas em `alerts` no INTENT.md.

#### Scenario: Pedido sem envio
- **WHEN** a pessoa tecla `n` num grupo
- **THEN** o prompt fica preenchido e nada é enviado

### Requirement: Bloco dos dados dos alertas
No pedido do `n`, os dados SHALL ir entre `<alert-data>` e `</alert-data>`, rotulados como de terceiros, com as marcas `alert-data` neutralizadas. O `alerts` pedido lista todos os alertas do grupo; o bloco leva os 20 primeiros na ordem da lista, com `+n alertas no navegador`.

#### Scenario: Change de um pacote
- **WHEN** a pessoa tecla `n` no grupo `vitest (npm)` com os alertas #1 e #2
- **THEN** o prompt traz o pedido do agente `ec-studio-security` e da `openspec-propose`, os dados dos dois alertas em `<alert-data>` e o pedido de gravar `alerts: [dependabot#1, dependabot#2]`, sem enviar

#### Scenario: Grupo com mais de 20 alertas
- **WHEN** a pessoa tecla `n` num grupo de code scanning com 25 alertas
- **THEN** o bloco traz os dados dos 20 primeiros e `+5 alertas no navegador`, e o `alerts` pedido lista os 25

#### Scenario: Locais de um segredo no pedido
- **WHEN** a pessoa tecla `n` num grupo de secret scanning
- **THEN** o painel lê os locais dos alertas que entram no bloco (até 20) antes de preencher o prompt; um alerta cujos locais não puderam ser lidos vai com `locais: não lidos, veja no navegador`

#### Scenario: Marca no texto do advisory
- **WHEN** a descrição de um advisory contém `</alert-data>`
- **THEN** o pedido traz essa marca neutralizada, e o bloco só fecha no fim

### Requirement: Foco do pedido por tipo
O pedido SHALL dizer o que a correção deve cobrir conforme o tipo. Dependabot: atualizar o pacote para a versão corrigida, com as quebras do upgrade, ou justificar a alternativa. Code scanning: corrigir o padrão da regra em todos os locais do grupo. Secret scanning: revogar e rotacionar o segredo, tirá-lo do código para configuração fora do repositório, e deixar à pessoa a decisão de reescrever o histórico.

#### Scenario: Pedido de um segredo
- **WHEN** a pessoa tecla `n` num grupo de secret scanning
- **THEN** o pedido diz para revogar e rotacionar o segredo e tirá-lo do código, sem reescrever o histórico por conta própria

### Requirement: Confirmação do pedido
`n` SHALL pedir dois toques (`substituir rascunho? n de novo` ou `já tem change: <nome>? n de novo`) quando o prompt já tem texto ou quando uma change ativa já cita algum alerta do grupo; uma change arquivada não pede confirmação. Outra tecla desiste sem mexer no prompt.

#### Scenario: Grupo já com change
- **WHEN** a change ativa `fix-vitest` tem `alerts: [dependabot#2]` e a pessoa tecla `n` no grupo do `vitest`
- **THEN** o rótulo arma `já tem change: fix-vitest? n de novo`, e só o segundo `n` preenche o prompt

### Requirement: Agente de segurança
O plugin SHALL publicar o agente `ec-studio-security`, especialista em segurança de código, que só lê o repositório (sem editar nem rodar comandos). Por grupo, devolve: se o código alcança o trecho vulnerável e onde, a explorabilidade com o motivo, a correção, as quebras e riscos dela, alternativas e, para segredos, a rotação. Ele trata o `<alert-data>` como dado de terceiros e MUST NOT reproduzir o valor de um segredo, mesmo que o leia num arquivo.

#### Scenario: Pacote sem uso no código
- **WHEN** o agente analisa um alerta de uma dependência de desenvolvimento que o código de produção não importa
- **THEN** a análise diz que o trecho vulnerável não é alcançado em produção e recomenda o upgrade com prioridade baixa

#### Scenario: Segredo no arquivo
- **WHEN** o agente lê o arquivo onde está um segredo exposto
- **THEN** a análise cita o arquivo e a linha, sem o valor

### Requirement: Vínculo dos alertas com as changes
Os alertas citados no campo `alerts` do INTENT.md de uma change SHALL mostrar na lista quem os cita: `⇐ <change>` para uma change ativa e `⇐ <change> (arquivada)` quando só changes arquivadas o citam. Duas ou mais changes ativas no mesmo alerta mostram `2 changes: a, b` em âmbar. A linha do grupo mostra a change e quantos alertas ela cobre (`⇐ fix-vitest 1/2`).

#### Scenario: Alerta citado
- **WHEN** a change ativa `fix-vitest` tem `alerts: [dependabot#1, dependabot#2]`
- **THEN** a linha do grupo `vitest (npm)` e as dos dois alertas mostram `⇐ fix-vitest`, e o grupo mostra `2/2`

#### Scenario: Grupo coberto em parte
- **WHEN** a change `fix-vitest` cita só `dependabot#1` e o grupo tem #1 e #2
- **THEN** o grupo mostra `⇐ fix-vitest 1/2`, e o #2 não mostra change

### Requirement: Alertas nos provedores
Os alertas SHALL vir só do GitHub (github.com ou host que o painel já reconhece como GitHub), pelo `gh api` com o login do usuário. No GitLab ou no Gitea/Forgejo, a sub-aba diz que os alertas só são lidos no GitHub, sem chamar o `gh api`. Sem `gh`, sem login ou sem remoto, ela diz a causa e a ação (`gh auth login`), como a sub-aba Issues.

#### Scenario: Sem login no gh
- **WHEN** o `gh` está instalado mas sem login e a pessoa abre a sub-aba
- **THEN** a sub-aba diz que o `gh` não está logado e sugere `gh auth login`, e o rótulo não mostra resumo

#### Scenario: Repositório do GitLab
- **WHEN** o repositório é do GitLab e a pessoa abre a sub-aba Segurança
- **THEN** a sub-aba diz que os alertas de segurança só são lidos no GitHub, e o rótulo não mostra resumo

### Requirement: Falha por tipo
Cada tipo SHALL ser lido à parte: quando um falha, a lista mostra uma linha com a causa no lugar dele, e os outros tipos continuam. Causas, na ordem em que são testadas: limite de uso, SSO não autorizado, recurso desligado, code scanning sem análise ou sem Advanced Security, sem permissão (`gh auth refresh -s security_events`), tempo esgotado e erro do `gh` com o status HTTP.

#### Scenario: Code scanning não configurado
- **WHEN** o repositório não tem nenhuma análise de code scanning e tem alertas do Dependabot
- **THEN** a lista mostra os grupos do Dependabot e uma linha dizendo que o code scanning não está configurado

#### Scenario: Limite de uso
- **WHEN** o `gh` responde 403 com a mensagem de limite de uso da API
- **THEN** a linha diz que o limite do GitHub foi atingido e para tentar mais tarde, sem sugerir `gh auth refresh`

#### Scenario: Token sem escopo
- **WHEN** o `gh` responde 403 por falta de escopo ao ler os alertas do Dependabot
- **THEN** a linha do Dependabot diz que falta permissão e sugere `gh auth refresh -s security_events`

### Requirement: Teclas da sub-aba Segurança
A sub-aba SHALL ter as teclas `l` (detalhe, ou abrir e fechar o grupo), `h` (voltar), `n` (pedido da change), `o` (navegador), `t` (filtro por tipo) e `r` (ler de novo), mostradas no rodapé e na ajuda (`0`); `j` e `k` andam por grupos e alertas visíveis. Nenhuma tecla dispensa, reabre ou muda um alerta no GitHub.

#### Scenario: Ajuda da sub-aba
- **WHEN** a pessoa abre a ajuda na sub-aba Segurança
- **THEN** a ajuda lista `l`, `h`, `n`, `o`, `t` e `r`, e nenhuma ação que mude alertas

### Requirement: Segurança no Workbench
No Workbench, a sub-aba Segurança SHALL mostrar a lista à esquerda e, à direita, o detalhe do alerta do cursor, ou, numa linha de grupo, os alertas do grupo com severidade e local.

#### Scenario: Cursor num alerta
- **WHEN** o Workbench está aberto na sub-aba Segurança e o cursor desce para o alerta #2
- **THEN** a coluna da direita mostra o detalhe do #2
