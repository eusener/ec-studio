# Design

## Context

A referência tem `hooks/git.ts` (955 linhas) com os comandos e uma tela por seção em `hooks/pane/`. Os testes dela usam um mundo simulado; aqui os testes de comando usam repositórios reais em pastas temporárias, porque o risco está no comportamento do git.

## Goals / Non-Goals

**Goals:**

- Portar comandos e recusas sem reinterpretar.
- Cobrir com git de verdade as ações que apagam ou reescrevem.

**Non-Goals:**

- Interface para rebase interativo.

## Decisions

### D1. Portar os comandos em bloco

`src/git/commands.ts` parte de `hooks/git.ts`, com o `Host` no lugar de `$`. Todo comando usa `--literal-pathspecs`, e `--` antes dos caminhos. A exceção é o `git stash push`, que não recebe caminho: com a opção, o `-u` guarda os arquivos novos sem tirá-los da pasta, e o `pop` depois falha.

### D2. Uma tela por seção

`src/git/{status,conflicts,branches,cleanup,stash,commits,tags,trees,clone}.tsx`, cada uma devolvendo linhas do modelo comum. A ordem das seções é a da referência. No Workbench, a coluna direita mostra o diff do arquivo, os commits da branch ou o commit do cursor. A referência usa uma coluna só no Git; aqui as duas colunas atuais são mantidas porque o usuário pediu a melhor interface para o OpenCode.

### D3. Mensagem por `generate.text`

Usa o modelo padrão do servidor, com 60 segundos de limite. O diff vai cortado no mesmo tamanho da referência. O resultado passa pela limpeza de D6. Se a geração não existir, o painel avisa e a pessoa digita: a sessão auxiliar é removida.

### D4. Uma operação por vez

Uma fila por repositório impede dois comandos que escrevem ao mesmo tempo. Leituras usam `GIT_OPTIONAL_LOCKS=0`, para a atualização periódica não disputar o `index.lock` com o agente.

### D5. Sem prompts escondidos

Comandos de rede rodam com `GIT_TERMINAL_PROMPT=0` e `ssh -o BatchMode=yes`, porque um pedido de senha travaria o painel sem aparecer.

### D6. Valores

Atualização a cada 6 segundos; 20 segundos por leitura e por previsão; 10 minutos para clonar; 60 segundos para a mensagem. O diff do pedido é cortado em 14 000 caracteres, e a tela mostra 400 linhas. A limpeza é a de `cleanMessage` da referência (cercas de código e `Co-Authored-By:`), mais as linhas `Generated with`; palavras no meio do texto não são tocadas. Sem `generate.text`: `geração indisponível: i escreve a mensagem`.

### D7. Textos dos pedidos

Os textos de conflito, resolver tudo e revisar merge são os de `../ec-studio-claude/mods/ec-studio/hooks/agent.ts` (`conflictAsk`, `resolveAllAsk`, `mergeReviewAsk`), sem mudança. As instruções da mensagem de commit e de merge são `SYSTEM`, `MERGE_SYSTEM` e `buildPrompt` de `hooks/git.ts`, também sem mudança; como `generate.text` só recebe um texto, as instruções vêm antes dos dados.

### D8. Clone

`dono/repo` é aceito só com `^[\w.-]+/[\w.-]+$` e `gh`; a recusa de `-`, `.`, `/` e `~` no início vem antes dessa regra, como em `cloneTarget` da referência. Alvo do GitHub, curto ou URL, usa `gh` se ele existe. Sem `hx`, histórico e blame mostram o mesmo aviso da aba Arquivos.

## Risks / Trade-offs

- [Ações destrutivas sobre trabalho real] → Dois toques, recusas da referência e testes com repositórios reais.
- [`generate.text` é experimental] → Fica atrás do `Host`, com aviso quando falta.
- [Repositório grande deixa a atualização lenta] → Leituras com limite de tempo, sem sobreposição.
