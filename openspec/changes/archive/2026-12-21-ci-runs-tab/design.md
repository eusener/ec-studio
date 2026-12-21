# Design

## Context

A referência tem `hooks/ci/` (estado, ações, inputs, pedido e tela, cerca de 1900 linhas) e `hooks/forge/ci.ts`. A interface de provedor vem da change `forge-issues`.

## Goals / Non-Goals

**Goals:**

- Não consultar o provedor à toa.
- Tratar o log como texto não confiável.

**Non-Goals:**

- Mostrar o log em tempo real.

## Decisions

### D1. Portar em três camadas

`src/forge/ci.ts` e as partes de CI dos provedores; `src/ci/state.ts` e `actions.ts`; e a tela. A leitura dos inputs do workflow (`inputs.ts`) é portada como está, com os seus testes.

### D2. Relógio único

Um relógio de 30 segundos decide o que ler: a lista só com a sub-aba à mostra, e os runs acompanhados sempre. A cada batida ele lê os runs acompanhados e, com a sub-aba à mostra, a lista: em toda batida se algo roda, a cada quatro se nada roda. Um run que já veio na lista não é lido de novo. Uma leitura em andamento não começa outra. Como cada janela do OpenCode carrega o plugin, o acompanhamento vale por janela; duas janelas com o mesmo run avisam as duas, o que é aceito.

### D3. Acompanhamento só em memória

Os runs acompanhados não sobrevivem ao reinício do OpenCode, como na referência ao recarregar.

### D4. Detalhe no Workbench

A lista fica à esquerda e o job ou o log à direita. No painel, `l` entra no detalhe e `h` volta, como na spec. No Workbench, `l` e `h` movem o cursor entre as mesmas telas, e a coluna direita mostra a seguinte.

### D5. Log limpo

As sequências de controle saem antes do corte em 200 linhas para a tela e 8000 caracteres para o prompt.

### D6. Bordas de disparo e artefato

Sem upstream não há disparo, porque o provedor não tem a branch. `chave=valor` divide no primeiro `=`. `<run>` é o id do run no provedor; um repositório com subgrupos vira um nome só, com `_` no lugar de `/`; nomes só de pontos são recusados. O log é cortado em 16 MiB na leitura, com aviso.

### D7. Disponibilidade por provedor

A tabela é a da change `provider-ci` da referência (arquivada em 2026-12-20), com as versões dos CLIs em que as fixtures foram gravadas. Ela vai ao README e a um teste.

## Risks / Trade-offs

- [Limite de requisições] → Intervalos de 30 e 120 segundos, e nada com a sub-aba escondida além dos acompanhados.
- [Disparar o workflow errado] → Dois toques e o nome da branch no rótulo.
- [Artefato com nome malicioso] → Cada parte do caminho é reduzida a um nome de pasta seguro, e nada é sobrescrito.
