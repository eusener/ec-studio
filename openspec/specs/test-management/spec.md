# test-management Specification

## Purpose

A aba Testes do ec-studio roda a suíte do projeto aberto, mostra o resultado, a cobertura, os testes lentos e instáveis e a ligação entre os cenários do OpenSpec e os testes, guardando o histórico em `qualidade/`.

## Requirements

### Requirement: Detecção do runner
Ao abrir a aba Testes num projeto sem `qualidade/config.json`, o painel SHALL detectar o runner pela raiz do projeto, nesta ordem: `claude plugin test` (há `.claude-plugin/plugin.json`), Pest, PHPUnit, Vitest, Jest, pytest e `go test`. Ele grava `qualidade/config.json` e `qualidade/.gitignore` (com `tmp/`), e guarda o config como aprovado. Se nada for detectado, nada é gravado.

#### Scenario: Projeto Laravel com Pest
- **WHEN** a raiz tem `vendor/bin/pest` e não tem `qualidade/config.json`, e a pessoa abre a aba Testes
- **THEN** o painel grava `qualidade/config.json` com o runner `pest` e `qualidade/.gitignore` com `tmp/`, e a aba mostra o comando detectado

#### Scenario: Mod do Claude Code
- **WHEN** a raiz tem `.claude-plugin/plugin.json` e `vendor/bin/pest`
- **THEN** o runner gravado é `claude-plugin`

#### Scenario: Nada detectado
- **WHEN** a raiz não tem nenhum dos marcadores
- **THEN** nenhum arquivo é gravado, e a aba diz `nenhum runner de testes reconhecido: crie qualidade/config.json com o comando`

#### Scenario: Vitest e Jest juntos
- **WHEN** a raiz tem os marcadores do Vitest e do Jest
- **THEN** o config gravado usa o Vitest

#### Scenario: Config detectado já aprovado
- **WHEN** o painel acabou de gravar o config pela detecção e a pessoa tecla `t`
- **THEN** a suíte roda sem pedir confirmação neste OpenCode, e outro computador ainda pediria

### Requirement: Configuração editável
Quando `qualidade/config.json` existe, o painel SHALL usar o que está nele, sem detectar de novo. Os campos são:
- `runner`;
- `formato` do resultado: `junit`, `jest-json`, `go-json` ou `bun-texto`;
- `comando`: argv;
- `args_resultado`: argv que faz o runner gravar o resultado, com `{res}`;
- `comando_cobertura`: argv;
- `args_cobertura`: argv com `{cov}`;
- `formato_cobertura`: `clover`, `json-summary`, `pytest-cov` ou `go-cover`.

O argv final é `comando` + `args_resultado`. No `c`, é `comando_cobertura` + `args_resultado` + `args_cobertura`. Nos dois casos, entra no fim o filtro de `a` ou de `x`. Um config que não é JSON válido, ou que não tem `comando` e `formato`, faz a aba mostrar o erro e não rodar nada.

#### Scenario: Comando ajustado à mão
- **WHEN** o config do Pest tem `comando` trocado por `["vendor/bin/pest", "--parallel"]` e `args_resultado` igual a `["--log-junit", "{res}"]`, e a pessoa tecla `t` (config já aprovado)
- **THEN** o painel roda `vendor/bin/pest --parallel --log-junit qualidade/tmp/resultado.xml`

#### Scenario: Config inválido
- **WHEN** `qualidade/config.json` não é JSON válido
- **THEN** a aba mostra `qualidade/config.json inválido: <primeira linha do erro>`, e `t`, `a`, `x` e `c` não rodam nada

### Requirement: Confirmação de um config que o painel não gravou
Antes de rodar, o painel SHALL comparar o hash do `qualidade/config.json` com os aprovados neste computador, guardados no armazenamento do plugin no OpenCode, fora do repositório. Sem esse armazenamento, ou com ele ilegível, nenhum config conta como aprovado. Um config que o painel não gravou, ou que mudou desde a última aprovação, faz a primeira tecla de execução mostrar o argv completo e pedir dois toques, na janela de confirmação do painel (5 s). O segundo toque aprova esse hash e roda, e o script confere que o config executado é o que tem esse hash. Cada projeto guarda os 20 hashes aprovados mais recentes. Assim, um repositório clonado não executa um comando que a pessoa não viu.

#### Scenario: Config vindo de um clone
- **WHEN** o projeto foi clonado com um `qualidade/config.json` nunca aprovado, e a pessoa tecla `t`
- **THEN** nada roda, e a aba mostra `rodar <argv completo>? t de novo confirma`

