# tech-manual Specification

## Purpose

O Manual Técnico de um projeto: páginas HTML por módulo, resumos com problemas por urgência, benchmarks e um índice, mantidos por subagentes e por um script determinístico que vêm no plugin ec-studio e servem a qualquer projeto.

## Requirements

### Requirement: Skill do manual no plugin
O plugin ec-studio SHALL trazer a skill `ec-studio-manual-tecnico` com o script, as referências e os templates do manual. A skill MUST aceitar os modos `status`, `atualizar <NN…|alterados|todos>`, `indice`, `novo-modulo <nome>`, `benchmark <change>` e `criar`, com os fluxos descritos na própria skill.

#### Scenario: Atualizar pela skill
- **WHEN** a pessoa envia `use a skill ec-studio-manual-tecnico: atualizar 05`
- **THEN** o agente segue o fluxo de atualização para o módulo 05: gera o prompt, dispara o subagente, valida, revisa o consolidado, marca e regenera o índice

#### Scenario: Script do plugin
- **WHEN** o agente segue qualquer modo da skill
- **THEN** ele roda o `manual.py` da pasta da skill no plugin, não uma cópia do projeto

### Requirement: Configuração do manual por projeto
O script SHALL ler de `manual_tecnico/dados/config.json`, quando existir: os repositórios (nome e caminho relativo à raiz), as raízes de domínio da cobertura, a stack e os comandos proibidos do prompt, as métricas do índice, padrões de segredo extras e o limiar de desatualizado (padrão 3). Campo ausente usa o padrão neutro, campo a campo; nada do corePlatform entra num projeto com `config.json`.

#### Scenario: Projeto Python
- **WHEN** o `config.json` declara um repositório `app` em `.` e as raízes `src/app/`
- **THEN** `cobertura` lista os arquivos de `src/app/` sem módulo, e o prompt do subagente descreve a stack do `config.json`

#### Scenario: Configuração parcial
- **WHEN** o `config.json` só declara `repositorios`
- **THEN** o prompt diz que a stack não foi descrita, sem citar Laravel nem Next.js, e o limiar é 3

### Requirement: Valores do projeto conferidos
Antes de passá-los ao `git` ou ao sistema de arquivos, o script SHALL conferir os valores do `modulos.json` e do `config.json`: um `analisado` precisa ser um hash hexadecimal de 7 a 40 caracteres, e caminhos e globs precisam ser relativos e ficar dentro da raiz depois de resolvidos. Um valor que falha é erro de validação e não é usado. Os comandos `git` levam `--` antes de caminhos.

#### Scenario: Hash suspeito
- **WHEN** o `modulos.json` traz o `analisado` `--output=/tmp/x` para o lado `backend`
- **THEN** o script não roda `git diff` com esse valor, e a validação acusa `analisado inválido no módulo 03`

### Requirement: Análise que o git não acha
Quando o commit `analisado` de um lado não existe mais (rebase, clone raso) ou o `git diff` falha, o `painel` SHALL marcar o módulo com alterações desconhecidas, em vez de 0, e pôr o erro em `validacao`, sem derrubar o resto da saída.

#### Scenario: Commit sumido
- **WHEN** o `analisado` do módulo 04 aponta um commit que não existe no repositório
- **THEN** o módulo 04 vem com `alteracoes: null` e o aviso `commit de análise não encontrado`, e os outros módulos vêm normais

### Requirement: Configuração inválida
Um `config.json` que não é JSON válido SHALL fazer o script sair com código 3 e `config.json inválido: <primeira linha do erro>`, sem traceback. Um campo desconhecido é aviso de validação; um repositório cujo caminho não existe ou uma regex de segredo que não compila são erros de validação, e os outros padrões seguem valendo.

#### Scenario: Regex inválida
- **WHEN** o `config.json` traz o padrão de segredo `tok_[`
- **THEN** `validar` acusa `regex inválida em segredos[0]` e continua varrendo com os padrões fixos

### Requirement: Manual existente sem configuração
Sem `config.json`, o script SHALL usar os seus valores padrão (repositórios do `modulos.json`, raízes Laravel, stack, regras e métricas do corePlatform, `excluir` só no lado `backend`), e MUST NOT criar nem alterar arquivos do manual para isso. "Mesmo resultado" quer dizer a saída igual byte a byte à do script original, com a data de geração fixada.

#### Scenario: Manual do corePlatform
- **WHEN** o plugin lê um `manual_tecnico/` no formato do corePlatform, sem `config.json`
- **THEN** `status`, `cobertura`, `indice`, `validar` e `prompt` dão a mesma saída e o mesmo `index.html` que a cópia do corePlatform daria

### Requirement: Raiz do manual
O script SHALL procurar `manual_tecnico/` na pasta dada por `--raiz` (ou, sem ela, na raiz do git da pasta em que roda) e, não achando ali, nas subpastas de primeiro nível dela, em ordem alfabética, ficando com a primeira. Sem achar, MUST sair com código 2 e a mensagem `manual_tecnico/ não encontrado`, sem traceback.

#### Scenario: Manual numa subpasta
- **WHEN** o script recebe `--raiz` de um repositório que tem `corePlatform/manual_tecnico/`
- **THEN** ele usa `corePlatform/` como raiz do manual

#### Scenario: Sem manual
- **WHEN** o script roda num repositório sem `manual_tecnico/`
- **THEN** ele sai com código 2 e diz `manual_tecnico/ não encontrado a partir de <raiz>`

