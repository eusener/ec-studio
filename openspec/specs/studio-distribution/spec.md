# studio-distribution Specification

## Purpose

Define como o ec-studio é instalado e aparece no OpenCode: nomes, comandos, links do instalador e a passagem das versões antigas para a atual sem painéis, skills ou atalhos duplicados.

## Requirements

### Requirement: Comandos de barra
O plugin SHALL registrar `/ec-studio` (abre ou fecha o painel), `/ec-workbench` com o atalho `/ec-wb` (abre ou fecha o Workbench) e `/ec-projeto` (resumo do projeto no chat). Os mesmos comandos aparecem na paleta do OpenCode.

#### Scenario: Abrir pelo comando
- **WHEN** a pessoa roda `/ec-studio` com o painel fechado
- **THEN** o painel abre na última aba usada

### Requirement: Instalação por links
O `scripts/install.sh` SHALL ligar o plugin e todas as skills e agentes do repositório em `~/.config/opencode`, ou em `<pasta>/.opencode` com `--project <pasta>`. Rodar de novo MUST NOT mudar nada. Um arquivo ou pasta real no lugar de um link MUST NOT ser sobrescrito: o script avisa e segue.

#### Scenario: Segunda execução
- **WHEN** a pessoa roda o instalador duas vezes
- **THEN** a segunda diz que tudo já está ligado e não altera nada

#### Scenario: Skill própria no lugar
- **WHEN** `~/.config/opencode/skills/ec-studio-review` é uma pasta comum, não um link
- **THEN** o script a deixa como está e avisa

### Requirement: Links quebrados e nomes antigos
O instalador SHALL trocar os links `plugins/ec-studio`, `skills/ec-studio-*` e `agents/ec-studio-*` cujo destino não existe mais, e remover os links `ec-spec-intent`, `ec-spec-review` e `ec-spec-goldfish.md` quando apontam para este projeto: o destino fica dentro da pasta atual do repositório, ou não existe mais e termina em `ec-studio/skills/<nome>` ou `ec-studio/agents/<nome>`. Um nome antigo só sai quando o substituto existe no repositório. Os plugins antigos `plugins/ec-ide` e `plugins/ec-spec`, anteriores ao ec-studio, só saem com `--replace-legacy`. O substituto de `ec-spec-<nome>` é `ec-studio-<nome>`. O script MUST listar o que trocou e removeu.

#### Scenario: Repositório movido
- **WHEN** o link do plugin aponta para `claude-mods/opencode/ec-studio`, que não existe mais, e a pessoa roda o instalador
- **THEN** o link passa a apontar para a pasta atual, e a troca aparece na saída

#### Scenario: Link de outra origem
- **WHEN** `ec-spec-review` é um link para uma pasta de outro projeto
- **THEN** o script não o remove e avisa

#### Scenario: Skill ainda sem substituta
- **WHEN** o repositório ainda tem `skills/ec-spec-review` e não tem `skills/ec-studio-review`
- **THEN** o script liga `ec-spec-review` à pasta atual em vez de removê-la

#### Scenario: Instalação num projeto
- **WHEN** a pessoa roda o script com `--project /tmp/app`
- **THEN** os links ficam em `/tmp/app/.opencode`, e `~/.config/opencode` não muda

### Requirement: Versões do OpenCode
O plugin SHALL funcionar no OpenCode 2.5.1 ou mais novo. Quando um recurso do OpenCode de que ele depende faltar, o plugin MUST avisar uma vez, dizendo o recurso e o que deixa de funcionar, e MUST NOT impedir o OpenCode de abrir.

#### Scenario: Sem painel nativo
- **WHEN** a versão instalada do OpenCode não oferece o painel lateral a plugins
- **THEN** um aviso diz isso, e as abas continuam acessíveis pelo Workbench

#### Scenario: Primeira abertura da versão nova
- **WHEN** a pessoa abre o ec-studio pela primeira vez depois da troca de atalhos
- **THEN** um aviso, uma única vez, diz que o ec-studio agora se abre com `<leader>j` e que o Workbench é `.` dentro dele

### Requirement: Dados guardados
As preferências do painel (aba, recolhido por sessão) SHALL ficar só no armazenamento do próprio plugin e na pasta `opencode-ec-studio` do `$XDG_RUNTIME_DIR`. O plugin MUST NOT ler nem gravar estado do ec-studio do Claude Code.

#### Scenario: Os dois instalados
- **WHEN** a pessoa usa o ec-studio no Claude Code e no OpenCode, no mesmo projeto
- **THEN** a aba escolhida num não muda a do outro

### Requirement: Publicação
O `scripts/release.sh [patch|minor|major]` SHALL, nesta ordem: conferir os tipos, rodar os testes e a conferência da documentação; subir a versão no `package.json`; commitar e criar a tag `ec-studio-v<versão>`; enviar ao `origin`; e criar a página de release com os assuntos dos commits desde a tag anterior. Antes de tudo, ele busca o estado do `origin` (`git fetch --tags`); sem rede, para. Ele só roda no branch `main`, em dia com o `origin/main`, e MUST parar antes de mudar a versão se alguma conferência falhar.

