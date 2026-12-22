# ec-studio

Um painel de trabalho para o **OpenCode v2**, ao lado da conversa: arquivos, diffs, git e worktrees, OpenSpec, o projeto e o manual técnico dele, e os testes, com teclado no estilo vim, Workbench em tela cheia e abertura no **Helix**.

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
- Opcionais: [Helix](https://helix-editor.com) (`hx`) para a tecla `e`; o OpenSpec (`npm i -g @fission-ai/openspec`) para a aba Specs; o `python3` 3.9 ou mais novo para a aba Testes e o manual técnico

## Instalação

```bash
git clone https://github.com/eusener/ec-studio.git
./ec-studio/scripts/install.sh
```

Para ficar numa versão publicada, troque para a tag dela depois do clone: `git -C ec-studio checkout ec-studio-v2.0.1`. As versões e o que entrou em cada uma estão nas [releases](https://github.com/eusener/ec-studio/releases).

O script liga, por links, o plugin, as skills e o agente em `~/.config/opencode`. Rodar de novo não muda nada, links quebrados de uma pasta antiga são trocados, e nenhum arquivo ou pasta real é sobrescrito.

| Opção | Faz |
| --- | --- |
| `--project <pasta>` | Instala em `<pasta>/.opencode`, só para aquele projeto |
| `--replace-legacy` | Remove os links dos plugins antigos `ec-ide` e `ec-spec` |

Reinicie o OpenCode e tecle `<leader>j`.

### Atualização

```bash
./ec-studio/scripts/update.sh
```

Traz a última versão do `origin` e religa o plugin, as skills e os agentes, como o `install.sh`. Só avança o branch: com mudanças locais em arquivos do repositório, ou com commits que o `origin` não tem, ele para sem mudar nada e diz o porquê. Quem instalou com `--project <pasta>` passa a mesma opção. Depois, reinicie o OpenCode.

## Como usar

O teclado tem três modos, e a régua do painel mostra em qual se está:

- **NORMAL**: o teclado é do prompt.
- **CODE**: o teclado é do painel. `<leader>j` entra, `esc` sai.
- **INSERT**: um campo do painel está aberto. Enter confirma; `esc` vai ao prompt e o texto fica guardado.

O painel abre sozinho ao entrar numa sessão quando o terminal tem 144 colunas ou mais, sem tirar o teclado do prompt. `-` ou `[-]` o recolhe naquela sessão. Abaixo de 108 colunas, o OpenCode mostra qualquer painel em tela cheia.

| Comando | Faz |
| --- | --- |
| `/ec-studio` | Abre e fecha o painel |
| `/ec-workbench`, `/ec-wb` | Abre e fecha o Workbench |
| `/ec-projeto` | Resumo do projeto no chat |

### Workbench

A janela inteira, com a lista à esquerda e o detalhe do cursor à direita.

![Workbench na aba Git](docs/assets/workbench-git.png)
![Workbench na aba Arquivos](docs/assets/workbench-files.png)
![Workbench na aba Specs](docs/assets/workbench-spec.png)

## Teclado

Tudo o que a tecla faz também se faz com um clique. No painel, `0` mostra esta lista.

### No prompt

| Atalho | Ação |
| --- | --- |
| `<leader>j` | Abre o painel e entra nele; a opção `enterKey` o troca |

### Em todas as abas

| Tecla | Ação |
| --- | --- |
| `j` `↓` | Desce o cursor; da última linha, volta à primeira |
| `k` `↑` | Sobe o cursor |
| `l` `→` `Enter` | Aciona a linha |
| `h` `←` `Backspace` | Volta um nível: pasta, diff, documento, menu ou campo |
| `g` | Alterna entre a primeira e a última linha |
| `[` | Sub-aba anterior, nas abas Git, Specs, Projeto e Testes |
| `]` | Próxima sub-aba, nas abas Git, Specs, Projeto e Testes |
| `PgDn` | Rola o detalhe do Workbench, ou a lista no painel |
| `PgUp` | Rola de volta |
| `.` | Abre e fecha o Workbench |
| `r` | Atualiza tudo |
| `-` | Recolhe o painel |
| `q` | Fecha o Workbench |
| `esc` | Devolve o teclado ao prompt; no Workbench, também o fecha |
| `0` | Abre e fecha a ajuda |
| `1` `2` `3` `4` `5` `6` | Troca de aba, na ordem em que elas aparecem |

### Arquivos

| Tecla | Ação |
| --- | --- |
| `f` | Filtra a pasta atual; vazio limpa |
| `e` | Abre no Helix |
| `y` `@` | Põe `@arquivo` ou `@pasta/` no prompt |

### Diffs

| Tecla | Ação |
| --- | --- |
| `f` | Filtra pelo caminho; vazio limpa |
| `e` | Abre no Helix |
| `y` `@` | Põe no prompt o pedido de revisão do diff |

### Git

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

`l` ou Enter aciona a linha: põe e tira do stage, troca de branch, abre o menu de um commit (reverter, emendar) e os botões de stash, tags, upstream, limpar mescladas e clonar. Clonar por `dono/repo` precisa do `gh`. `[` e `]` trocam entre as sub-abas Status, CI e Segurança.

### CI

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

### Segurança

As teclas da sub-aba Segurança, da aba Git, que mostra os alertas de segurança abertos do repositório no GitHub: Dependabot, code scanning e secret scanning.

| Tecla | Ação |
| --- | --- |
| `n` | Põe no prompt, sem enviar, o pedido de corrigir o grupo do cursor; com um rascunho, ou com uma change que já cita um alerta dele, pede dois toques |
| `o` | Abre no navegador o alerta, ou a página do GitHub com os alertas do grupo |
| `t` | Mostra todos, só Dependabot, só code scanning ou só secret scanning; sem remoto escolhido, escolhe o remoto |

Os alertas vêm em grupos fechados, um por pacote, por regra ou por tipo de segredo, dos mais graves para os menos. `l` abre e fecha um grupo, e num alerta mostra o detalhe; `h` volta. Ao lado do rótulo, em toda a aba Git, e na sidebar, o resumo: `⚠ 2 crít · 3 alta`, `✓` sem nenhum alerta, e `?` quando algum tipo não pôde ser lido.

A leitura é feita ao abrir a aba Git, ao abrir a sub-aba depois de 5 minutos e com `r`, até 1000 alertas por tipo. Um tipo que falha diz a causa e o que fazer, e os outros continuam. Ler alertas pede escrita no repositório e, em alguns logins, `gh auth refresh -s security_events`.

O pedido do `n` chama o agente `ec-studio-security`, que só lê o repositório, e depois a skill `openspec-propose`, que grava os alertas em `alerts` no `INTENT.md`. A lista mostra a change que cita cada alerta (`⇐ fix-vitest 1/2`).

O painel nunca recebe o valor de um segredo: o `gh` só devolve o tipo, a validade, o arquivo, a linha e o commit. Nenhuma tecla dispensa, reabre ou muda um alerta. No GitLab, no Gitea e no Forgejo a sub-aba só diz que não os lê.

### Specs

| Tecla | Ação |
| --- | --- |
| `i` | Edição rápida do documento |
| `e` | Abre o documento no Helix; nas Issues, a issue com os comentários |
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
| `m` | Nas Issues, os problemas do manual técnico, quando o projeto tem um |

As changes, o detalhe e os documentos se releem sozinhos: a cada 8 segundos com a aba à vista, e até 2 segundos depois de o agente mexer numa change. A edição rápida nunca grava por cima do que mudou no disco sem perguntar, e um documento com mais de 90 000 caracteres só se edita no Helix.

### Issues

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

### Problemas do manual

Num projeto com manual técnico, `m` na sub-aba Issues lista os problemas que ele registra, do mais urgente ao menos, com a issue de cada um.

| Tecla | Ação |
| --- | --- |
| `a` | Abre a issue do problema já preenchida; Enter guarda, e o segundo `a` publica. Num problema com issue, pede um toque a mais |
| `o` | Abre no navegador a página do módulo |
| `f` | Filtra por texto, evidência, módulo ou urgência |
| `m` | Volta às issues, como o `h` |
| `i` | Cria as issues dos problemas visíveis sem issue (dois toques) |

As issues nascem com os rótulos `manual-tecnico` e o da urgência, criados se faltarem. Uma marca invisível no corpo liga cada uma ao problema, e é a mesma do ec-studio do Claude Code: o que um cria o outro reconhece. Mudar a linha da evidência não perde a ligação; reescrever o texto do problema, sim.

O lote cria uma issue a cada 2 segundos e para no primeiro erro. Se o provedor limitar a criação, ele espera 1 minuto e tenta de novo, até 3 vezes. Depois de uma parada, ou de o OpenCode recarregar o plugin, `i` continua de onde parou, sem repetir. Com mais de 500 issues com o rótulo não dá para conferir as repetidas, e nada é criado.

### Projeto

São duas sub-abas. **Resumo** mostra o nome, a versão, o remoto, o estado do git, os últimos 3 commits, as linguagens e a stack; ela não tem teclas próprias. **Manual** mostra o manual técnico do projeto: a contagem de problemas por urgência, os módulos com o que mudou desde a análise de cada um, os críticos, o código sem módulo, os benchmarks e a validação. As teclas são as dela:

| Tecla | Ação |
| --- | --- |
| `u` | Num módulo, põe no prompt o pedido de atualizá-lo; fora de um, o de atualizar os desatualizados |
| `n` | Põe no prompt o pedido de um módulo novo |
| `b` | Põe no prompt o pedido do benchmark de uma change, ativa ou arquivada |
| `c` | Sem manual, põe no prompt o pedido de criar um |
| `i` | Regenera o `index.html` (dois toques) |
| `o` | Abre no navegador a página do cursor, ou o índice |

O painel nunca escreve páginas do manual: ele põe o pedido no prompt, com o tempo e os tokens estimados, e você decide se envia. Quem escreve é o agente, com a skill `ec-studio-manual-tecnico`:

| Pedido | Faz |
| --- | --- |
| `use a skill ec-studio-manual-tecnico: criar` | Propõe a configuração e os módulos, e grava só depois de você confirmar |
| `use a skill ec-studio-manual-tecnico: atualizar 05` | Analisa de novo o módulo 05; `alterados` e `todos` também valem |
| `use a skill ec-studio-manual-tecnico: status` | Diz o que está desatualizado, sem alterar nada |

O manual fica em `manual_tecnico/`, no seu repositório, no mesmo formato do ec-studio do Claude Code.

### Testes

| Tecla | Ação |
| --- | --- |
| `t` | Roda todos os testes |
| `a` | Roda os testes do arquivo do cursor, nas sub-abas Execução e Lentos |
| `x` | Roda só os que falharam na última execução |
| `c` | Roda todos os testes com cobertura |
| `f` | Filtra a lista da sub-aba |
| `e` | Abre no Helix o arquivo do cursor: o teste, o código, na Cobertura, ou o `spec.md`, nas Specs |
| `y` `@` | Num teste que falhou, põe no prompt o nome, o arquivo e a mensagem inteira, sem enviar |

![Painel na aba Testes](docs/assets/painel-testes.png)

São quatro sub-abas: **Execução** (o último resultado, com as falhas primeiro), **Cobertura** (o total, a diferença para a anterior e os arquivos menos cobertos), **Lentos** (os 10 mais lentos e os instáveis) e **Specs** (quantos cenários do OpenSpec têm um teste cujo título começa com o nome deles).

O runner é detectado pela raiz do projeto, nesta ordem: `claude plugin test`, Pest, PHPUnit, Vitest, Jest, pytest e `go test`. O comando fica em `qualidade/config.json`, que você pode editar; sem um deles, escreva o arquivo à mão:

```json
{ "runner": "pest", "formato": "junit", "comando": ["vendor/bin/pest", "--parallel"], "args_resultado": ["--log-junit", "{res}"] }
```

**Um config que o painel não gravou não roda no primeiro toque.** A aba mostra o comando inteiro, e só o segundo toque o aprova, neste computador e para aquele conteúdo. Se o arquivo mudar, ela pergunta de novo.

Roda uma execução por vez no projeto, por até 10 minutos, e ela continua mesmo com o painel ou o OpenCode fechado. O histórico fica em `qualidade/execucoes/`, com as 30 mais recentes, no mesmo formato do ec-studio do Claude Code: o que um grava o outro mostra. A skill `ec-studio-qualidade` responde pelo chat sobre as falhas, a cobertura e os cenários sem teste.

As mensagens de falha e o começo da saída ficam gravados em `qualidade/execucoes/`. Se os seus testes imprimem dados sensíveis, ponha `qualidade/execucoes/` no `.gitignore` do projeto.

No Vitest, a cobertura com um teste falhando depende de `--coverage.reportOnFailure`. O config detectado já a traz; num `qualidade/config.json` gravado pelo ec-studio do Claude Code, acrescente-a em `args_cobertura`.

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
npm run check                                            # tipos e a seção Teclado
npm test                                                 # testes, com o OpenCode simulado
node scripts/check-scenarios.mjs <change>                # cenários do OpenSpec sem teste
node scripts/check-parity.ts [<pasta>]                   # paridade com o ec-studio do Claude Code
./scripts/prints.sh                                      # refaz as imagens de docs/assets
```

`npm run check` também confere a seção [Teclado](#teclado) contra o mapa de teclas do painel: uma tecla que falta, ou uma que o painel não tem, faz ele falhar.

`scripts/check-parity.ts` compara as teclas e os requisitos com os do ec-studio do Claude Code, por padrão em `../ec-studio-claude`, só lendo a pasta dele. O que existe lá e não aqui precisa estar em [docs/diferencas.md](docs/diferencas.md), com o motivo; o que faltar faz ele falhar.

O próprio ec-studio tem um manual técnico, em `manual_tecnico/`: abra-o na sub-aba Manual da aba Projeto, neste repositório. Depois de mudar um domínio, `use a skill ec-studio-manual-tecnico: atualizar alterados` o põe em dia, e a publicação avisa quais módulos ficaram para trás.

### Publicação

```bash
scripts/release.sh minor --dry-run   # as conferências e o resumo, sem mudar nada
scripts/release.sh minor             # patch (o padrão), minor ou major
```

Só no branch `main`, com a árvore limpa e em dia com o `origin/main`. O script roda `npm run check` e `npm test` ao mesmo tempo, mostra a versão nova, o `origin`, os commits que entram e os módulos desatualizados do manual técnico, e pede confirmação; sem terminal, só com `--yes`. Então sobe a versão no `package.json`, no `package-lock.json` e em `docs/index.html`, commita, cria a tag `ec-studio-v<versão>` e envia o branch e a tag juntos.

Se o envio falhar, o commit e a tag ficam só na máquina, e rodar o script de novo envia essa mesma versão. A página de release sai por último, pelo `gh`, pelo `glab` ou pelo `tea`, conforme o `origin`; num host próprio, `EC_FORGE=gitlab` ou `EC_FORGE=gitea` diz qual. Se ela falhar, a versão continua publicada, e a última linha diz `página: pendente (<causa>)`, com o comando para criá-la à mão: `scripts/forge-release.sh <tag> [<tag-anterior>]`.

O que o plugin usa da API do OpenCode está em [docs/opencode-api.md](docs/opencode-api.md), e a conferência à mão em [docs/roteiro-manual.md](docs/roteiro-manual.md).

## Licença

Apache-2.0
