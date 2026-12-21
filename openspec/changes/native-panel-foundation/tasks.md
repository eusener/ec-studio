# Tasks

## 1. Protótipo e base de testes

- [x] 1.1 Mostrar ao usuário as mudanças pendentes de `src/index.ts`, `src/tui.tsx` e `types/opencode.d.ts` e pedir autorização para um commit só com esses três arquivos (`fix: adapta comandos e teclas à API do OpenCode 2.5`), separado do commit de `openspec/`; verificar com `git show --stat`. Sem a autorização, parar: as tarefas seguintes mexem nos mesmos arquivos.
- [ ] 1.2 Fazer o protótipo de D1 num plugin separado em `docs/prototipo/` (apagado ao fim da tarefa) e registrar em `docs/opencode-api.md` o resultado de cada item: abrir, foco, `esc`, tela cheia, largura, teclas soltas, leitura e escrita no prompt, `generate.text`, clique em `session.composer.top` e na sidebar, outro painel aberto e `<leader>0` a `<leader>7` na configuração padrão; verificar rodando-o no OpenCode 2.5.1 contra o critério de aprovação de D1. Se um item obrigatório falhar, parar e perguntar ao usuário.
- [ ] 1.3 Listar em `docs/inventario-1.0.md` toda ação, tecla e botão da versão atual, por aba; incluindo badges, diálogos e textos de estado; verificar que cada `KeymapCommand`, `on*`, diálogo e coluna de linha de `src/tui.tsx` e `src/pane/` está na lista.
- [ ] 1.4 Adicionar as dependências de desenvolvimento e os scripts `check` e `test`, com um teste de tela mínimo e testes do comportamento atual das ações de Git e Specs que a tarefa 2.4 vai mover, e das de Arquivos e Diffs (os 6 testes atuais só cobrem funções puras); verificar que `npm run check` e `npm test` passam.
- [ ] 1.5 Escrever `scripts/check-scenarios.mjs <change>`: cada `#### Scenario:` das specs da change precisa estar no título de um teste (`<capability> · <cenário>`) ou num passo de `docs/roteiro-manual.md`; verificar com um cenário sem teste, que deve ser listado com saída 1.

## 2. Camada de acesso e estado

- [ ] 2.1 Criar `src/host.ts`, `src/host-opencode.ts` e `tests/host-fake.ts` (D4), completar `types/opencode.d.ts` com o que o protótipo confirmou; verificar com testes do `Host` simulado e `npm run check`.
- [ ] 2.2 Implementar `prompt.fill`, `read` e `submit` (D5) e trocar os envios de arquivo, diff e conflito; verificar com testes dos cenários de `agent-requests` e à mão no OpenCode.
- [ ] 2.3 Portar o modelo de linhas, cursor e dois toques de `../ec-studio-claude/mods/ec-studio/hooks/pane/cursor.ts` e `confirm.ts` para `src/pane/`; verificar com testes de volta nas pontas, cancelamento por tecla e por 5 segundos.
- [ ] 2.4 Separar o estado por área (D6) e passar as ações de Arquivos, Diffs, Git, Specs e Projeto de `src/tui.tsx` para módulos próprios sem mudar comportamento; verificar que os testes atuais passam e que `src/tui.tsx` não chama git, openspec nem arquivos e tem menos de 300 linhas.
- [ ] 2.5 Guardar as preferências (D11) e o aviso único de recurso ausente e de troca de atalhos; verificar com testes de "Dados guardados" e "Versões do OpenCode".

## 3. Painel, Workbench e resumo