### Requirement: Saída do painel
O subcomando `painel --json` SHALL imprimir, numa só chamada, um JSON com: o `HEAD` de cada repositório, os módulos (número, título, arquivo, alterações somadas dos lados, arquivos alterados com o lado, se está desatualizado, problemas por urgência), os críticos sem repetição, os benchmarks (do mais recente ao mais antigo), a contagem por urgência, a cobertura (no mesmo formato de `cobertura --json`) e a validação (erros e avisos). Nenhum dos dois MUST alterar arquivos.

#### Scenario: Leitura do painel
- **WHEN** o manual tem 3 módulos, o 05 com 4 arquivos alterados e 1 problema crítico, e um benchmark
- **THEN** o JSON traz o 05 como desatualizado, o crítico na lista e a contagem, e o benchmark, e o `git status` do projeto não muda

### Requirement: Tema neutro do manual novo
O plugin SHALL trazer os assets de um manual novo: um `style.css` neutro com tema claro e escuro, sem logotipo e com fontes do sistema, o `diagramas.js` e os templates de módulo e de benchmark. Criar um manual MUST copiá-los para `manual_tecnico/assets/` do projeto, que passa a ser o tema dele.

#### Scenario: Manual novo abre sem internet
- **WHEN** a pessoa abre o `index.html` de um manual novo direto do disco, sem internet
- **THEN** a página aparece com o tema neutro, sem pedir fontes ou imagens externas, exceto o Mermaid dos diagramas

### Requirement: Criar um manual
O modo `criar` da skill SHALL levar o agente a ler o código, propor o `config.json` e os módulos iniciais (número, título, escopo) e só gravar depois de a pessoa confirmar. Depois de gravar `config.json` e `modulos.json`, ele copia os assets do tema neutro, regenera o índice e para: MUST NOT gerar páginas de módulo, que vêm depois por `atualizar`.

#### Scenario: Confirmação antes de gravar
- **WHEN** a pessoa envia `use a skill ec-studio-manual-tecnico: criar` num projeto sem manual
- **THEN** o agente mostra a configuração e os módulos propostos e não grava nada antes da resposta

#### Scenario: Criar não gera páginas
- **WHEN** a pessoa confirma 6 módulos propostos
- **THEN** o agente grava a configuração, os assets e o índice, não dispara subagentes, e diz que `atualizar todos` gera as páginas (~90 min, ~1,5 milhão de tokens)

### Requirement: Manual só lê código
O painel SHALL rodar só o `manual.py` e o `xdg-open`. A skill e o prompt do subagente MUST proibir migrations, seeders, testes, comandos de banco e os comandos de `proibidos` do `config.json`. A proibição ao agente é uma instrução, não um bloqueio: o mod não intercepta comandos.

#### Scenario: Regras no prompt
- **WHEN** o `config.json` lista `php artisan tinker` como proibido e o script gera o prompt de um módulo
- **THEN** o prompt proíbe `php artisan tinker`, migrations, seeders, testes e comandos de banco

### Requirement: Sem segredos no manual
O `validar` SHALL continuar varrendo as páginas, os resumos, o consolidado e os benchmarks por padrões de segredo, e o `config.json` MAY acrescentar padrões. Os padrões fixos são: token Sanctum, chave AWS (`AKIA…`), chave OpenAI (`sk-…`), `Bearer` literal e chave privada PEM. Cada linha é varrida até 10 000 caracteres. Um segredo encontrado é erro de validação com arquivo, linha e o rótulo do padrão, e o valor MUST NOT aparecer em nenhuma saída.

#### Scenario: Chave na página
- **WHEN** uma página de módulo contém uma chave `AKIA…` da AWS
- **THEN** `validar` acusa erro com o arquivo e a linha, e a saída não mostra a chave

### Requirement: Segredo nos problemas do painel
No `painel --json`, o texto e a evidência de um problema que casa com um padrão de segredo SHALL sair com o trecho trocado por `[segredo omitido]`.

#### Scenario: Chave num problema
- **WHEN** a evidência de um problema crítico traz uma chave `AKIA…`
- **THEN** o crítico sai no `painel --json` com `[segredo omitido]` no lugar da chave

### Requirement: Trocar o tema de um manual
O tema de um manual SHALL ser o `manual_tecnico/assets/style.css` dele: `indice` e `validar` MUST NOT copiar, sobrescrever nem exigir os assets neutros num manual que já existe, e as páginas apontam `assets/style.css` com o parâmetro `?v=` que o projeto mantiver.

#### Scenario: Tema próprio
- **WHEN** um projeto trocou o `style.css` do manual por um com outras cores e roda `indice`
- **THEN** o `index.html` regenerado usa o `style.css` do projeto, e nenhum asset neutro é copiado

### Requirement: Skill sem texto do corePlatform
O `SKILL.md`, as referências e o prompt da skill no plugin SHALL ser genéricos. Eles MUST NOT citar o corePlatform, o coreFrontend, o OceanBlue, o hook `guard-destructive-db` nem o CLAUDE.md de outro projeto, e MUST NOT mandar procurar fora dos repositórios do `config.json`. O que é específico do corePlatform fica só nos valores padrão do script.

#### Scenario: Benchmark noutro projeto
- **WHEN** a pessoa pede o benchmark de `add-export` num projeto com um repositório
- **THEN** o agente procura a change em `openspec/changes/` e `openspec/changes/archive/` desse repositório