#### Scenario: Teste falhando
- **WHEN** um teste falha durante `scripts/release.sh`
- **THEN** o script para sem mudar o `package.json`, sem commitar e sem criar tag

#### Scenario: Fora do main
- **WHEN** a pessoa roda o script no branch `feat/x`
- **THEN** ele recusa e não muda nada

#### Scenario: Árvore com mudanças alheias
- **WHEN** há arquivos em stage, modificados ou não rastreados (os ignorados não contam) ao rodar o script
- **THEN** ele os lista e para, sem incluí-los no commit da versão

#### Scenario: Base desatualizada
- **WHEN** o `main` local está atrás do `origin/main`, ou os dois divergiram
- **THEN** o script para sem mudar nada e sugere `scripts/update.sh`

#### Scenario: Tag existente
- **WHEN** a tag da versão nova já existe, local ou no `origin`
- **THEN** o script para sem mudar nada e diz a tag

### Requirement: Retomar uma publicação interrompida
Quando o commit e a tag da versão existem só na máquina, porque o envio falhou, rodar o `scripts/release.sh` de novo SHALL enviar essa mesma versão, sem subir outra. O commit e a tag são enviados juntos, ou nenhum dos dois. A retomada só vale com o `HEAD` na própria tag; se uma conferência falhar, nada é enviado.

#### Scenario: Envio falhou
- **WHEN** o envio da `2.1.0` falhou e a pessoa roda o script de novo
- **THEN** ele repete as conferências, envia a `2.1.0` e cria a página, sem criar a `2.1.1`

#### Scenario: Commits depois da tag não enviada
- **WHEN** há commits novos depois de uma tag que só existe na máquina
- **THEN** o script para, diz a tag pendente e mostra como enviá-la ou apagá-la, sem fazer nenhum dos dois

### Requirement: Confirmação da publicação
Antes de mudar a versão, o script SHALL mostrar a versão nova, o `origin` e os commits que entram, e pedir confirmação. Sem terminal interativo, MUST exigir `--yes`. Um agente só passa `--yes` depois de o usuário autorizar aquela versão, na conversa. `--dry-run` faz as conferências, mostra o mesmo resumo e não muda nada.

#### Scenario: Simulação
- **WHEN** a pessoa roda `scripts/release.sh minor --dry-run`
- **THEN** as conferências rodam, o resumo aparece, e nada é alterado nem enviado

### Requirement: Página de release no provedor
A página SHALL ser criada pelo CLI do provedor do `origin` (`gh`, `glab` ou `tea`), reconhecido como na capability `github-issues`, com `EC_FORGE` (`gitlab` ou `gitea`) para um host desconhecido. Sem provedor, sem CLI, com a release já existente ou com falha na criação, o script MUST avisar a causa e o comando para criar à mão, e terminar com sucesso, porque a tag já foi publicada. A última linha da saída diz `página: criada` ou `página: pendente (<causa>)`.

#### Scenario: Sem o CLI do provedor
- **WHEN** o `origin` é de um Gitea e o `tea` não está instalado
- **THEN** a tag é publicada, o script mostra como criar a página à mão e sai com 0

### Requirement: Atualização
O `scripts/update.sh` SHALL trazer a última versão do `origin` por avanço simples e religar plugin, skills e agentes pelo instalador. Com mudanças locais ou histórico divergente, MUST parar sem alterar nada e dizer a causa.

#### Scenario: Mudanças locais
- **WHEN** há arquivos em stage ou modificados no repositório e a pessoa roda o script
- **THEN** ele lista os arquivos e não atualiza

#### Scenario: Versão nova
- **WHEN** o `origin` tem uma versão com uma skill nova
- **THEN** o script avança o branch, liga a skill e pede para reiniciar o OpenCode

#### Scenario: Sem rede ou sem upstream
- **WHEN** o `git fetch` falha, ou o branch atual não tem upstream
- **THEN** o script mostra a primeira linha do erro ou diz que falta o upstream, e não altera nada

### Requirement: Documentação conferida
A conferência da documentação SHALL falhar quando uma tecla ou um atalho do mapa do painel não estiver no README, ou quando o README citar um atalho que o painel não tem. Vale só o que está entre crases nas tabelas da seção `Teclado`, uma tabela por aba e uma para os atalhos do prompt.

#### Scenario: Tecla sem documentação
- **WHEN** o painel ganha uma tecla que o README não cita
- **THEN** a conferência falha e diz a tecla e a aba

### Requirement: Manual técnico do projeto
O repositório SHALL ter um `manual_tecnico/` do próprio ec-studio do OpenCode, com os módulos listados no design (as áreas do painel, mais skills e agentes, e distribuição), criado e validado pela skill `ec-studio-manual-tecnico`. "Atualizado" é o estado que o `manual.py status` dá a cada módulo. O `release.sh` avisa os módulos desatualizados no resumo, sem impedir a publicação.

#### Scenario: Manual aberto no painel
- **WHEN** a pessoa abre a sub-aba Manual no repositório do ec-studio
- **THEN** a lista mostra os módulos, com o mesmo estado que o `manual.py status` informa
