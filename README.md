# ec-studio

Um painel de trabalho para o **OpenCode v2**, ao lado da conversa: arquivos, diffs, git e worktrees, OpenSpec e o resumo do projeto, com teclado no estilo vim, Workbench em tela cheia e abertura no **Helix**.

![Painel na aba Git](docs/assets/painel-git.png)

## O que mudou na 2.0

- O ec-studio saiu da sidebar e agora é um **painel nativo** ao lado da conversa. A sidebar fica com um resumo de poucas linhas.
- **Os atalhos mudaram.** O único acorde do prompt é `<leader>j` (`ctrl+x`, depois `j`). `<leader>0` a `<leader>5`, `<leader>w` e `<leader>i` não são mais do ec-studio: no OpenCode, eles já trocam de sessão e fecham abas.
- O Workbench abre com `.` dentro do painel; `Tab` e `W` saíram.
- Mensagem de commit, nomes de branch, filtro e edição de documento são campos no próprio painel, não janelas.
- As ações sem volta pedem dois toques da mesma tecla.

## Requisitos

- OpenCode **2.5.1** ou mais novo
- Git 2.23 ou mais novo
- Uma Nerd Font no terminal
- Opcionais: [Helix](https://helix-editor.com) (`hx`) para a tecla `e`; o OpenSpec (`npm i -g @fission-ai/openspec`) para a aba Specs

## Instalação

```bash
git clone https://github.com/eusener/ec-studio.git
./ec-studio/scripts/install.sh
```

O script liga, por links, o plugin, as skills e o agente em `~/.config/opencode`. Rodar de novo não muda nada, links quebrados de uma pasta antiga são trocados, e nenhum arquivo ou pasta real é sobrescrito.

| Opção | Faz |
| --- | --- |
| `--project <pasta>` | Instala em `<pasta>/.opencode`, só para aquele projeto |
| `--replace-legacy` | Remove os links dos plugins antigos `ec-ide` e `ec-spec` |

Reinicie o OpenCode e tecle `<leader>j`.

## Como usar

O teclado tem três modos, e a régua do painel mostra em qual se está:

- **NORMAL**: o teclado é do prompt.
- **CODE**: o teclado é do painel. `<leader>j` entra, `esc` sai.
- **INSERT**: um campo do painel está aberto. Enter confirma; `esc` vai ao prompt e o texto fica guardado.

O painel abre sozinho ao entrar numa sessão quando o terminal tem 144 colunas ou mais, sem tirar o teclado do prompt. `-` ou `[-]` o recolhe naquela sessão. Abaixo de 108 colunas, o OpenCode mostra qualquer painel em tela cheia.

| Comando | Faz |
| --- | --- |
| `<leader>j` | Abre o painel e entra nele |
| `/ec-studio` | Abre e fecha o painel |
| `/ec-workbench`, `/ec-wb` | Abre e fecha o Workbench |
| `/ec-projeto` | Resumo do projeto no chat |

### Workbench

A janela inteira, com a lista à esquerda e o detalhe do cursor à direita.

![Workbench na aba Git](docs/assets/workbench-git.png)
![Workbench na aba Arquivos](docs/assets/workbench-files.png)
![Workbench na aba Specs](docs/assets/workbench-spec.png)

### Teclas

Tudo o que a tecla faz também se faz com um clique. No painel, `0` mostra esta lista.

#### Em todas as abas

| Tecla | Ação |
| --- | --- |
| `j` `↓` | Desce o cursor; da última linha, volta à primeira |
| `k` `↑` | Sobe o cursor |
| `l` `→` `Enter` | Aciona a linha |
| `h` `←` `Backspace` | Volta um nível: pasta, diff, documento, menu ou campo |
| `g` | Alterna entre a primeira e a última linha |
| `[` | Sub-aba anterior, nas abas Git e Specs |
| `]` | Próxima sub-aba, nas abas Git e Specs |
| `PgDn` | Rola o detalhe do Workbench, ou a lista no painel |
| `PgUp` | Rola de volta |
| `.` | Abre e fecha o Workbench |
| `r` | Atualiza tudo |
| `-` | Recolhe o painel |
| `q` | Fecha o Workbench |
| `esc` | Devolve o teclado ao prompt; no Workbench, também o fecha |
| `0` | Abre e fecha a ajuda |

Os números `1` a `5` trocam de aba.

#### Arquivos

| Tecla | Ação |
| --- | --- |
| `f` | Filtra a pasta atual; vazio limpa |
| `e` | Abre no Helix |
| `y` `@` | Põe `@arquivo` ou `@pasta/` no prompt |

#### Diffs

| Tecla | Ação |
| --- | --- |
| `f` | Filtra pelo caminho; vazio limpa |
| `e` | Abre no Helix |
| `y` `@` | Põe no prompt o pedido de revisão do diff |

#### Git

| Tecla | Ação |
| --- | --- |
| `x` | Descarta as alterações do arquivo, ou apaga um arquivo novo (dois toques) |
| `o` | Continua o merge, rebase, cherry-pick ou revert parado; num merge, com a mensagem escrita durante ele |
| `z` | Aborta a operação, ou remove a worktree do cursor (dois toques) |
| `c` | Faz o commit; sem mensagem, gera uma para revisar |
| `i` | Edita a mensagem do commit |
| `m` | Gera a mensagem com o modelo atual; com um merge à espera, a do merge |
| `a` | Põe tudo em stage |
| `u` | Tira tudo do stage |
| `s` | Push, criando o upstream quando falta |
| `t` | Fetch |
| `p` | Pull |
| `w` | Guarda no stash; com a árvore limpa, traz de volta o mais recente |
| `n` | Nova branch; na seção Worktrees, nova worktree |
| `b` | Troca de branch, local ou remota |
| `v` | Numa branch: merge (`--no-ff`, `--squash`, `--ff-only`, `--no-commit`), rebase e cherry-pick, com a previsão de conflitos; num arquivo: histórico e blame |
| `d` | Deleta a branch do cursor; numa remota, apaga no remoto (dois toques) |
| `e` | Abre no Helix |
| `y` `@` | Num arquivo, pede ao agente a revisão ou a resolução do conflito; fora deles, numa operação parada, resolver tudo ou revisar o merge |

`l` ou Enter aciona a linha: põe e tira do stage, troca de branch, abre o menu de um commit (reverter, emendar) e os botões de stash, tags, upstream, limpar mescladas e clonar. Clonar por `dono/repo` precisa do `gh`. `[` e `]` trocam entre as sub-abas Status e CI.

#### CI

As teclas da sub-aba CI, da aba Git, valem no lugar das da aba enquanto ela está à mostra.

| Tecla | Ação |
| --- | --- |
| `v` | Mostra o log do job: as últimas 200 linhas, aberto no fim |
| `y` `@` | Com o log à mostra, põe no prompt o pedido de corrigir a falha, sem enviar |
| `a` | Roda de novo o run inteiro (dois toques); no GitLab, cria uma pipeline nova |
| `s` | Roda de novo só os jobs que falharam (dois toques) |
| `x` | Cancela o run em andamento (dois toques) |
| `d` | Escolhe um workflow manual e preenche os inputs dele; o segundo `d` pede a confirmação, e o terceiro dispara na branch atual. No GitLab, cria uma pipeline |
| `t` | Histórico: os últimos 20 runs de um workflow, de qualquer branch; sem remoto escolhido, escolhe o remoto |
| `b` | Lista os artefatos do run aberto; `l` baixa |
| `w` | Liga e desliga workflows; `l` duas vezes sobre um deles |
| `c` | Lista o cache do CI; `l` duas vezes apaga |
| `o` | Abre o run ou o job no navegador |
| `p` | Diz se um host próprio é GitLab ou Gitea |

A sub-aba mostra o CI do último commit da branch que já está no remoto, com um run por workflow. O cabeçalho da aba Git e a sidebar resumem: `CI ✗ 1/3`, `CI ⟳`, `CI ✓ 3` ou `CI –`, este quando só há cancelados e pulados.

A lista se relê a cada 30 segundos se algo roda, e a cada 2 minutos se não, só com a sub-aba à mostra. Um run que apareceu nela em andamento, ou que você disparou ou pediu de novo, é acompanhado até terminar, mesmo com o painel fechado, e o resultado chega num aviso. São no máximo 5 runs, por até 6 horas.

Os artefatos vão para `~/Downloads/ci-artifacts/<host>/<repositório>/<run>/<artefato>/`. Uma pasta que já existe não é sobrescrita. O log vai ao agente marcado como texto de terceiros. O painel não lê nem muda secrets ou variables; as variáveis digitadas num disparo do GitLab valem só para aquela pipeline.

O provedor e o login são os mesmos das Issues. O que cada um não tem aparece como indisponível, com o motivo:

| Operação | GitHub | GitLab | Gitea | Forgejo |
| --- | --- | --- | --- | --- |
| Runs, jobs e histórico | sim | sim | sim | sim |
| Disparar | sim | sim | sim | sim |
| Log | sim | sim | sim | não |
| Rodar de novo | sim | sim, em pipeline nova | sim | não |
| Rodar de novo só os que falharam | sim | sim | sim | não |
| Cancelar | sim | sim | sim | não |
| Artefatos | sim | sim | sim | não |
| Ligar e desligar workflows | sim | não | sim | não |
| Cache | sim | só apagar tudo | não | não |

#### Specs

| Tecla | Ação |
| --- | --- |
| `i` | Edição rápida do documento |
| `e` | Abre o documento no Helix |
| `s` | Pede ao agente para reconciliar os artefatos com o que você editou |
| `x` | Executa a change (dois toques se ela depende de outra pendente); nas Issues, comenta e fecha a issue de uma change arquivada (dois toques) |
| `v` | Pede a revisão elephant-goldfish |
| `y` | Roda `openspec validate` |
| `z` | Arquiva a change (dois toques) |
| `b` | Cria ou troca para `feat/<change>` |
| `n` | Propõe uma nova change; numa issue, põe no prompt o pedido de uma change para ela |
| `f` | Filtra as changes; nas Issues, por título ou número |
| `a` | Nova issue, em branco ou a partir da change; Enter guarda, e o segundo `a` publica |
| `o` | Abre a issue no navegador |
| `c` | Comenta na issue; Enter guarda, e o segundo `c` publica |
| `t` | Escolhe o remoto de onde vêm as issues |
| `p` | Diz se um host próprio é GitLab ou Gitea |

As changes, o detalhe e os documentos se releem sozinhos: a cada 8 segundos com a aba à vista, e até 2 segundos depois de o agente mexer numa change. A edição rápida nunca grava por cima do que mudou no disco sem perguntar, e um documento com mais de 90 000 caracteres só se edita no Helix.

#### Issues

A sub-aba Issues, da aba Specs, mostra as issues abertas do repositório, em grupos pelos rótulos `Crítica`, `Alta`, `Média` e `Baixa`, com a change que cita cada uma. Funciona também num projeto sem OpenSpec. A lista se relê a cada minuto, só com a sub-aba à mostra, e vai até as 1000 issues criadas por último.

O provedor vem do remoto (o do branch, `origin` ou o único), e cada um usa o CLI dele, com o login que você já fez. O ec-studio não pede nem guarda token.

| Provedor | CLI | Login |
| --- | --- | --- |
| GitHub | `gh` | `gh auth login` |
| GitLab, na nuvem ou próprio | `glab` | `glab auth login --hostname <host>` |
| Gitea e Forgejo | `tea`, com o comando `tea api` | `tea login add --url https://<host>` |

Nada vai ao provedor no primeiro toque: criar, comentar e fechar mostram antes o que será feito. Quando uma change arquivada resolve uma issue ainda aberta, um aviso aparece na sidebar e sobre o prompt; `x` na issue comenta o nome da change e a fecha.

**GitLab, Gitea e Forgejo não foram conferidos num servidor real nesta versão.** Os testes usam respostas gravadas dos CLIs `glab` e `tea`. Estes casos usam respostas escritas à mão, por não haver gravação:

- `tea` antigo sem o comando `api`: a sub-aba pede para atualizar o `tea`;
- `tea` sem `labels create`: o rótulo é criado por `tea api`;
- GitLab recusando a criação de uma issue por excesso de pedidos ou por texto inválido.

## Fluxo do OpenSpec

Com o OpenSpec no projeto, o ec-studio acrescenta duas etapas às skills `openspec-*`, também quando você as pede pelo chat:

1. **Propor** (`n`): antes da proposta, a skill `ec-studio-intent` grava o `INTENT.md`, com o seu pedido literal, o objetivo, o que fica de fora, `depends_on`, `issues` e `alerts`.
2. **Revisar** (`v`, ou no fim da proposta): a skill `ec-studio-review` solta agentes `ec-studio-goldfish`, que só leem os artefatos e perguntam o que não está escrito. As respostas corrigem os artefatos e ficam no `REVIEW.md`.
3. **Executar** (`x`): a implementação relê o `INTENT.md` e as perguntas ainda abertas.
4. **Reconciliar** (`s`): depois de editar um documento à mão, os outros são postos de acordo com ele.
5. **Arquivar** (`z`): o resumo cita as issues ligadas, que continuam abertas até você as fechar na sub-aba Issues.

```markdown
---
change: add-export
depends_on: [fix-login]
issues: [12, 15]
alerts: [dependabot#1]
---
```

As skills e o agente mudaram de nome, sem alias. Rode `./scripts/install.sh` de novo para trocar os links:

| Antes | Agora |
| --- | --- |
| `ec-spec-intent` | `ec-studio-intent` |
| `ec-spec-review` | `ec-studio-review` |
| `ec-spec-goldfish` | `ec-studio-goldfish` |

## Pedidos ao agente

`y` e `@` só **põem o pedido no prompt**: você revisa e envia. As ações de uma change (executar, revisar, reconciliar, arquivar e nova change) **enviam direto** à sessão.

## Cores

O painel usa as cores do tema do OpenCode e corrige o contraste do que ficar ilegível. Com o tema `system` e o [Omarchy](https://omarchy.org), ele acompanha a paleta do tema do Omarchy em até 2 segundos.

## Opções

Em `~/.config/opencode/cli.json`:

```json
{
  "plugins": [
    {
      "package": "./plugins/ec-studio",
      "options": { "enterKey": "<leader>k", "omarchyTheme": false }
    }
  ]
}
```

| Opção | Padrão | Faz |
| --- | --- | --- |
| `enterKey` | `<leader>j` | O atalho que abre o painel e entra nele |
| `omarchyTheme` | `true` | Acompanha o tema do Omarchy |

O modo atual fica em `$XDG_RUNTIME_DIR/opencode-ec-studio/<sessão>/ec-studio.mode`, para outros plugins lerem.

## Desenvolvimento

```bash
npm install
npm run check                                            # tipos
npm test                                                 # testes, com o OpenCode simulado
node scripts/check-scenarios.mjs <change>                # cenários do OpenSpec sem teste
./scripts/prints.sh                                      # refaz as imagens de docs/assets
```

O que o plugin usa da API do OpenCode está em [docs/opencode-api.md](docs/opencode-api.md), e a conferência à mão em [docs/roteiro-manual.md](docs/roteiro-manual.md).

## Licença

Apache-2.0