- [ ] 3.1 Desenhar `Studio` com cabeçalho, linha de abas, rolagem que segue o cursor e rodapé; verificar com testes de tela em 46, 60 e 100 colunas, incluindo a aba mais alta que a janela.
- [ ] 3.2 Ligar `Studio` ao slot `session.panel` e à rota, com abertura automática, recolhimento por sessão e convivência com outros painéis; verificar com testes dos cenários de `studio-pane-layout` e à mão num terminal de 160 e outro de 120 colunas.
- [ ] 3.3 Fazer o Workbench em duas colunas, empilhado abaixo de 100 colunas; verificar com testes de tela em 90 e 140 colunas.
- [ ] 3.4 Trocar o conteúdo da sidebar pelo resumo clicável; verificar com testes de até 8 linhas em 32 colunas e do clique na linha da branch.
- [ ] 3.5 Isolar o erro de uma aba e padronizar os estados vazios; verificar com um teste em que o desenho de uma aba lança erro.
- [ ] 3.6 Registrar `/ec-studio`, `/ec-workbench`, `/ec-wb` e `/ec-projeto`, e esconder do painel, rodapé e ajuda as áreas ausentes; verificar com testes dos comandos e do cenário "Versão sem a aba Testes".

## 4. Teclado

- [ ] 4.1 Definir em `src/tabs.ts` um mapa único de teclas por aba, com atalhos `<leader>0` a `<leader>7`, e gerar dele camadas, rodapé e ajuda; verificar com testes dos cenários de `studio-modal-keyboard`.
- [ ] 4.2 Implementar os campos INSERT no painel e trocar os diálogos de texto; verificar que nenhuma tecla do mapa age com um campo aberto.
- [ ] 4.3 Gravar o modo em `$XDG_RUNTIME_DIR/opencode-ec-studio/<sessão>/ec-studio.mode` e mostrá-lo na linha de status; verificar com teste de cada troca de modo.
- [ ] 4.4 Escrever `docs/roteiro-manual.md` (D13) e percorrê-lo com o usuário no OpenCode, incluindo `<leader>w`, `<leader>i` e o diff nativo; verificar que todos os passos têm resultado anotado.

## 5. Arquivos, Diffs e tema

- [ ] 5.1 Completar Arquivos: badges por arquivo e pasta (porta de `../ec-studio-claude/mods/ec-studio/hooks/badges.ts`), ignorados, filtro, preview numerado, limite de 1 MiB e binário; verificar com testes dos cenários de `file-browser`.
- [ ] 5.2 Completar Diffs: não rastreados com contagem, filtro, diff no painel e no Workbench, pedido de revisão no prompt; verificar com testes dos cenários de `diff-review`.
- [ ] 5.3 Igualar a abertura no Helix a `../ec-studio-claude/mods/ec-studio/hooks/helix.ts` (pane do herdr em zoom, terminal padrão, sem abrir duas vezes); verificar com testes e à mão dentro e fora do herdr.
- [ ] 5.4 Implementar cores, contraste e o tema do Omarchy (D8); verificar com testes dos cenários de `omarchy-theme` e do contraste em um tema claro e um escuro.

## 6. Instalação e conferência

- [ ] 6.1 Reescrever `scripts/install.sh` conforme `studio-distribution`; verificar com testes numa pasta temporária: instalação nova, segunda execução, link quebrado, pasta real no lugar, link de outra origem e `--replace-legacy`.
- [ ] 6.2 Percorrer `docs/inventario-1.0.md` no OpenCode e marcar onde cada ação ficou; verificar que não sobra item sem destino.
- [ ] 6.3 Atualizar README e `docs/index.html` (prints gerados das telas de teste, tabela de teclas, troca de atalhos, requisitos) e subir a versão para 2.0.0; verificar que cada tecla de `src/tabs.ts` aparece no README.
- [ ] 6.4 Rodar o instalador nesta máquina, com autorização do usuário, e abrir o OpenCode; verificar que o painel carrega e que `opencode` não mostra erro de plugin.
- [ ] 6.5 Rodar `node scripts/check-scenarios.mjs native-panel-foundation`; verificar que nenhum cenário fica sem teste ou passo manual.

## Workflow follow-up

- Arquivar esta change antes de aplicar as que dependem dela.
