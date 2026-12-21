# Design

## Context

A referência tem `hooks/forge/` (cerca de 2300 linhas, um arquivo por provedor atrás de uma interface comum) e `hooks/issues/`. As fixtures dela foram gravadas dos CLIs reais. `forge/` também contém a leitura do CI, que a change `ci-runs-tab` usa.

## Goals / Non-Goals

**Goals:**

- Uma interface de provedor que CI e release também usem.
- Nunca duplicar uma issue.

**Non-Goals:**

- Cache das issues em disco.

## Decisions

### D1. Portar `forge/` sem o CI

`src/forge/{common,detect,github,gitlab,gitea,index,types}.ts` partem da referência com o `Host` no lugar de `$`. `ci.ts` fica para a próxima change. As escolhas de host e remoto ficam no `store` do plugin, por projeto.

### D2. Fixtures com conferência

As fixtures são copiadas junto com a versão de cada CLI em que foram gravadas. O CLI simulado nos testes confere o argv exato e falha num comando não esperado, para um comando errado não passar com a resposta certa.

### D3. Texto de terceiros

Títulos, corpos e comentários passam por uma limpeza de sequências de controle antes de ir à tela ou ao prompt, e as marcas `issue-data` dentro do texto são neutralizadas. Corpos vão ao CLI por arquivo temporário ou entrada padrão, nunca por shell.

### D4. Aviso de issues prontas

A comparação entre a lista de changes ativas e a de arquivadas roda a cada leitura do OpenSpec, mesmo com a aba escondida. O aviso aparece na linha acima do prompt e no resumo da sidebar.

### D5. Urgência

A leitura de rótulos de urgência fica em `src/issues/urgency.ts`, porque a lista a usa antes de existir a parte do manual.

### D6. De onde vêm os comandos

O argv de cada operação é o de `hooks/forge/{github,gitlab,gitea}.ts` da referência, e as fixtures guardam o argv junto com a resposta. Cada fixture `sintetico-*` foi escrita à mão, e as demais foram gravadas pelos scripts `record-*.sh`, copiados junto. As 1001 issues são geradas no teste. Um cenário coberto só por fixture `sintetico-*` no GitLab ou no Gitea fica listado no README como não conferido num servidor real.

### D7. Valores e ordem

30 segundos por consulta; atualização a cada 60 segundos com a sub-aba à mostra. Pede-se 1001 issues em ordem de criação decrescente, com páginas de 100 no GitLab e 50 no Gitea; a ordem é pedida no comando, não suposta. O corpo no prompt é cortado em 8000 caracteres com `… (cortado)`. O bloco é `<issue-data>`. No GitLab e no Gitea, as mensagens trocam `GitHub` e `gh` pelo nome do provedor e do CLI. A skill citada é `openspec-propose`, que é do OpenSpec e mantém o nome.

### D8. Estado da issue no aviso

Quando uma change ligada sai das ativas e entra nas arquivadas, o painel consulta uma vez só aquelas issues. É a exceção à regra de não consultar com a sub-aba escondida.

## Risks / Trade-offs

- [GitLab e Gitea sem servidor real] → Fixtures gravadas de CLIs reais, argv conferido e aviso no README.
- [Formato do CLI muda] → Campo ausente vira "indisponível" com a causa, nunca lista vazia.
- [Escrever no INTENT.md durante uma edição] → A gravação é recusada e o número fica numa linha fixa.