#### Scenario: Config aprovado
- **WHEN** a pessoa tecla `t` de novo, logo depois
- **THEN** o hash fica aprovado e a suíte roda; nas próximas vezes `t` roda sem pedir

#### Scenario: Config editado
- **WHEN** a pessoa muda `comando` num config já aprovado e tecla `t`
- **THEN** a aba pede os dois toques de novo

#### Scenario: Config mudou depois da confirmação
- **WHEN** o config muda no disco entre o segundo toque e o começo da execução
- **THEN** nada roda, a aba diz `o config mudou desde a confirmação`, e a próxima tecla pede os dois toques de novo

#### Scenario: Confirmação expirada
- **WHEN** a pessoa tecla `t`, espera mais de 5 segundos e tecla `t` de novo
- **THEN** o segundo toque só arma a confirmação outra vez, sem rodar

### Requirement: Rodar os testes
As teclas SHALL rodar assim:
- `t` roda todos os testes;
- `a` roda os testes do arquivo de teste da linha do cursor, nas sub-abas Execução e Lentos;
- `x` roda só os que falharam na execução mais recente, de qualquer tipo.

Os nomes vão ao filtro do runner como texto literal, sem virar expressão regular, e sem shell. Só roda uma execução por vez no projeto, contando todas as sessões, com no máximo 10 minutos no total (o script encerra a suíte aos 585 segundos, para ter tempo de gravar). A trava de um processo que morreu não conta. Enquanto roda, a aba mostra `rodando <comando curto>…`, e `t`, `a`, `x` e `c` não começam outra. Fechar ou recolher o painel não interrompe a execução.

#### Scenario: Rodar todos
- **WHEN** a pessoa tecla `t` numa aba Testes com runner `pest`
- **THEN** a aba mostra `rodando pest…`, e ao terminar mostra o resultado

#### Scenario: Rodar o arquivo do cursor
- **WHEN** na sub-aba Execução o cursor está em `tests/Feature/LoginTest.php`, ou num teste dele, e a pessoa tecla `a`
- **THEN** só os testes de `tests/Feature/LoginTest.php` rodam

#### Scenario: a fora de um arquivo de teste
- **WHEN** a pessoa tecla `a` nas sub-abas Cobertura ou Specs
- **THEN** nada roda, e a aba diz `a roda o arquivo de teste do cursor, nas sub-abas Execução e Lentos`

#### Scenario: Só os que falharam
- **WHEN** a última execução teve 2 testes falhando e a pessoa tecla `x`
- **THEN** só esses 2 testes rodam

#### Scenario: x sem falhas
- **WHEN** a última execução não teve falhas e a pessoa tecla `x`
- **THEN** nada roda, e a aba diz `nenhum teste falhou na última execução`

#### Scenario: Runner que só roda tudo
- **WHEN** o runner é `claude-plugin` e a pessoa tecla `a` ou `x`
- **THEN** a suíte inteira roda, e a aba avisa `o claude plugin test roda a suíte inteira`

#### Scenario: Tecla durante uma execução
- **WHEN** uma execução está em andamento e a pessoa tecla `t`
- **THEN** nenhuma outra execução começa

#### Scenario: Execução de outra sessão
- **WHEN** outra sessão do OpenCode está rodando os testes deste projeto, e a pessoa tecla `t`
- **THEN** nada roda, e a aba diz `outra execução em andamento neste projeto`

#### Scenario: Painel fechado durante a execução
- **WHEN** a pessoa fecha o painel enquanto os testes rodam e o reabre depois que eles terminam
- **THEN** a aba mostra o resultado dessa execução

#### Scenario: Tempo esgotado
- **WHEN** a suíte ainda roda aos 585 segundos
- **THEN** o runner e os processos filhos dele são encerrados, a execução fica gravada com os testes lidos até ali, e a aba diz `a execução passou de 10 minutos`

#### Scenario: Claude Code e OpenCode juntos
- **WHEN** o ec-studio do Claude Code está rodando os testes do projeto e a pessoa tecla `t` no OpenCode
- **THEN** nada começa, e a aba diz que há outra execução em andamento

#### Scenario: Trava de processo morto
- **WHEN** `qualidade/tmp/rodando.lock` cita um processo que não existe mais e a pessoa tecla `t`
- **THEN** a suíte roda

#### Scenario: Script morto sem gravar
- **WHEN** o script é encerrado de fora antes de gravar
- **THEN** a aba diz que a execução não terminou, mantém o resultado anterior e aceita `t` de novo

