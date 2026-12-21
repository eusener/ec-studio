# API do OpenCode usada pelo ec-studio

Medido no OpenCode 2.5.1, em 2026-12-21, com um plugin de teste num ambiente isolado (HOME próprio, `--standalone`, tmux de 170, 120 e 90 colunas) e com teclas e cliques reais. O que veio só da leitura do binário está marcado com †.

## Itens obrigatórios

| Item | Resultado | Como |
| --- | --- | --- |
| Abrir ao lado da conversa | passou | `ui.panel.open(nome, { presentation: 'panel' })` devolve `true` numa sessão |
| Foco e teclas soltas | passou | camada `global` com `enabled: () => painel.focused`; `j`, `k`, `z` e `1` não chegaram ao prompt |
| `esc` devolve o foco | passou | `keymap.dispatch('pane.focus.left')` |
| Tela cheia e volta | passou | `toggleFullscreen()` do slot; a largura foi de 85 a 170 e voltou |
| Largura | passou | `width` do slot |
| Texto no prompt sem enviar | passou | `insertText` no campo achado pela árvore do `renderer` |

## Itens desejáveis

| Item | Resultado |
| --- | --- |
| Ler o prompt | passou: `plainText` do mesmo campo; `setText` substitui |
| Clique em `session.composer.top` e na sidebar | passou |
| Outro painel aberto | passou para o diff: `session.panel` é chamado com o `name` do painel aberto, de qualquer plugin. O terminal não usa esse slot, mas aparece na árvore como `embeddedTerminal-*` |
| `client.generate.text` | existe e responde; no ambiente de teste, sem modelo configurado, devolveu `No model specified and no supported model is available`. Falta confirmar com um modelo |

## Cuidados

- **O campo do prompt** é o primeiro nó com `insertText` e `plainText` dentro do nó de id `session-pane`.
- **Foco na abertura**: ao abrir com o painel fechado, o painel toma o foco. A abertura automática precisa devolvê-lo com `pane.focus.left`.
- **Lugar único**: painel, terminal e sidebar dividem o mesmo espaço. Com o painel aberto, a sidebar não aparece.
- **Troca de sessão**: o OpenCode fecha sozinho o visualizador de diff; o terminal embutido continua aberto.
- **Largura inicial**: metade da área. A pessoa arrasta a borda, e o OpenCode guarda a largura, que vale também para o diff e o terminal.
- **Abaixo de 108 colunas** (†, e visto com 90), o OpenCode abre o painel sempre em tela cheia.
- `keymap.shortcuts(id)` devolve as teclas de um comando, já com a configuração da pessoa. Sem o id, como no protótipo, devolve uma lista vazia.
- **`keybinds` não vale para plugins**: o esquema do `cli.json` só conhece os comandos do próprio OpenCode e descarta os outros ids. O atalho do ec-studio muda pela opção `enterKey` do plugin (`"plugins": [{ "package": …, "options": … }]`), que chega em `context.options`. Medido: o link em `plugins/` e a entrada com opções não carregam o plugin duas vezes.
- `session.prompt` devolve só a confirmação de entrada na sessão, nunca a resposta do modelo. Para gerar texto, use `client.experimental.generate.text` ou, na 2.5, `client.generate.text`.
- Diálogos: `prompt` recebe `value` (não `initial`) e não tem `multiline`; `select` recebe opções com `title` (não `label`).
- As cores de `context.theme` são objetos `RGBA`, em caminhos como `text.feedback.success.base`.
- A fonte da verdade são os tipos de `@opencode/plugin`, `@opencode/client` e `@opencode/theme`.

## Atalhos `<leader><dígito>`

Os do plugin venceram com `priority: 10`. Mas o OpenCode já usa esses acordes por padrão (†):

- `<leader>1` a `<leader>9`: `session.quick_switch.N`, a sessão no atalho rápido N;
- `<leader>1` a `<leader>9` e `<leader>0`: `session.tab.select.N`, a aba de sessão N, também em `ctrl+N`.

Por isso o ec-studio usa um só acorde, `<leader>j` (comando `ec-studio.enter`), que está livre no padrão. O resto são teclas soltas, que só valem com o painel em foco.

## Skills e ferramentas

Medido no OpenCode 2.6.4:

- As transformações de skill rodam na ordem de registro, e as skills do disco entram **depois** do `setup` dos plugins. Uma transformação registrada só no `setup` não as vê; o ec-studio registra a dele de novo no evento `plugin.updated`.
- A ferramenta `skill` recebe `{ id }`, e `event.result.content` chega em `execute.after` como lista de blocos `{ type: 'text', text }`. Trocar `event.result` muda o que o modelo lê.
- O subagente se chama pela ferramenta `subagent`, com `agent`; leitura e edição usam `path`.
