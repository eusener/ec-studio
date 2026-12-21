# Design

## Context

A referência separa leitura (`spec/parse.ts`, 425 linhas), estado (`spec/state.ts`) e telas (`changes`, `detail`, `docs`, `deps`). Aqui a leitura está em `src/openspec.ts` (436 linhas) e as telas em `src/pane/spec.tsx` (906). O plugin tem uma parte servidor (`src/index.ts`) e uma parte TUI, em processos diferentes: a atividade passa por um arquivo.

## Goals / Non-Goals

**Goals:**

- Ler INTENT.md do mesmo jeito nos dois agentes.
- Manter a edição segura diante do agente editando o mesmo arquivo.

**Non-Goals:**

- Consultar issues ou alertas pela rede.

## Decisions

### D1. Portar a leitura e comparar com fixtures

`src/spec/parse.ts` parte do arquivo da referência. As fixtures dos testes dela (só o conteúdo dos arquivos de change) são copiadas para `tests/fixtures/spec/`, para os dois lados lerem igual.

### D2. Atividade por sessão

O arquivo de atividade passa a `opencode-ec-studio/<sessão>/activity.json`, gravado pelo hook de ferramentas com o `sessionID`. Hoje há um só arquivo para a máquina, e duas sessões se misturam. A TUI o relê a cada 2 segundos com a aba à mostra e, quando muda, relê o OpenSpec; sem mudança, vale a releitura de 8 segundos. Uma atividade com mais de 5 minutos não conta como execução, o que cobre um travamento. A TUI lê só a pasta da sessão aberta; o arquivo antigo, único por máquina, é ignorado. Pastas sem mudança há 7 dias são apagadas na carga do plugin.

### D3. Extensão das skills

A extensão é posta na skill ao registrar e, se a skill chegou sem ela, no resultado da ferramenta. O texto parte de `../ec-studio-claude/mods/ec-studio/hooks/spec/skill-ext.ts`, com os nomes `ec-studio-*`, e fica em `src/extensions.ts`. O marcador é o título `## Extensão do mod ec-studio`: se ele já está no texto, nada é acrescentado. Um trecho que começa em `## Extensão do mod ec-spec` é trocado pelo novo. Os dois caminhos usam a mesma função.

### D4. Goldfish só com leitura

O agente continua declarado em `agents/ec-studio-goldfish.md` e na parte servidor, com só a ferramenta de leitura ligada e as demais negadas. O texto vem de um lugar só, `src/extensions.ts`, e um teste confere que o arquivo é igual.

### D5. Docs fora da pasta da change

A escrita resolve links e recusa qualquer caminho fora da pasta da change; grava em arquivo temporário e renomeia, comparando antes o hash do conteúdo lido. O nome vem sempre da lista calculada pelo plugin, e a conferência de link e de caminho real é refeita logo antes de gravar. Resta uma janela de milissegundos entre comparar e renomear, aceita como na referência; `rename` troca um link criado nesse intervalo sem escrever no destino dele.

## Risks / Trade-offs

- [A atividade chega com até 2 segundos de atraso] → O estado do OpenSpec também é relido ao fim de cada turno.
- [Skills `openspec-*` instaladas em outro nível podem não passar pelo registro] → O segundo caminho, no resultado da ferramenta, cobre isso.

## Migration Plan

O instalador da change `native-panel-foundation` já remove os links `ec-spec-*`. O README traz a tabela de nomes antigos e novos.
