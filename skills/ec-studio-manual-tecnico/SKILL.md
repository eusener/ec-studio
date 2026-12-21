---
name: ec-studio-manual-tecnico
description: Cria e mantém o Manual Técnico funcional de um projeto em manual_tecnico/ (index.html + uma página HTML por módulo, com fluxos, exemplos, análise crítica e problemas por urgência). Use quando o usuário pedir para criar, atualizar, revisar, regenerar ou checar o manual técnico, o descritivo funcional, a documentação dos módulos ou a lista de problemas por urgência; quando perguntar quais módulos estão desatualizados; quando quiser documentar um módulo novo; depois de mudanças grandes num domínio, quando ele quiser que a documentação acompanhe; ou quando pedir para registrar no manual um benchmark (medição antes e depois de uma change do OpenSpec). Modos: status, atualizar, indice, novo-modulo, benchmark, criar.
---

# Manual Técnico

O pedido traz o modo depois dos dois-pontos, como em `use a skill ec-studio-manual-tecnico: atualizar 05`:

```
[status | atualizar <NN...|alterados|todos> | indice | novo-modulo <nome> | benchmark <change> | criar]
```

Sem um modo, tire-o do que o usuário pediu; na dúvida, use `status`, que não altera nada.

O manual vive em `manual_tecnico/`, na raiz do projeto (ou numa subpasta de primeiro nível dela), e é gerado em duas camadas:

| Camada | Quem produz | Onde |
|---|---|---|
| Páginas de módulo (análise profunda) | subagentes, um por módulo | `manual_tecnico/modulos/NN-*.html` |
| Resumo estruturado de cada módulo | os mesmos subagentes | `manual_tecnico/dados/resumos/NN.txt` |
| Manifesto: escopo de código e commit analisado | você, via script | `manual_tecnico/dados/modulos.json` |
| Configuração: repositórios, raízes, stack, regras | você, no modo criar | `manual_tecnico/dados/config.json` |
| Análise consolidada (texto do índice) | você, revisando os resumos | `manual_tecnico/dados/consolidado.html` |
| Benchmarks / documentos de mudança | você, a partir da medição de uma change | `manual_tecnico/docs/*.html` (metadados `manual:*` no `<head>`) |
| `index.html` (cards, estatísticas, benchmarks, tabela de problemas) | script, de forma determinística | gerado a partir das camadas acima |

O script `scripts/manual.py` desta skill faz tudo o que é mecânico: detectar o que mudou, montar o prompt, gerar o índice, validar e marcar. O que exige julgamento fica com você e com os subagentes: ler o código, analisar e escrever. Dessa divisão vem a consistência entre atualizações.

Rode sempre o script desta skill, nunca uma cópia que o projeto tenha. Nos exemplos, `$M` abrevia `python3 <pasta desta skill>/scripts/manual.py`, em que a pasta é a que o OpenCode informa ao carregar a skill (`Base directory for this skill:`). Se ela não aparecer, a pasta é `~/.config/opencode/skills/ec-studio-manual-tecnico`, ou `.opencode/skills/ec-studio-manual-tecnico` numa instalação por projeto. Escreva o caminho completo em cada comando: não conte com uma variável do shell. O script acha `manual_tecnico/` a partir da raiz do git; `--raiz <pasta>` aponta outra.

```bash
$M status            # o que ficou desatualizado (git diff no escopo de cada módulo desde o commit analisado)
$M status 05 --detalhe
$M cobertura         # arquivos de domínio que nenhum módulo cobre
$M prompt 05         # prompt pronto para o subagente do módulo 05
$M validar [NN...]   # estrutura, formato do resumo, links, benchmarks de docs/ e varredura de segredos
$M marcar 05 06      # grava o HEAD de cada repositório como analisado para esses módulos
$M indice            # regenera index.html (módulos + seção Benchmarks)
$M painel --json     # tudo o que o painel do ec-studio mostra, num JSON só (só lê)
```

## Configuração do manual

`manual_tecnico/dados/config.json` diz ao script o que muda de projeto para projeto. Todos os campos são opcionais; o que faltar usa um padrão neutro:

```json
{
  "repositorios": { "app": "." },
  "raizes_dominio": ["src/app/"],
  "stack": "Python 3.13, FastAPI, SQLAlchemy",
  "proibidos": ["alembic upgrade"],
  "metricas": [{ "glob": "src/**/*.py", "rotulo": "arquivos Python" }],
  "segredos": [{ "regex": "tok_[A-Za-z0-9]{32}", "rotulo": "token interno" }],
  "limiar": 3
}
```

