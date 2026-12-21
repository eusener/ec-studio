# Spec Delta

## Purpose

Permite ler e editar, sem sair da aba Specs do ec-studio (sub-aba Docs), os arquivos de planejamento de uma change ativa do OpenSpec (intent, proposta, specs, design, tarefas e revisão).

## ADDED Requirements

### Requirement: Listar os arquivos de planejamento da change
A aba Specs SHALL ter uma sub-aba Docs que lista, para a change selecionada, os arquivos de planejamento que existem na pasta dela, nesta ordem: INTENT.md, proposal.md, cada `specs/<capability>/spec.md` (capabilities em ordem alfabética), design.md, tasks.md e REVIEW.md. Arquivos inexistentes, links simbólicos e capabilities com nome fora de `[a-z0-9][a-z0-9._-]*` MUST NOT aparecer.

#### Scenario: Change com todos os artefatos
- **WHEN** a change selecionada tem INTENT.md, proposal.md, `specs/accounts/spec.md`, design.md, tasks.md e REVIEW.md
- **THEN** a sub-aba Docs lista os seis, nessa ordem, com a spec identificada pela capability `accounts`

#### Scenario: Change recém-criada
- **WHEN** a change selecionada tem só INTENT.md e proposal.md
- **THEN** a sub-aba Docs lista só esses dois

#### Scenario: Nenhuma change ativa
- **WHEN** o projeto não tem change ativa
- **THEN** a sub-aba Docs diz que não há change ativa e não oferece ações

#### Scenario: Link simbólico ou nome estranho
- **WHEN** `specs/` tem uma pasta `a b` ou design.md é um link simbólico
- **THEN** nenhum dos dois aparece na lista

### Requirement: Alcançar a sub-aba Docs
A sub-aba Docs SHALL ser alcançável pelo rótulo na linha das sub-abas da aba Specs, por `[` / `]` em CODE e pelas linhas de artefato do Detalhe. Ela não tem atalho `<leader>` próprio: `<leader>4` leva à aba Specs na última sub-aba usada.

#### Scenario: Tocar no rótulo
- **WHEN** a pessoa toca em `Docs` na linha das sub-abas
- **THEN** o painel mostra a sub-aba Docs da change selecionada

#### Scenario: Sub-aba seguinte
- **WHEN** o painel está em CODE na sub-aba Detalhe e a pessoa tecla `]`
- **THEN** o painel mostra a sub-aba Docs da change selecionada

### Requirement: Ler um arquivo renderizado
Ao escolher um arquivo, o painel SHALL mostrar seu conteúdo renderizado como Markdown, rolando com o pane. No Workbench, o documento fica na coluna direita e acompanha o cursor da lista. O conteúdo MUST ser relido do disco a cada atualização do painel: a periódica (8 s, só com a aba Specs ou o Workbench visível), a que segue uma tool call que toca a change, a abertura do arquivo, a gravação pelo painel e o fim de uma edição no Helix.

#### Scenario: Abrir a proposta
- **WHEN** a pessoa escolhe proposal.md
- **THEN** o painel mostra o nome do arquivo e seu Markdown renderizado

#### Scenario: Arquivo mudou no disco
- **WHEN** proposal.md está aberto e o agente o reescreve
- **THEN** em até uma atualização periódica o painel mostra o texto novo

#### Scenario: Arquivo sumiu
- **WHEN** o arquivo aberto deixa de existir (change arquivada ou arquivo apagado)
- **THEN** o painel volta à lista e avisa que o arquivo não existe mais

### Requirement: Arquivo grande demais
Um arquivo com mais de 90 000 caracteres SHALL ser exibido cortado nesse limite, com um aviso de que está incompleto e que deve ser aberto no Helix. Para esse arquivo, a edição rápida MUST ficar indisponível, para que nunca se grave um texto cortado.

#### Scenario: Arquivo de 120 000 caracteres
- **WHEN** a pessoa abre um tasks.md de 120 000 caracteres
- **THEN** o painel mostra os primeiros 90 000 caracteres e o aviso, e oferece "helix" mas não "editar aqui"

