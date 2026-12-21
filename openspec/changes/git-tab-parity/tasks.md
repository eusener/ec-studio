# Tasks

## 1. Comandos

- [ ] 1.1 Criar o ajudante de repositório temporário em `tests/git-repo.ts`, com remoto local e configuração isolada (`GIT_CONFIG_GLOBAL` próprio); verificar que nenhum teste lê o git da máquina.
- [ ] 1.2 Portar `../ec-studio-claude/mods/ec-studio/hooks/git.ts` para `src/git/commands.ts` (D1, D4, D5); verificar com testes de nomes com `*`, `?`, `[` e acentos, e de descarte de arquivo com `git add -N`.
- [ ] 1.3 Trocar a geração de mensagem por `generate.text` (D3), com o contexto da change; verificar com testes de nada em stage, resposta vazia, resposta com coautoria e função ausente, e que nenhuma chamada de criação de sessão é feita (`Host` simulado).
- [ ] 1.4 Testar a fila por repositório e o limite de tempo (D4, D6); verificar que duas ações seguidas não disputam o `index.lock` e que uma leitura presa não trava o painel.

## 2. Status, stash e conflitos

- [ ] 2.1 Desenhar stage, commit, sincronização e sem repositório; verificar com os cenários de "Stage e unstage", "Commit e sincronização", "Remoto de cada ação", "Falhas das ações novas" e "Sem repositório git", em 46 e 100 colunas.
- [ ] 2.2 Fazer a seção Stash com aplicar, pop e descartar por entrada; verificar em repositório com duas entradas.
- [ ] 2.3 Fazer a faixa de operação, os lados, `resolvido`, pedido por arquivo, resolver tudo e revisar merge; verificar em merge, rebase, cherry-pick e revert reais, incluindo os lados invertidos do rebase.
- [ ] 2.4 Fazer a mensagem do merge e o continuar com o campo; verificar com campo escrito antes e durante o merge.

## 3. Branches e worktrees

- [ ] 3.1 Fazer lista, troca, criação, renomeação, exclusão local e remota, `[gone]` e upstream; verificar com um remoto local, incluindo um `pre-receive` que recusa.
- [ ] 3.2 Fazer o menu de merge, rebase, previsão e cherry-pick; verificar com conflito previsto, sem conflito, git anterior ao 2.38 simulado e espera de 20 segundos.
- [ ] 3.3 Fazer a limpeza de mescladas; verificar com branch mesclada, `[gone]` não contida, principal ausente e lista mudando entre os toques.
- [ ] 3.4 Fazer worktrees com estado limpo ou sujo; verificar criação em branch novo e existente, destino ocupado, e remoção da principal, da atual, de uma limpa e de uma só com arquivo não rastreado.

## 4. Commits, tags e clone

- [ ] 4.1 Fazer reverter e emendar com as recusas; verificar cada recusa num repositório real.
- [ ] 4.2 Fazer histórico e blame em arquivos da sessão, abertos no Helix; verificar com renomeação, corte em 5000 linhas e arquivo sem commit.
- [ ] 4.3 Fazer tags e clone; verificar nome inválido, tag existente, clone por `gh` com um CLI simulado que confere o argv, `../x`, e recusa de `ext::`, opção, caminho local e pasta existente.
- [ ] 4.4 Fazer as sub-abas da aba Git, só com as que existem, e o detalhe no Workbench; verificar os cenários de "Detalhe do Git no Workbench" e que com só Status a linha de sub-abas não aparece.
- [ ] 4.5 Atualizar README e ajuda com as teclas; verificar que cada tecla do mapa da aba Git está no README.
- [ ] 4.6 Conferir que nenhuma tecla da aba tem dois sentidos na mesma linha (requisito "Teclas novas no mapa"); verificar com um teste sobre o mapa.
- [ ] 4.7 Rodar `node scripts/check-scenarios.mjs git-tab-parity`; verificar que nenhum cenário fica sem teste ou passo manual.
