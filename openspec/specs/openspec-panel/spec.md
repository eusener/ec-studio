# openspec-panel Specification

## Purpose

Aba Specs do ec-studio: acompanhar e conduzir as changes do OpenSpec do projeto. Cobre a lista de changes, o detalhe de cada uma, as dependências entre elas, as ações que pedem ao agente as skills do fluxo e a ponte entre a change e o seu branch git.

## Requirements

### Requirement: Sub-abas da aba Specs
A aba Specs SHALL ter as sub-abas Changes, Detalhe, Docs, Deps e, quando o painel a registrar (change `forge-issues`), Issues, nessa ordem, trocadas por `[` / `]` ou pelo clique. A sub-aba usada por último é lembrada na sessão. Sem pasta `openspec/` no projeto, a aba diz isso e sugere `openspec init`. Só a sub-aba Issues continua disponível nesse caso.

#### Scenario: Projeto sem OpenSpec
- **WHEN** o projeto não tem `openspec/` e a pessoa abre a aba Specs
- **THEN** a aba sugere `openspec init`, e só a sub-aba Issues, se existir, continua acessível

### Requirement: Lista de changes
A sub-aba Changes SHALL listar as changes ativas, com a que está em execução primeiro (`●` verde e a atividade: `implementando`, `editando tasks.md`…). Cada linha mostra:
- a barra de tarefas (`sem tarefas` quando o total é 0);
- os chips `I P S D T` (verde pronto, amarelo pronto para escrever, vermelho bloqueado);
- o estado da revisão (`?N` perguntas abertas, `?✓` revisada);
- um cadeado quando depende de change não concluída;
- as issues vinculadas.

`f` filtra pelo nome.

#### Scenario: Change em execução
- **WHEN** o agente está editando o tasks.md da change `add-export`
- **THEN** `add-export` aparece no topo com `●` e `editando tasks.md`

### Requirement: Atualização da aba Specs
A aba SHALL reler o estado do OpenSpec a cada 8 segundos, enquanto ela ou o Workbench estiverem visíveis, e até 2 segundos depois de cada chamada de ferramenta que toca uma change. Duas leituras MUST NOT rodar ao mesmo tempo.

#### Scenario: Change criada pelo agente
- **WHEN** o agente cria a change `fix-login` pela skill `openspec-propose`
- **THEN** `fix-login` aparece na lista logo depois da chamada de ferramenta que criou a pasta

### Requirement: Detalhe da change
A sub-aba Detalhe SHALL mostrar, da change selecionada:
- o objetivo do INTENT.md;
- as dependências;
- as issues vinculadas;
- o branch `feat/<change>`, se existir;
- a barra de progresso;
- os artefatos com as suas dependências (`tasks ⇐ specs, design`);
- a revisão, com as perguntas abertas;
- as tarefas, com as seções concluídas recolhidas.

#### Scenario: Change revisada com perguntas abertas
- **WHEN** o REVIEW.md da change tem 2 perguntas abertas
- **THEN** o Detalhe mostra a seção de revisão com as 2 perguntas

#### Scenario: Atividade antiga
- **WHEN** a última ação do agente numa change foi há mais de 5 minutos
- **THEN** a change deixa de aparecer como em execução

### Requirement: Dependências
A sub-aba Deps SHALL mostrar, para cada change:
- o que ela espera (`⇐`, com o estado: arquivada, em andamento ou não encontrada);
- o que ela bloqueia (`⇒`).

Mostra também a ordem sugerida de execução, com aviso de ciclo, as capabilities tocadas por mais de uma change e o grafo de artefatos da change selecionada.

#### Scenario: Ciclo
- **WHEN** a change `a` depende de `b` e `b` depende de `a`
- **THEN** a sub-aba Deps avisa o ciclo entre `a` e `b`

### Requirement: Executar change
A ação `executar` (`x`) SHALL enviar direto ao agente, como pedido da pessoa, a skill `openspec-apply-change` para a change selecionada. Se ela depende de uma change ainda não concluída, a ação MUST pedir dois toques.

#### Scenario: Executar com dependência pendente
- **WHEN** a change depende de outra ainda ativa e a pessoa tecla `x`
- **THEN** o rótulo vira `executar? x de novo`, e só o segundo `x` pede a skill

### Requirement: Revisar, reconciliar e arquivar
As ações `revisar` (`v`), `reconciliar` (`s`) e `arquivar` (`z`) SHALL enviar direto ao agente, sem passar pelo prompt, o pedido das skills `ec-studio-review`, `openspec-update-change` (citando os arquivos editados) e `openspec-archive-change`. Arquivar MUST pedir dois toques.

#### Scenario: Arquivar
- **WHEN** a pessoa tecla `z` duas vezes na change `add-export`
- **THEN** o agente recebe o pedido da skill `openspec-archive-change` para `add-export`

### Requirement: Nova change e validação
A ação `nova change` (`n`) SHALL abrir um campo; confirmar o campo envia o texto direto ao agente, para a skill `openspec-propose`. A ação `validar` (`y`) SHALL rodar `openspec validate` na change e mostrar o resultado num aviso.

#### Scenario: Validar com erro
- **WHEN** a pessoa tecla `y` numa change com requisito sem cenário
- **THEN** um aviso mostra a primeira falha da validação

### Requirement: Ponte entre change e branch
A tecla `b` SHALL trocar para o branch `feat/<change>` da change selecionada, criando-o a partir do branch atual quando não existir. Com mudanças não commitadas que impeçam a troca, o painel MUST avisar e não trocar.

#### Scenario: Branch inexistente
- **WHEN** a pessoa tecla `b` na change `add-export`, e `feat/add-export` não existe
- **THEN** o branch `feat/add-export` é criado a partir do atual, e o painel troca para ele

#### Scenario: Árvore suja impede a troca
- **WHEN** a troca para `feat/add-export` sobrescreveria mudanças locais
- **THEN** o painel avisa com a primeira linha do erro do git e continua no branch atual

### Requirement: Falhas do CLI openspec
Quando o `openspec` falha, a aba SHALL distinguir três causas, cada uma com a ação sugerida:
- CLI não encontrado (com o comando de instalação);
- `openspec list` com erro (com a primeira linha);
- pasta sem OpenSpec.

#### Scenario: openspec list com erro
- **WHEN** `openspec list --json` sai com erro
- **THEN** a aba mostra a primeira linha do stderr e a sugestão de rodar `openspec doctor`
