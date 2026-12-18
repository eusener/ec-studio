# ⚡ ec-studio — IDE Agêntica Unificada para OpenCode v2

**ec-studio** unifica os plugins `ec-ide` e `ec-spec` em uma única experiência de IDE agêntica dentro do **OpenCode CLI/TUI v2**: **5 abas** na sidebar HUD (alinhada nativamente ao `Context` e `MCP`), **Workbench em 2 colunas** em tela cheia, gestão completa de **Git & Worktrees**, fluxo **OpenSpec** com revisão *elephant-goldfish*, commits gerados por IA e abertura direta no **Helix**.

> Página interativa com galeria de prints e mapa buscável de atalhos: abra [docs/index.html](docs/index.html) no navegador.

---

## Prints da Interface

### Workbench em 2 Colunas — Git Studio & Worktrees (`3 Git`)
![Workbench Git Studio](docs/assets/workbench-git.png)

### Workbench em 2 Colunas — Arquivos + Preview com Numeração (`1 Arquivos`)
![Workbench Arquivos](docs/assets/workbench-files.png)

### Workbench em 2 Colunas — OpenSpec Master-Detail (`4 Specs`)
![Workbench OpenSpec](docs/assets/workbench-spec.png)

### Sidebar HUD Compacta (32 colunas — `3 Git` e `4 Specs`)
| Sidebar · Git & Branches | Sidebar · OpenSpec (`IPSDT` + Branch) |
| :---: | :---: |
| ![Sidebar Git](docs/assets/sidebar-git.png) | ![Sidebar OpenSpec](docs/assets/sidebar-spec.png) |

---

## As 5 Abas Unificadas

| # | Aba | Sidebar | Recursos principais |
| :-: | --- | --- | --- |
| **1** | **Arquivos** | `1 Arq` | Explorador de pastas com ícones Nerd Font, filtro (`f`), badges Git, abertura no Helix (`e`), envio ao agente (`y`/`@`) e **preview numerado ao vivo** no Workbench. |
| **2** | **Diffs** | `2 Dif` | Arquivos modificados com `+N -M`, filtro (`f`), diff colorido ao vivo no Workbench e revisão direta com o agente (`y`/`@`). |
| **3** | **Git** | `3 Git` | Stage/unstage, descartar alteração (`x` x2), commit com IA consciente da change OpenSpec (`m`/`c`), `push` (`s`), `fetch` (`t`), `pull` (`p`), **stash** (`w`, `pop`, `lista`), **branches** (`nova`, `trocar` local/remota, `renomear`, `merge` padrão/`--no-ff`/`--squash`/`--ff-only`, `rebase`, `deletar` `-d` seguro com fallback `-D`), resolução de conflitos (`helix`, `nosso`, `deles`, `ok`, `agente`, `continuar`, `pular`, `abortar`), **Worktrees integradas** e **últimos commits**. |
| **4** | **Specs** | `4 Spc` | Sub-abas `Changes`, `Detalhe`, `Docs` e `Deps` (`[` / `]`), chips coloridos `IPSDT`, barra de progresso, execução (`x`), revisão *elephant-goldfish* (`v`), validação (`y`), arquivamento (`z` x2), edição com detecção de conflito em disco, reconciliação (`s`) e **ponte nativa `⎇ branch (b)`** para criar/trocar para `feat/<change>`. |
| **5** | **Projeto** | `5 Prj` | Identidade do projeto, caminho compacto, remoto, saúde Git, barra multicolorida de linguagens, chips de stack e últimos commits. |

---

## Instalação

### Requisitos
- **OpenCode v2** (CLI/TUI)
- **Git** (`>= 2.23`, para `git switch` e `git restore`)
- **Opcional**: **Helix** (`hx`) para edição externa (`e`), **OpenSpec CLI** (`npm i -g @fission-ai/openspec`) para a aba `4 Specs`, e uma **Nerd Font** no terminal.

### Opção 1 — Symlink global (recomendado)
Instala o plugin `ec-studio`, as skills `ec-spec-intent` e `ec-spec-review` e o agente somente-leitura `ec-spec-goldfish` em `~/.config/opencode`:

```bash
chmod +x ec-studio/scripts/install.sh
./ec-studio/scripts/install.sh
```