### Requirement: Resultado da execução
Ao fim de uma execução, a sub-aba Execução SHALL mostrar a linha `<p> passaram · <f> falharam · <s> pulados · <duração>`. Abaixo vêm os arquivos de teste, primeiro os que têm falha. A tecla `l` abre a lista dos testes do arquivo, e o cursor num teste que falhou mostra a primeira linha da mensagem da falha. Se o comando sair com erro e nenhum resultado for lido, a aba mostra as primeiras linhas da saída.

#### Scenario: Suíte com falha
- **WHEN** uma execução tem 40 testes passando e 2 falhando em `tests/Feature/LoginTest.php`
- **THEN** a linha diz `40 passaram · 2 falharam · 0 pulados · <duração>`, e `tests/Feature/LoginTest.php` é o primeiro arquivo da lista

#### Scenario: Comando quebrado
- **WHEN** o comando sai com o código 255 e não grava resultado
- **THEN** a aba mostra `o comando saiu com 255 sem resultado` e as primeiras linhas da saída

### Requirement: Falha enviada ao agente
Com o cursor num teste que falhou, `y` (ou `@`) SHALL mandar ao prompt da sessão o nome do teste, o arquivo e a mensagem completa da falha, pedindo a causa e a correção, como o `y` das outras abas.

#### Scenario: y numa falha
- **WHEN** o cursor está no teste `login com senha errada` que falhou, e a pessoa tecla `y`
- **THEN** o prompt recebe o nome do teste, o arquivo e a mensagem da falha

### Requirement: Cobertura
`c` SHALL rodar todos os testes com cobertura. A sub-aba Cobertura mostra três coisas:
- a cobertura de linhas total, com uma casa decimal e vírgula;
- a diferença em pontos percentuais para a execução com cobertura anterior (`+1,2 pp` ou `-0,8 pp`), só quando as duas usaram o mesmo runner e o mesmo argv de cobertura;
- cada arquivo de código com a sua porcentagem, dos menos cobertos para os mais.

Se o runner não gravar a cobertura e a causa for reconhecida, a aba diz o que falta instalar. Se a causa não for reconhecida, diz que o comando não gravou a cobertura e mostra o começo da saída.

#### Scenario: Cobertura com histórico
- **WHEN** a execução com cobertura anterior deu 71,4% e a nova dá 72,6%, com o mesmo argv
- **THEN** a sub-aba mostra `72,6% das linhas · +1,2 pp`

#### Scenario: Comando de cobertura mudou
- **WHEN** o argv de cobertura mudou desde a execução com cobertura anterior
- **THEN** a sub-aba mostra só a porcentagem, com `sem comparação: o comando mudou`

#### Scenario: Sem ferramenta de cobertura
- **WHEN** o runner é `pest` e o PHP não tem xdebug nem pcov
- **THEN** a sub-aba diz `cobertura indisponível: instale xdebug ou pcov`, e o resultado dos testes é mostrado do mesmo jeito

#### Scenario: Runner sem cobertura
- **WHEN** o runner é `claude-plugin` (ou o config não tem `comando_cobertura`) e a pessoa tecla `c`
- **THEN** nada roda, e a sub-aba Cobertura diz `cobertura indisponível: o claude plugin test não mede cobertura` (ou `o config não tem comando_cobertura`)

#### Scenario: Causa desconhecida
- **WHEN** o comando de cobertura termina sem gravar o arquivo de cobertura, com uma saída que o painel não reconhece
- **THEN** a sub-aba diz `o comando não gravou a cobertura` e mostra as primeiras linhas da saída

### Requirement: Testes lentos
A sub-aba Lentos SHALL mostrar os 10 testes mais lentos da última execução `todos`, do mais lento para o menos, com o tempo de cada um e o arquivo. A execução com cobertura fica de fora porque deixa tudo mais lento. Sem nenhuma execução `todos`, ela diz `nenhuma execução completa ainda: t roda todos os testes`.

#### Scenario: Os mais lentos
- **WHEN** a última execução `todos` teve um teste de 4,2 s e os outros abaixo de 1 s
- **THEN** o teste de 4,2 s é o primeiro da sub-aba Lentos

#### Scenario: Sem execução completa
- **WHEN** o histórico só tem execuções de `a` e `x`
- **THEN** a sub-aba Lentos diz `nenhuma execução completa ainda: t roda todos os testes`

### Requirement: Testes instáveis
Abaixo dos lentos, a sub-aba Lentos SHALL listar os testes instáveis: os que trocaram de resultado pelo menos duas vezes nas 10 execuções completas (`todos` ou `cobertura`) mais recentes em que rodaram, em ordem de data. Por exemplo, passou, falhou e passou de novo. Uma troca só é um conserto ou uma regressão, e não instabilidade. Execuções de `a` e `x` não contam, e as execuções em que o teste foi pulado também não. Cada um mostra quantas vezes passou e falhou. Um teste é o mesmo quando o arquivo e o nome são os mesmos.

