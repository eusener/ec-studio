# diff-review Specification

## Purpose

Aba Diffs do ec-studio: ver o que mudou no working tree e no stage, ler o diff colorido de cada arquivo e levá-lo ao Helix ou à revisão do agente.

## Requirements

### Requirement: Lista de arquivos modificados
A aba Diffs SHALL listar os arquivos com mudança no working tree ou no stage, cada um com o caminho relativo e a contagem `+N -M`. Arquivos novos não rastreados entram com a contagem das linhas. Sem mudanças, a lista diz que não há diffs.

#### Scenario: Dois arquivos modificados
- **WHEN** `a.ts` tem 3 linhas novas e 1 removida
- **THEN** a linha de `a.ts` mostra `+3 -1`

### Requirement: Diff colorido
Ao acionar um arquivo, o painel SHALL mostrar o diff com as linhas adicionadas em `success`, as removidas em `error` e os cabeçalhos dos trechos em `subtle`. Na doca, o diff substitui a lista, e `h` volta à lista. No Workbench, o diff fica na coluna direita e acompanha o cursor. O diff é relido a cada atualização do painel.

#### Scenario: Diff no Workbench
- **WHEN** a pessoa desce o cursor de `a.ts` para `b.ts` no Workbench
- **THEN** a coluna direita passa a mostrar o diff de `b.ts`

### Requirement: Filtro de diffs
A tecla `f` SHALL filtrar a lista pelo caminho, sem diferenciar maiúsculas, com o mesmo comportamento do filtro da aba Arquivos.

#### Scenario: Filtrar por pasta
- **WHEN** a pessoa filtra por `tests/`
- **THEN** só os diffs com `tests/` no caminho aparecem

### Requirement: Helix e agente a partir do diff
A tecla `e` SHALL abrir no Helix o arquivo do cursor ou do diff aberto. A tecla `y` ou `@` SHALL pôr no prompt o pedido `Revise o diff de @<caminho> `, sem enviar, e devolver o foco ao prompt.

#### Scenario: Revisar com o agente
- **WHEN** a pessoa tecla `y` no diff de `src/a.ts`
- **THEN** o prompt passa a conter um pedido para revisar o diff de `@src/a.ts`, e o foco está no prompt