Se você já tinha `ec-ide` e/ou `ec-spec` instalados via symlink e quer substituí-los pelo `ec-studio` sem duplicar painéis na sidebar:

```bash
./ec-studio/scripts/install.sh --replace-legacy
```

### Opção 2 — Instalação por projeto
Instala isoladamente dentro de `<pasta-do-projeto>/.opencode/`:

```bash
./ec-studio/scripts/install.sh --project /caminho/do/seu/projeto
```

### Opção 3 — Registro explícito em `opencode.jsonc` (servidor + TUI)
Adicione em `~/.config/opencode/opencode.jsonc`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    "/caminho/para/claude-mods/opencode/ec-studio"
  ]
}
```

### Opção 4 — Somente TUI (`cli.json`)
Para usar apenas a interface TUI (ex.: conectado a servidor remoto), adicione em `~/.config/opencode/cli.json`:

```json
{
  "plugins": [
    "/caminho/para/claude-mods/opencode/ec-studio"
  ]
}
```

> Após instalar, **reinicie o OpenCode**. Você pode validar que o plugin carregou abrindo a paleta (`Ctrl+P`) e buscando `ec-studio`.

---

## Tabela Completa de Atalhos

> `<leader>` usa a tecla leader configurada no OpenCode (padrão: **`ctrl+x`** — pressione e solte `ctrl+x`, depois pressione a tecla seguinte).

### Globais (pelo prompt — modo `NORMAL`)

| Atalho / Comando | Ação |
| --- | --- |
| `<leader>0` | Entra no modo `CODE` |
| `<leader>w` ou `/ec-workbench` (`/ec-wb`) | **Abre / fecha o Workbench em 2 colunas** |
| `<leader>i` ou `/ec-studio` | Abre / recolhe a sidebar |
| `<leader>1` – `<leader>5` | Abre direto a aba **1 Arq · 2 Dif · 3 Git · 4 Spc · 5 Prj** |
| `/ec-projeto` | Exibe o resumo completo do projeto |

### Navegação comum (modo `CODE` e Workbench)

| Tecla | Ação |
| --- | --- |
| `j` / `k` | Desce / sobe cursor |
| `l` / `Enter` | Aciona item selecionado |
| `h` / `Backspace` | Volta um nível (pasta acima / sai do diff / volta da sub-aba) |
| `g` | Alterna entre topo e fim da lista |
| `1` – `5` | Alterna entre as 5 abas |
| `[` / `]` | Alterna sub-abas dentro de `4 Specs` (`Chg`, `Det`, `Doc`, `Dep`) |
| `Tab` ou `Shift+W` | **Alterna entre Sidebar HUD e Workbench 2 colunas** |
| `q` ou `Esc` | **Fecha o Workbench e volta à sessão ativa** (ou sai do modo `CODE`) |
| `r` / `0` / `-` | Atualiza tudo / Abre ou fecha ajuda / Recolhe sidebar |

### Por aba (modo `CODE`)

- **1 Arquivos / 2 Diffs**: `f` filtro · `e` abrir no Helix · `y` ou `@` enviar arquivo/diff para o agente.
- **3 Git & Worktrees**:
  - Stage & commit: `a` stage tudo · `u` unstage tudo · `i` editar mensagem · `m` gerar mensagem IA · `c` commit · `s` push.
  - Sync & stash: `t` fetch · `p` pull · `w` stash/pop.
  - Branches & merge: `n` nova branch · `b` trocar branch (local/remota) · `v` menu merge/rebase (`padrão`, `--no-ff`, `--squash`, `--ff-only`, `rebase`) · `d` deletar branch (`-d` seguro com fallback `-D`).
  - Arquivos & conflitos: `e` Helix · `y`/`@` agente · `x` (x2) descartar unstaged · `o` continuar · `z` (x2) abortar operação / deletar branch / remover worktree.
- **4 Specs (OpenSpec)**:
  - `x` executar change · `v` revisar (*elephant-goldfish*) · `y` validar · `z` (x2) arquivar · `b` criar/trocar branch Git `feat/<change>` · `n` nova change · `s` reconciliar · `f` filtro · `e` Helix · `i` editar documento inline.

---

## Testes

```bash
node --test ec-studio/tests/ec-studio.test.ts
```