- `repositorios`: nome → caminho relativo à raiz do manual (um repositório ao lado dela também vale, como `../web`). As chaves do `escopo` de cada módulo são esses nomes, mais `excluir`.
- `raizes_dominio`: pastas cujo código precisa ter módulo (a `cobertura`). Sem elas, vale todo arquivo rastreado fora de pastas de terceiros.
- `stack` e `proibidos`: entram no prompt do subagente. `proibidos` só acrescenta às regras fixas (nada de migrations, seeders, testes nem comandos de banco).
- `metricas`: o que o índice conta na apresentação.
- `segredos`: padrões extras para o `validar`, além dos fixos.
- `limiar`: a partir de quantos arquivos alterados um módulo fica DESATUALIZADO.

Um manual anterior à configuração (sem `config.json`) continua funcionando com os valores de antes, sem mudar nenhum arquivo dele.

## Modo `status`

1. Rode `$M status` e `$M cobertura`.
2. Apresente uma tabela curta: quais módulos estão desatualizados, quantos arquivos mudaram e os principais arquivos (`--detalhe`). Mostre também se há código sem dono e qual módulo deveria absorvê-lo.
3. Recomende quais módulos atualizar, por exemplo `use a skill ec-studio-manual-tecnico: atualizar 05 06`. Não altere nenhum arquivo nesse modo.

## Modo `atualizar`

Argumentos: lista de números (`05 06`), `alterados` (padrão: os que o `status` marca como DESATUALIZADO) ou `todos`.

0. **Confira o tema.** Se `manual_tecnico/assets/_template_modulo.html` não existir (um manual montado à mão, sem o modo `criar`), copie para `manual_tecnico/assets/` os arquivos de `assets/novo/` desta skill que faltarem, sem sobrescrever nenhum, e diga isso no relato. Sem o template, o subagente não tem por onde montar a página.
1. **Escolha os módulos.** Com `alterados`, rode `$M status` e use os marcados como DESATUALIZADO. Cada módulo custa um subagente longo, por volta de 250 mil tokens e 15 minutos. Se o usuário não nomeou os módulos e a lista passar de 4, mostre a lista e confirme antes de disparar.
2. **Dispare os subagentes em paralelo**, todos na mesma mensagem. Para cada módulo, rode `$M prompt NN` e passe a saída inteira como o pedido de um subagente do OpenCode que possa ler e gravar arquivos (`general`, por exemplo), com a descrição `Manual: módulo NN`. O prompt já traz o modo (CRIAÇÃO ou ATUALIZAÇÃO), o escopo, os arquivos alterados e as regras de segurança. Não o resuma.
   **Sem a ferramenta de subagente nesta sessão**, faça você mesmo, um módulo por vez: rode `$M prompt NN`, siga a saída inteira, passe pelo passo 4 e pelo `$M marcar NN` e só então comece o próximo. Avise o usuário de que assim demora mais.
3. **Enquanto rodam**, diga ao usuário que estão em andamento e não invente resultados. Cada subagente grava a página e o resumo diretamente.
4. **Ao terminar cada um**, rode `$M validar NN`. Se houver ERRO, corrija o que for mecânico (resumo fora do formato, seção sem id) ou peça a correção ao mesmo subagente, se a sessão permitir continuá-lo; senão, corrija você.
5. **Revise o consolidado** (`dados/consolidado.html`) com base nos resumos atualizados. Este passo é seu e não pode ser pulado, porque o texto do consolidado não se atualiza sozinho:
   - a lista "Ação imediata" deve conter os críticos atuais **sem repetição** (o mesmo problema pode aparecer em vários módulos). Ajuste o número de "críticos distintos" no texto;
   - retire os itens corrigidos e inclua os críticos novos;
   - ajuste a tabela de "Erros sistêmicos" (coluna "Onde aparece") e os acertos gerais se o quadro mudou.
   Leia `references/consolidado.md` para os critérios.
6. **Feche:** rode `$M marcar <NN...>` (só nos módulos efetivamente atualizados), depois `$M indice` e `$M validar`.
7. **Relate:** quais módulos foram atualizados, os críticos novos e os corrigidos, e a contagem antes e depois. Se surgirem críticos novos de segurança, destaque-os primeiro.

## Modo `indice`

Use depois de editar à mão um resumo, o consolidado ou o template: `$M indice && $M validar`. Não chama subagentes. Informe a contagem de problemas por urgência e os erros e avisos da validação.

## Modo `novo-modulo`

1. Rode `$M cobertura --detalhe` para ver o código sem dono e confirme com o usuário o número, o título e o escopo do módulo antes de gravar.
2. Acrescente a entrada em `dados/modulos.json`: o próximo `num` livre, `arquivo` como `NN-slug.html`, `titulo` e o `escopo` com uma chave por repositório do `config.json` (e `excluir`, se preciso), em globs fnmatch, em que `*` também atravessa `/`. Não ponha o campo `analisado`. Se o código tinha dono em outro módulo, acrescente-o ao `excluir` daquele módulo.
3. Siga o modo `atualizar` só para esse número. O `prompt` sai em modo CRIAÇÃO porque a página ainda não existe.
4. O card e a entrada no TOC do índice surgem sozinhos a partir do manifesto.

