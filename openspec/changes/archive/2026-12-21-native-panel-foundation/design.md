# Design

## Context

Fatos conferidos no binário do OpenCode 2.5.1 (`/usr/lib/opencode/opencode`):

- `context.ui.panel.open(nome, { presentation: "panel" | "fullscreen" })` abre o painel do plugin e devolve `false` fora de uma sessão. `panel.current()` só devolve o painel do próprio plugin, e `panel.close()` o fecha.
- O conteúdo é desenhado no slot `session.panel`, que recebe `name`, `sessionID`, `width`, `presentation`, `focused`, `focus()`, `close()` e `toggleFullscreen()`. Todo plugin recebe o slot: é preciso conferir o `name`. O visualizador de diff do OpenCode usa exatamente esse caminho, com uma rota de plugin quando não há sessão.
- O cliente tem `generate.text({ prompt, model? })`, que gera texto sem criar sessão.
- O prompt escuta o evento `tui.prompt.append`, mas **não foi encontrada** uma chamada pública para um plugin emiti-lo. O `renderer` é exposto ao plugin.
- `<leader>w` fecha a aba da sessão e `<leader>i` abre imagens. `<leader>0` a `<leader>9` trocam a aba e a sessão rápida. `<leader>j` está livre. O protótipo (tarefa 1.2) está em `docs/opencode-api.md`.
- `keymap.layer` não devolve função de remoção.

O código da referência acessa o Claude Code por um objeto `$` (processos, arquivos, relógio, toast, armazenamento). A lógica de domínio dele quase não depende de mais nada.

## Goals / Non-Goals

**Goals:**

- Provar o painel nativo e a escrita no prompt antes de mover qualquer aba.
- Permitir que as próximas changes portem módulos da referência trocando só o acesso ao ambiente.
- Testar estado e tela sem abrir o OpenCode.

**Non-Goals:**

- Compartilhar código em execução com o `ec-studio-claude`.
- Suportar versões do OpenCode anteriores à 2.5.1.

## Decisions

### D1. Protótipo antes da mudança

A primeira tarefa abre um painel mínimo no OpenCode real e mede: abertura, foco, `esc`, tela cheia, largura, teclas soltas e escrita no prompt. O resultado vai para `docs/opencode-api.md`. **Aprovado** quando, no OpenCode 2.5.1: o painel abre ao lado da conversa; recebe foco e teclas soltas sem que elas cheguem ao prompt; `esc` devolve o foco; alterna tela cheia e volta; sabe a largura; e um texto entra no prompt sem ser enviado. Se qualquer item falhar sem alternativa, a implementação para e a decisão volta ao usuário, porque ele escolheu essa interface e esse comportamento. Itens desejáveis, que não param: ler o prompt, `generate.text`, e o clique na linha `session.composer.top` e na sidebar. Os dois slots já são usados pela versão 1.0.0; sem o clique, vale o atalho.

### D2. Painel nativo com rota de reserva

O mesmo componente `Studio` é desenhado no slot `session.panel` e na rota `ec-studio`. Dentro de uma sessão, o Workbench é o painel em `fullscreen`; na tela inicial, é a rota. Alternativa descartada: usar só a rota, que esconde a conversa.

### D3. CODE é o foco do painel

`focused` do slot é a fonte do modo; entrar em CODE chama `focus()`. A camada de teclas do painel só vale com foco e fora de INSERT. Assim não existem dois estados que podem divergir, e a camada global de teclas "ativas" de hoje some. O `enabled` de cada comando lê o sinal do foco na hora da tecla. Perder o foco, ou o slot ser desmontado por outro painel, desarma a confirmação e volta a NORMAL; um campo aberto guarda o texto. `keymap.layer` é criada uma vez na carga do plugin, e o OpenCode a remove quando o plugin sai.

### D4. Camada `Host`

`src/host.ts` define a interface com o formato do que a referência usa: `process.run/spawn`, `fs`, `clock`, `store`, `session.cwd`, `toast`, `prompt.read/fill/submit`, `generateText` e `openUrl`. `src/host-opencode.ts` a implementa, e `tests/host-fake.ts` a simula. Os módulos portados recebem um `Host` no lugar de `$`.

Os tipos são os oficiais, dos pacotes `@opencode/plugin`, `client` e `theme` 2.5.1, como dependências de desenvolvimento, no lugar do `types/opencode.d.ts` escrito à mão, que divergia da API.

