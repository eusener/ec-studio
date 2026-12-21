# Proposal

## Why

O git é a área mais usada do painel e a que mais cresceu na versão do Claude. Sem ela, quem usa o OpenCode volta ao terminal para operações comuns.

## What Changes

- Merge: previsão de conflitos, `--no-commit`, mensagem com IA e revisão pelo agente.
- Conflitos: pedido para resolver todos, com os dois lados e os commits.
- Commits: reverter, emendar com recusas, cherry-pick e marca dos não enviados.
- Branches: apagar remota, `[gone]`, limpar mescladas e upstream.
- Arquivos: histórico e blame no Helix, descarte que respeita `git add -N` e nomes literais.
- Tags, clonar e estado sem repositório.
- Stash por entrada: aplicar, pop e descartar.
- Worktrees limpas ou sujas, com remoção forçada em segundo par de toques.
- A mensagem de commit usa a geração de texto do OpenCode, sem sessão auxiliar.

## Capabilities

### New Capabilities

- `git-workflow`: ciclo de versionamento na aba Git
- `git-worktrees`: ver, criar e remover worktrees

### Modified Capabilities

Nenhuma.

## Impact

- `src/git.ts` (386 linhas) e `src/pane/git.tsx` viram `src/git/`.
- Usa `git`, `hx` e, para clonar do GitHub, `gh`.