### Requirement: Abrir um artefato pelo Detalhe
As linhas de artefatos da aba Detalhe (intent, proposal, specs, design, tasks, review) que têm arquivo SHALL ser acionáveis e abrir esse arquivo na sub-aba Docs.

#### Scenario: Tocar em design no Detalhe
- **WHEN** a pessoa toca na linha `design` da aba Detalhe e design.md existe
- **THEN** o painel passa para a sub-aba Docs com design.md aberto

#### Scenario: Tocar em specs com várias capabilities
- **WHEN** a pessoa toca na linha `specs` e a change tem mais de uma spec
- **THEN** o painel passa para a sub-aba Docs mostrando a lista, sem abrir nenhuma spec

### Requirement: Editar no Helix
Com um arquivo aberto, o painel SHALL oferecer uma ação que o abre no Helix: dentro do herdr, num pane em zoom que fecha quando o Helix termina; fora do herdr, no terminal padrão do sistema. Ao fim da edição (pane do herdr fechado, por saída do Helix ou à mão, ou processo do terminal encerrado), o painel MUST reler o arquivo.

#### Scenario: Dentro do herdr
- **WHEN** a sessão roda dentro do herdr e a pessoa aciona "helix" em design.md
- **THEN** o Helix abre design.md num pane em zoom e, quando a pessoa sai do Helix, o pane fecha e o painel mostra o texto salvo

#### Scenario: Sem Helix instalado
- **WHEN** `hx` não está no PATH e a pessoa aciona "helix"
- **THEN** o painel avisa que o Helix não foi encontrado, nada é aberto e a edição rápida continua disponível

#### Scenario: Helix ou herdr falham
- **WHEN** o comando do herdr ou do terminal falha
- **THEN** o painel mostra um aviso com o primeiro trecho do erro e o arquivo continua aberto para leitura e edição rápida

### Requirement: Edição rápida no painel
Com um arquivo aberto, o painel SHALL oferecer uma edição rápida: um campo multilinha com o texto que o arquivo tinha ao começar a edição. Enter grava o texto inteiro e volta à leitura; cancelar volta sem gravar. Mudanças no disco durante a edição MUST NOT alterar o texto do campo.

#### Scenario: Ajuste confirmado
- **WHEN** a pessoa aciona "editar aqui" em tasks.md, muda uma linha e confirma
- **THEN** tasks.md passa a ter o texto do campo e o painel volta a mostrar o arquivo renderizado

#### Scenario: Edição cancelada
- **WHEN** a pessoa aciona "editar aqui", digita e cancela
- **THEN** o arquivo no disco fica igual e o painel volta à leitura

#### Scenario: Gravação sem diferença
- **WHEN** a pessoa confirma um texto idêntico ao do disco
- **THEN** nada é gravado, o painel volta à leitura e não aparece "reconciliar"

#### Scenario: Fim de linha preservado
- **WHEN** o arquivo usa só CRLF e termina com quebra de linha, e a pessoa grava uma edição
- **THEN** o arquivo gravado continua com CRLF e com a quebra de linha final

### Requirement: Edição em curso protege a navegação
Enquanto a edição rápida estiver aberta, trocar de change, de arquivo ou de aba SHALL ser recusado com um aviso para gravar ou cancelar antes, venha o pedido de uma tecla do CODE (`j`, `k`, `1`–`5`, `[`, `]`), de um atalho `<leader>` do prompt ou de um clique, e as teclas de letra do painel MUST NOT capturar o que a pessoa digita no campo. `esc` no campo devolve o teclado ao prompt sem fechar a edição: o texto fica e a navegação continua bloqueada até gravar ou cancelar.

#### Scenario: Atalho de aba do prompt durante a edição
- **WHEN** a pessoa está na edição rápida e tecla `<leader>1` no prompt
- **THEN** a aba não muda, o painel avisa para gravar ou cancelar, e o campo continua com o texto digitado

#### Scenario: j durante a edição
- **WHEN** a pessoa está na edição rápida, com o foco no campo, e tecla `j`
- **THEN** `j` entra no texto do campo e a seleção não muda

