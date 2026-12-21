# file-browser Specification

## Purpose

Aba Arquivos do ec-studio: navegar pelas pastas do projeto, ver o estado git de cada arquivo, pré-visualizar o conteúdo e levar um arquivo ao Helix ou ao agente sem sair do painel.

## Requirements

### Requirement: Navegação de pastas
A aba Arquivos SHALL listar a pasta atual, começando pela raiz do projeto da sessão: pastas primeiro, depois arquivos, em ordem alfabética, com ícones Nerd Font pelo tipo. `l` ou clique numa pasta entra nela. `h` sobe um nível, mas nunca acima da raiz do projeto. Pastas `.git` e `node_modules` aparecem, mas não são abertas automaticamente.

#### Scenario: Subir na raiz
- **WHEN** a aba está na raiz do projeto e a pessoa tecla `h`
- **THEN** a lista continua na raiz

### Requirement: Badges git
Cada arquivo SHALL mostrar o seu estado git: modificado, novo, removido, em stage, em conflito ou ignorado. O arquivo removido não está na lista; só conta para o badge da pasta. Uma pasta mostra o badge mais grave entre os arquivos dela, nesta ordem: conflito (`!`), removido (`D`), modificado (`M`), novo (`N`), em stage (`S`), ignorado (`I`). Fora de um repositório git, nenhum badge aparece, e a aba funciona.

#### Scenario: Arquivo em conflito
- **WHEN** `src/a.ts` está em conflito de merge
- **THEN** a linha de `src/a.ts` e a da pasta `src` mostram o badge de conflito em `error`

### Requirement: Filtro
A tecla `f` SHALL abrir um campo que filtra, sem diferenciar maiúsculas, as entradas da pasta atual, sem descer às subpastas. O filtro aparece no topo (`filtro: md ×`) e sai com o `×`, gravando vazio ou trocando de pasta ou de aba.

#### Scenario: Filtrar por extensão
- **WHEN** a pessoa filtra por `md` numa pasta com `README.md` e `index.ts`
- **THEN** só `README.md` aparece

### Requirement: Preview numerado
Com o cursor num arquivo de texto, o painel SHALL mostrar o conteúdo com números de linha. No Workbench, o conteúdo fica na coluna direita. Na doca, aparece com `l`, e `h` volta à lista. O conteúdo é relido do disco a cada atualização. Arquivos binários e arquivos acima de 1 MiB MUST mostrar só um aviso, com o tamanho.

#### Scenario: Arquivo binário
- **WHEN** o cursor está numa imagem PNG
- **THEN** o preview diz que o arquivo é binário e mostra o tamanho

### Requirement: Abrir no Helix
A tecla `e` ou o clique em `helix` SHALL abrir o arquivo do cursor no Helix. Dentro do herdr, ele abre num pane em zoom que fecha quando o Helix sai. Fora do herdr, abre no terminal padrão. O mesmo arquivo MUST NOT abrir duas vezes. Sem `hx`, a aba diz que o Helix não foi encontrado.

#### Scenario: Fora do herdr
- **WHEN** a sessão não está no herdr e a pessoa tecla `e` num arquivo
- **THEN** o Helix abre o arquivo no terminal padrão do sistema

### Requirement: Enviar arquivo ao agente
A tecla `y` ou `@` SHALL pôr no prompt do OpenCode a referência `@<caminho relativo>` do arquivo ou da pasta do cursor, sem enviar a mensagem, e devolver o foco ao prompt.

#### Scenario: Referência no prompt
- **WHEN** a pessoa tecla `@` com o cursor em `src/git.ts`
- **THEN** o prompt passa a conter `@src/git.ts`, e o foco está no prompt