#### Scenario: Teste que alterna
- **WHEN** nas últimas 10 execuções completas o teste `envia o e-mail` passou 7 vezes e falhou 3, com as falhas espalhadas entre as passagens
- **THEN** ele aparece entre os instáveis com `7 passaram · 3 falharam`

#### Scenario: Teste sempre quebrado não é instável
- **WHEN** um teste falhou nas 10 execuções completas
- **THEN** ele não aparece entre os instáveis

#### Scenario: Falha consertada não é instável
- **WHEN** um teste falhou nas 3 execuções completas mais antigas e passou em todas as seguintes, incluindo uma execução `x` no meio
- **THEN** ele não aparece entre os instáveis

### Requirement: Cenários do OpenSpec com teste
A sub-aba Specs SHALL listar cada spec principal e cada change ativa do OpenSpec, com `<k> de <n> cenários com teste`. A tecla `l` abre a lista dos cenários sem teste.

O que conta como cenário:
- numa change, os cenários dos requisitos ADDED e MODIFIED, sem repetir um nome; os de REMOVED não entram;
- um cenário tem teste quando o título de algum teste da última execução completa começa com o nome do cenário, sem distinguir maiúsculas nem a forma Unicode dos acentos.

Sem execução completa, a sub-aba lista os cenários sem a contagem e diz `nenhuma execução completa ainda`. Sem OpenSpec no projeto, diz `este projeto não usa OpenSpec`.

#### Scenario: Cenário pelo nome do teste
- **WHEN** a spec `github-issues` tem o cenário `Lote com filtro`, e a última execução completa teve o teste `lote com filtro: one issue per visible problem`
- **THEN** esse cenário conta como coberto

#### Scenario: Change com cenários sem teste
- **WHEN** a change ativa `add-export` tem 5 cenários em requisitos ADDED e MODIFIED, e só 3 com teste
- **THEN** a linha dela diz `3 de 5 cenários com teste`, e `l` mostra os 2 que faltam

#### Scenario: Projeto sem OpenSpec
- **WHEN** a raiz do projeto não tem `openspec/`
- **THEN** a sub-aba Specs diz `este projeto não usa OpenSpec`

### Requirement: Histórico em qualidade/
Cada execução SHALL ser gravada em `qualidade/execucoes/<AAAA-MM-DDTHH-MM-SS-mmm>.json`, no formato normalizado: runner, comando, tipo, duração, código de saída, testes e, se houver, cobertura. A gravação é atômica, então o arquivo só aparece completo. O painel guarda as 30 execuções mais recentes e apaga as mais antigas, mas nunca apaga a última `todos` nem a última `cobertura`. Ao abrir a aba, e com `r`, ele lê o histórico de lá.

#### Scenario: Aba aberta depois de reiniciar
- **WHEN** a sessão recomeça e a pessoa abre a aba Testes num projeto com execuções em `qualidade/execucoes/`
- **THEN** a aba mostra o resultado da execução mais recente, sem rodar nada

#### Scenario: Mais de 30 execuções
- **WHEN** a 31ª execução é gravada, e a mais antiga não é a última `todos` nem a última `cobertura`
- **THEN** a mais antiga é apagada, e ficam 30

#### Scenario: Última completa preservada
- **WHEN** as 30 execuções mais recentes são todas de `a` e `x`, e a última `todos` é mais antiga que elas
- **THEN** a última `todos` continua em `qualidade/execucoes/`

### Requirement: Teclas f, e e r da aba Testes
Na aba Testes, `f` SHALL filtrar a lista da sub-aba à mostra pelo texto digitado. `e` abre no Helix o arquivo da linha do cursor:
- o arquivo de teste, em Execução e Lentos;
- o arquivo de código, em Cobertura;
- o `spec.md`, em Specs.

`r` relê `qualidade/` sem rodar nada.

#### Scenario: e na sub-aba Cobertura
- **WHEN** o cursor da sub-aba Cobertura está em `app/Http/Login.php` e a pessoa tecla `e`
- **THEN** `app/Http/Login.php` abre no Helix

### Requirement: Testes no Workbench
No Workbench, a coluna direita da aba Testes SHALL mostrar o item do cursor:
- a mensagem completa da falha de um teste;
- a lista de testes de um arquivo;
- a cobertura de um arquivo, com as faixas de linhas sem cobertura quando o formato as traz;
- os cenários sem teste de uma spec.

#### Scenario: Falha no Workbench
- **WHEN** o Workbench está aberto na aba Testes com o cursor num teste que falhou
- **THEN** a coluna direita mostra a mensagem completa da falha