## Modo `benchmark`

Registra no manual uma mudança com medição antes e depois (normalmente uma change do OpenSpec com um `medicao.md`). Não chama subagentes.

1. **Localize a fonte.** Argumento: o nome da change. Procure em `openspec/changes/` e `openspec/changes/archive/` de cada repositório do `config.json` (sem ele, dos repositórios do `modulos.json`) os artefatos (`proposal.md`, `design.md`, `tasks.md`, `medicao.md`). Não procure fora desses repositórios. Se não houver medição registrada, pergunte ao usuário antes de inventar números: um benchmark sem medição não entra no manual.
2. **Escreva a página** em `manual_tecnico/docs/<nome-da-change>.html` a partir de `manual_tecnico/assets/_template_benchmark.html`:
   - preencha os metadados `manual:*` do `<head>`: `tipo` = `benchmark`, `titulo`, `data` (AAAA-MM-DD, a do arquivamento ou da medição), `resumo` (uma frase), `change`, `modulos` (números dos módulos afetados) e de 1 a 4 `destaque` no formato `valor | rótulo`;
   - mantenha as seções com os ids `resumo`, `metodo`, `antes`, `depois` e `comparacao` (o `$M validar` exige) e, se fizer sentido, `problema`, `mudancas`, `decisoes`, `conferencia`, `pendencias`;
   - copie a medição **inteira e sem arredondar**: método, tabelas de antes e depois, comparação, conferência das telas. Diga o que não foi medido ou conferido e por quê;
   - use só as classes do `style.css` do manual (`stats`, `callout why/warn/bad/ok`, `ok-list`, `bad-list`, `table-wrap`, `sev sev-*`).
3. **Feche:** `$M indice && $M validar`. O cartão aparece sozinho na seção **Benchmarks** do índice, do mais recente para o mais antigo, com link para a página e para os módulos citados em `manual:modulos`.
4. **Relate:** caminho da página, destaques e o resultado da validação.

Uma página em `docs/` sem `manual:tipo` (ou com tipo desconhecido) não aparece no índice; o `$M validar` avisa.

## Modo `criar`

Monta um manual novo num projeto que não tem `manual_tecnico/`. Siga `references/criar.md`. O modo para na configuração: grava `config.json`, `modulos.json`, o consolidado inicial e o tema, regenera o índice e **não** gera páginas de módulo, que vêm depois pelo modo `atualizar`.

## Regras que valem em todos os modos

- **Só ler código:** os subagentes e você só leem código. Nunca rode migrations, seeders, testes nem comandos que mexam no banco de dados para "verificar" algo do manual, nem os comandos de `proibidos` do `config.json`. Comandos que só listam (`--help`, listagem de rotas) são permitidos. Esta regra é uma instrução, não um bloqueio: projetos que precisam de bloqueio usam um hook próprio.
- **Segredos:** o manual cita `arquivo:linha`, nunca o valor de um token ou senha. O `$M validar` varre os padrões conhecidos e os do `config.json`. Se acusar, remova o valor antes de qualquer outra coisa e rode de novo.
- **Gravação de resumos:** prefira a ferramenta de gravar arquivos a um heredoc no terminal; os resumos às vezes citam nomes de comandos que hooks de proteção do projeto bloqueiam.
- **Visual:** o tema do manual é o do projeto: `manual_tecnico/assets/style.css` (as cores, as fontes), `diagramas.js` (que lê as cores dos diagramas das variáveis do `style.css`) e, se o projeto tiver, `assets/_template_indice.html`. Um manual novo nasce com o tema neutro desta skill (claro e escuro, fontes do sistema, sem logotipo e sem recursos externos, para abrir direto do disco e sem internet). Para trocar o tema, troque esses arquivos do projeto; o script nunca os sobrescreve. Use só cores das variáveis do `style.css`. Ao mudar `style.css` ou `diagramas.js`, suba o `?v=` dos links em todas as páginas e nos templates, para furar o cache do navegador.
- **Template:** mudanças de layout vão em `manual_tecnico/assets/_template_modulo.html` (páginas de módulo), `_template_benchmark.html` (benchmarks), `_template_indice.html` (índice, quando o projeto tem um), `style.css` e `diagramas.js`. Páginas antigas só herdam mudanças de head ou estrutura quando forem regeneradas ou ajustadas por script.
- **Prompt:** para mudar o que os subagentes fazem, edite `references/prompt-modulo.md` desta skill ou o `config.json` do projeto, nunca o prompt gerado.

## Verificação visual (opcional)

`$M validar` não executa Mermaid. Para garantir que todos os diagramas renderizam, sirva a pasta (`python3 -m http.server 8765 --bind 127.0.0.1` em `manual_tecnico/`), abra `index.html` num navegador controlado (Playwright, por exemplo) e rode no console o trecho de `references/verificacao.md`. Depois encerre o servidor.
