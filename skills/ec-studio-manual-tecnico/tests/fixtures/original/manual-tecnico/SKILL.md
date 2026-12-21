---
name: manual-tecnico
description: Mantém atualizado o Manual Técnico funcional do corePlatform em manual_tecnico/ (index.html + uma página HTML por módulo, com fluxos, exemplos, análise crítica e problemas por urgência). Use sempre que o usuário pedir para atualizar, revisar, regenerar ou checar o manual técnico, o descritivo funcional, a documentação dos módulos ou a lista de problemas/urgências; quando perguntar quais módulos estão desatualizados; quando quiser documentar um módulo novo; depois de mudanças grandes num domínio, quando ele quiser que a documentação acompanhe; ou quando pedir para registrar no manual um benchmark ou documento de mudança (medição antes/depois de uma change OpenSpec). Comandos: /manual:status, /manual:atualizar, /manual:indice, /manual:novo-modulo, /manual:benchmark.
argument-hint: "[status | atualizar <NN...|alterados|todos> | indice | novo-modulo <nome> | benchmark <change>]"
---

# Manual Técnico — atualização

O manual vive em `manual_tecnico/` e é gerado em duas camadas:

| Camada | Quem produz | Onde |
|---|---|---|
| Páginas de módulo (análise profunda) | subagentes, um por módulo | `manual_tecnico/modulos/NN-*.html` |
| Resumo estruturado de cada módulo | os mesmos subagentes | `manual_tecnico/dados/resumos/NN.txt` |
| Manifesto: escopo de código e commit analisado | você, via script | `manual_tecnico/dados/modulos.json` |
| Análise consolidada (texto do índice) | você, revisando os resumos | `manual_tecnico/dados/consolidado.html` |
| Benchmarks / documentos de mudança | você, a partir da medição de uma change | `manual_tecnico/docs/*.html` (metadados `manual:*` no `<head>`) |
| `index.html` (cards, estatísticas, benchmarks, tabela de problemas) | script, de forma determinística | gerado a partir das camadas acima |

O script `scripts/manual.py` faz tudo o que é mecânico: detectar o que mudou, montar o prompt, gerar o índice, validar e marcar. O que exige julgamento fica com você e com os subagentes: ler o código, analisar e escrever. Dessa divisão vem a consistência entre atualizações.

Rode sempre a partir de `corePlatform/`. Nos exemplos, `$M` abrevia `.claude/skills/manual-tecnico/scripts/manual.py` (executável). Escreva o caminho completo no Bash, porque o zsh não divide variáveis em palavras:

```bash
$M status            # o que ficou desatualizado (git diff no escopo de cada módulo desde o commit analisado)
$M status 05 --detalhe
$M cobertura         # arquivos de domínio que nenhum módulo cobre
$M prompt 05         # prompt pronto para o subagente do módulo 05
$M validar [NN...]   # estrutura, formato do resumo, links, benchmarks de docs/ e varredura de segredos
$M marcar 05 06      # grava HEAD (back e front) como analisado para esses módulos
$M indice            # regenera index.html (módulos + seção Benchmarks)
```

## Fluxo 1 — Status (`/manual:status`)

1. Rode `$M status` e `$M cobertura`.
2. Apresente uma tabela curta: quais módulos estão desatualizados, quantos arquivos mudaram e os principais arquivos (`--detalhe`). Mostre também se há código sem dono.
3. Recomende quais módulos atualizar. Não atualize nada nesse fluxo.

## Fluxo 2 — Atualizar módulos (`/manual:atualizar`)

Argumentos: lista de números (`05 06`), `alterados` (padrão: os que o `status` marca como DESATUALIZADO) ou `todos`.

1. **Escolha os módulos.** Com `alterados`, rode `$M status` e use os marcados como DESATUALIZADO. Cada módulo custa um subagente longo, por volta de 250 mil tokens e 15 minutos. Se o usuário não nomeou os módulos e a lista passar de 4, mostre a lista e confirme antes de disparar.
2. **Dispare os subagentes em paralelo**, todos na mesma mensagem e em background. Para cada módulo, rode `$M prompt NN` e passe a saída inteira como `prompt` de um `Agent` `general-purpose` com descrição `Manual: módulo NN`. O prompt já traz o modo (CRIAÇÃO ou ATUALIZAÇÃO), o escopo, os arquivos alterados e as regras de segurança. Não o resuma.
3. **Enquanto rodam**, avise o usuário que estão em andamento e não invente resultados. Cada subagente grava a página e o resumo diretamente.
4. **Ao terminar cada um**, rode `$M validar NN`. Se houver ERRO, corrija o que for mecânico (resumo fora do formato, seção sem id) ou peça ao mesmo subagente, via SendMessage, que corrija.
5. **Revise o consolidado** (`dados/consolidado.html`) com base nos resumos atualizados. Este passo é seu e não pode ser pulado, porque o texto do consolidado não se atualiza sozinho:
   - a lista "Ação imediata" deve conter os críticos atuais **sem repetição** (o mesmo problema pode aparecer em vários módulos). Ajuste o número de "críticos distintos" no texto;
   - retire os itens corrigidos e inclua os críticos novos;
   - ajuste a tabela de "Erros sistêmicos" (coluna "Onde aparece") e os acertos gerais se o quadro mudou.
   Leia `references/consolidado.md` para os critérios.
6. **Feche:** rode `$M marcar <NN...>` (só nos módulos efetivamente atualizados), depois `$M indice` e `$M validar`.
7. **Relate:** quais módulos foram atualizados, os críticos novos e os corrigidos, e a contagem antes e depois. Se surgirem críticos novos de segurança, destaque-os primeiro.

## Fluxo 3 — Só o índice (`/manual:indice`)

