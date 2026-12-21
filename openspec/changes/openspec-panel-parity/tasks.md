# Tasks

## 1. Leitura do OpenSpec

- [ ] 1.1 Portar `../ec-studio-claude/mods/ec-studio/hooks/spec/parse.ts` para `src/spec/parse.ts` com `issues` e `alerts`, copiando as fixtures; verificar com testes de lista inline, lista YAML e valores inválidos, e com um INTENT.md gerado aqui lido pelo `parse.ts` da referência (só leitura, com `node`).
- [ ] 1.2 Separar CLI ausente, `openspec list` com erro e pasta sem OpenSpec; verificar com os cenários de "Falhas do CLI openspec".
- [ ] 1.3 Gravar e ler a atividade por sessão (D2), sem duas leituras ao mesmo tempo, com expiração em 5 minutos, limpeza em 7 dias e o arquivo antigo ignorado; verificar com teste de duas sessões e do cenário "Change criada pelo agente".

## 2. Changes, Detalhe e Deps

- [ ] 2.1 Desenhar Changes com barra, chips, revisão, cadeado, vínculos e filtro; verificar com testes de tela em 46 e 100 colunas.
- [ ] 2.2 Desenhar Detalhe com todas as seções, aviso de valores ignorados e artefato que abre em Docs; verificar com os cenários de `openspec-panel` em 46 e 100 colunas.
- [ ] 2.3 Desenhar Deps com estados, ordem, ciclo e capabilities disputadas; verificar com o cenário "Ciclo" e um teste de duas changes na mesma capability.
- [ ] 2.4 Ligar executar, revisar, reconciliar, arquivar, nova change, validar e branch, com os dois toques; verificar que executar, revisar, reconciliar, arquivar e nova change enviam direto, com a skill certa, e que validar e branch não falam com o agente.

## 3. Docs

- [ ] 3.1 Listar e renderizar os arquivos, com corte em 90 000 caracteres e recusa de links simbólicos; verificar com os cenários de listar, ler e arquivo grande.
- [ ] 3.2 Fazer a edição rápida com fim de linha preservado, proteção da navegação e conflito em disco (D5); verificar com os cenários "Agente editou durante a edição rápida" e de restrição à pasta.
- [ ] 3.3 Detectar a mudança feita no Helix e mostrar `reconciliar`; verificar com texto igual (não aparece) e diferente (aparece).

## 4. Skills e agente

- [ ] 4.1 Criar `skills/ec-studio-intent`, `skills/ec-studio-review` e `agents/ec-studio-goldfish.md` com os textos da referência adaptados às ferramentas do OpenCode, e apagar os `ec-spec-*`; verificar que `ec-spec` só aparece no README, no instalador, em `src/extensions.ts` (texto antigo a trocar) e nos testes deles.
- [ ] 4.2 Atualizar as extensões das quatro skills `openspec-*` (D3); verificar com testes de skill sem extensão, já estendida e com o texto antigo.
- [ ] 4.3 Atualizar README e ajuda com o fluxo e a tabela de nomes; verificar criando uma change de teste no OpenCode num repositório temporário, com INTENT.md e REVIEW.md gravados.
- [ ] 4.4 Rodar `node scripts/check-scenarios.mjs openspec-panel-parity`; verificar que nenhum cenário fica sem teste ou passo manual.