### D5. Escrita no prompt

`prompt.fill` tenta, nesta ordem: (1) uma API do OpenCode que emita `tui.prompt.append`, se o protótipo achar uma; (2) achar o campo do prompt pela árvore do `renderer` e usar `insertText`. `prompt.read` lê o mesmo campo. Se nenhuma funcionar, vale o requisito "Prompt fora de alcance". Quando não dá para ler o prompt, as ações que perguntam antes de substituir sempre pedem o segundo toque.

### D6. Estado por área

Um `createStore` do Solid por área (`view`, `repo`, `files`, `spec`...) em `src/<área>/state.ts`, com funções puras para as transições. O cursor e as linhas seguem o modelo da referência (`pane/cursor.ts`): cada aba devolve linhas com chave, ação e teclas, e disso saem o desenho, o teclado, o clique, o rodapé e a ajuda. É o que garante clique e teclado iguais.

### D7. Campos no painel

Campos usam `input` e `textarea` do OpenTUI dentro do painel, com o modo INSERT. Os diálogos do OpenCode ficam só para o texto a copiar.

### D8. Cores

`src/ui-kit.ts` resolve papéis (texto, apagado, destaque, sucesso, aviso, erro, git, link, nota) a partir do tema do OpenCode ou da paleta do Omarchy, corrigindo a luminosidade dos acentos até o contraste de 4,5:1. O tema escolhido é lido de `cli.json` (`theme.name`; ausente conta como não `system`). A troca do tema do OpenCode chega pelo `context.theme`, que é reativo; o `cli.json` e o Omarchy são conferidos a cada 2 segundos, só com o painel ou o resumo à mostra. O Omarchy é lido de `~/.local/state/omarchy/current/theme.generation` e `theme/colors.toml`, com `parseColors` e `paletteOf` portados.

### D9. Testes

`node --test` para a lógica e `@opentui/solid` com o renderizador de teste para as telas, em larguras de 46, 60 e 100 colunas. `npm test` roda as duas partes em paralelo. `npm run check` roda o `tsc`.

### D10. Saber se há outro painel

`panel.current()` não mostra o painel dos outros. O protótipo procura, nesta ordem: o estado do `session.panel` recebido pelo slot, que é chamado com o `name` do painel aberto seja de quem for; e a árvore do `renderer`. Se nada servir, não há abertura automática: o painel abre só a pedido, a linha recolhida mostra o atalho, e isso é dito ao usuário como diferença.

### D11. Preferências

Ficam no `storage` do plugin: última aba, sessões recolhidas (as 200 mais recentes; as demais saem) e o aviso de atalhos já mostrado. A linha do painel recolhido usa o slot `session.composer.top`.

### D12. Conflito de atalho

O protótipo achou o conflito de `<leader><dígito>` com o OpenCode, e o usuário escolheu um acorde só, `<leader>j`. O atalho é o `bind` do comando `ec-studio.enter`, que a pessoa troca pela opção `enterKey` do plugin (o `keybinds` do OpenCode 2.5.1 descarta os ids que não são dele); `keymap.shortcuts("ec-studio.enter")` dá a tecla real para os textos.

### D13. O que é automático e o que é manual

Com o `Host` e um painel simulados: modos, foco, abertura por largura, recolhimento lido do armazenamento e outro painel aberto. À mão, com o roteiro `docs/roteiro-manual.md`: foco real, tela cheia, diff nativo, atalhos e reinício do OpenCode.

## Risks / Trade-offs

- [O painel nativo não está documentado e pode mudar] → O acesso fica só em `host-opencode.ts`, com detecção do recurso, aviso único e Workbench por rota.
- [Achar o campo do prompt pela árvore depende de detalhe interno] → É a segunda opção, coberta pelo protótipo, com janela de cópia como saída.
- [A divisão do `tui.tsx` pode perder recurso] → A tarefa 1.3 lista cada ação atual, e a 6.2 confere uma a uma.
- [Quem usa `<leader>w` vai fechar a aba da sessão] → O README e a primeira abertura avisam a troca.

## Migration Plan

1. Preservar as mudanças não commitadas num commit próprio, com a autorização do usuário.
2. Publicar a base numa versão maior (2.0.0).
3. Cada pessoa roda `scripts/install.sh` e reinicia o OpenCode.

Volta: `git checkout` da versão anterior e o instalador de novo.
