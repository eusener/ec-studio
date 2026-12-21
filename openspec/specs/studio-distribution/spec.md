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