#### Scenario: Troca de aba durante a edição
- **WHEN** a edição rápida está aberta, o foco fora do campo, e a pessoa tecla `1` em CODE ou `]`
- **THEN** a aba não muda, o painel avisa para gravar ou cancelar e o campo continua com o texto digitado

#### Scenario: esc na edição rápida
- **WHEN** a pessoa está na edição rápida e tecla `esc`
- **THEN** o teclado volta ao prompt, o texto digitado continua no campo e a edição segue aberta

#### Scenario: Cancelar com a navegação bloqueada
- **WHEN** a pessoa está na edição rápida e aciona "cancelar" pelo clique ou pelo teclado
- **THEN** o painel volta à leitura sem gravar

### Requirement: Não sobrescrever mudanças alheias
A gravação da edição rápida MUST ser recusada quando o arquivo no disco mudou desde o início da edição. O painel SHALL avisar, manter o campo com o texto digitado e oferecer: "sobrescrever" (grava o texto digitado), "recarregar" (descarta o digitado e recomeça com o texto do disco) e "cancelar".

#### Scenario: Agente editou durante a edição rápida
- **WHEN** a pessoa está na edição rápida de proposal.md, o agente reescreve proposal.md e a pessoa confirma
- **THEN** o arquivo fica com o texto do agente, o painel avisa que o arquivo mudou no disco, o campo mantém o texto digitado e aparecem "sobrescrever", "recarregar" e "cancelar"

#### Scenario: Sobrescrever depois do aviso
- **WHEN** depois da recusa a pessoa aciona "sobrescrever"
- **THEN** o arquivo passa a ter o texto digitado

### Requirement: Restringir a edição à pasta da change
O painel MUST ler, gravar e abrir no editor apenas arquivos da lista de planejamento da change ativa selecionada, resolvidos dentro da pasta dela. Specs principais (`openspec/specs/`) e changes arquivadas MUST NOT ser editáveis pelo painel, e o nome do arquivo MUST chegar ao shell só como argumento escapado.

#### Scenario: Caminho fora da change
- **WHEN** o estado do painel aponta para um arquivo que não está na lista de planejamento da change selecionada
- **THEN** o painel não abre nem grava esse arquivo e volta à lista

### Requirement: Pedir reconciliação depois de editar
Depois que um arquivo de uma change muda por uma edição feita pelo painel (edição rápida gravada ou Helix encerrado com o texto diferente do de antes), o painel SHALL mostrar "reconciliar" quando essa change estiver selecionada. Só quando acionada, a ação MUST enviar ao agente o pedido da skill `openspec-update-change` para a change, citando todos os arquivos editados desde a última reconciliação. As pendências de cada change são guardadas separadamente.

#### Scenario: Reconciliar depois de editar o design
- **WHEN** a pessoa grava uma edição em design.md e aciona "reconciliar"
- **THEN** o agente recebe, como pedido da pessoa, o pedido de usar `openspec-update-change` na change, citando design.md, e a ação some

#### Scenario: Dois arquivos antes de reconciliar
- **WHEN** a pessoa edita design.md e tasks.md e então aciona "reconciliar"
- **THEN** o pedido cita os dois arquivos

#### Scenario: Pendência em outra change
- **WHEN** a pessoa edita um arquivo da change A, seleciona a change B e volta para A
- **THEN** "reconciliar" não aparece em B e continua aparecendo em A

#### Scenario: Edição sem reconciliar
- **WHEN** a pessoa grava uma edição e não aciona "reconciliar"
- **THEN** nenhum prompt é enviado ao agente

#### Scenario: Navegar com o Helix aberto
- **WHEN** a pessoa abre um arquivo da change A no Helix, seleciona a change B e então salva e sai do Helix
- **THEN** "reconciliar" passa a aparecer na change A, não na B

#### Scenario: Helix fechado sem mudança
- **WHEN** a pessoa abre um arquivo no Helix e sai sem mudar o texto
- **THEN** a ação "reconciliar" não aparece por causa dessa abertura