Use depois de editar à mão um resumo, o consolidado ou o template: `$M indice && $M validar`. Não chama subagentes.

## Fluxo 4 — Módulo novo (`/manual:novo-modulo`)

1. Rode `$M cobertura --detalhe` para ver o código sem dono e confirme com o usuário o nome e o escopo do módulo.
2. Acrescente a entrada em `dados/modulos.json`: o próximo `num` livre, `arquivo` como `NN-slug.html`, `titulo`, `escopo.backend`, `escopo.frontend` e `escopo.excluir` (globs fnmatch, em que `*` também atravessa `/`), sem o campo `analisado`. Se o código tinha dono em outro módulo, acrescente-o ao `excluir` daquele módulo.
3. Siga o Fluxo 2 só para esse número. O `prompt` sai em modo CRIAÇÃO porque a página ainda não existe.
4. O card e a entrada no TOC do índice surgem sozinhos a partir do manifesto.

## Fluxo 5 — Benchmark / documento de mudança (`/manual:benchmark`)

Registra no manual uma mudança com medição antes e depois (normalmente uma change OpenSpec com um `medicao.md`). Não chama subagentes.

1. **Localize a fonte.** Argumento: o nome da change. Procure em `openspec/changes/` e `openspec/changes/archive/` do coreFrontend e do corePlatform os artefatos (`proposal.md`, `design.md`, `tasks.md`, `medicao.md`). Se não houver medição registrada, pergunte ao usuário antes de inventar números: um benchmark sem medição não entra no manual.
2. **Escreva a página** em `manual_tecnico/docs/<nome-da-change>.html` a partir de `manual_tecnico/assets/_template_benchmark.html`:
   - preencha os metadados `manual:*` do `<head>`: `tipo` = `benchmark`, `titulo`, `data` (AAAA-MM-DD, a do arquivamento ou da medição), `resumo` (uma frase), `change`, `modulos` (números dos módulos afetados) e de 1 a 4 `destaque` no formato `valor | rótulo`;
   - mantenha as seções com os ids `resumo`, `metodo`, `antes`, `depois` e `comparacao` (o `$M validar` exige) e, se fizer sentido, `problema`, `mudancas`, `decisoes`, `conferencia`, `pendencias`;
   - copie a medição **inteira e sem arredondar**: método, tabelas de antes e depois, comparação, conferência das telas. Diga o que não foi medido ou conferido e por quê;
   - use só as classes de `style.css` (`stats`, `callout why/warn/bad/ok`, `ok-list`, `bad-list`, `table-wrap`, `sev sev-*`).
3. **Feche:** `$M indice && $M validar`. O cartão aparece sozinho na seção **Benchmarks** do índice, do mais recente para o mais antigo, com link para a página e para os módulos citados em `manual:modulos`.
4. **Relate:** caminho da página, destaques e o resultado da validação.

Uma página em `docs/` sem `manual:tipo` (ou com tipo desconhecido) não aparece no índice; o `$M validar` avisa.

## Regras que valem em todos os fluxos

- **Banco de dados:** os subagentes e você só leem código. Nunca rode migrate, db:*, tinker, seeders nem testes para "verificar" algo do manual (regra inviolável do CLAUDE.md). `route:list` e `schedule:list` são permitidos.
- **Segredos:** o manual cita `arquivo:linha`, nunca o valor de um token ou senha. O `$M validar` varre padrões conhecidos. Se acusar, remova o valor antes de qualquer outra coisa.
- **Gravação de resumos:** prefira a ferramenta Write a heredoc no Bash. O hook `guard-destructive-db` bloqueia comandos cujo texto contenha nomes de comandos destrutivos, e os resumos às vezes os citam.
- **Visual:** o manual segue a família New do frontend (design system Core Platform OceanBlue). Os tokens de `manual_tecnico/assets/style.css` espelham `coreFrontend/src/styles/theme.tsx` (`createOceanBlueTheme`), `novaMolduraCores.ts` e `components/new/newStyles.ts`. Se o tema do frontend mudar, atualize as variáveis do `:root` e o `TEMA_CLARO`/`TEMA_ESCURO` do Mermaid em `diagramas.js`. O logotipo vem de `LogotipoCorePlatform.tsx` (`assets/logo-moldura-*.svg`). Não use cor, raio ou sombra literal fora das variáveis. A fonte é a Outfit (`FONTE_NOVA_MOLDURA` em `novaMolduraCores.ts`), com IBM Plex Mono para código; as fontes e o logotipo estão embutidos em base64 no `style.css`, para o manual funcionar aberto direto do disco (`file://`, onde o Chrome bloqueia fontes externas) e sem internet. Não troque por `@import` do Google Fonts. Ao mudar `style.css` ou `diagramas.js`, suba o `?v=` dos links em todas as páginas e nos dois templates, para furar o cache do navegador.
- **Template:** mudanças de layout vão em `manual_tecnico/assets/_template_modulo.html` (páginas de módulo), `manual_tecnico/assets/_template_benchmark.html` (benchmarks), `assets/index_template.html` desta skill (índice), `manual_tecnico/assets/style.css` e `manual_tecnico/assets/diagramas.js`. Páginas antigas só herdam mudanças de head ou estrutura quando forem regeneradas ou ajustadas por script.
- **Prompt:** para mudar o que os subagentes fazem, edite `references/prompt-modulo.md`, nunca o prompt gerado.

## Verificação visual (opcional)

`$M validar` não executa Mermaid. Para garantir que todos os diagramas renderizam, sirva a pasta (`python3 -m http.server 8765 --bind 127.0.0.1` em `manual_tecnico/`), abra `index.html` com o Playwright e rode no console o trecho de `references/verificacao.md`. Depois encerre o servidor.
