# Spec Delta

## Purpose

Mostra, na aba Projeto do ec-studio e no comando `/ec-projeto`, o essencial do projeto em que a sessão está (identidade, estado do git, linguagens e stack), coletado pelo próprio ec-studio, sem outro plugin.

## ADDED Requirements

### Requirement: Aba Projeto sem outro plugin
A aba Projeto SHALL mostrar os dados do projeto com só o ec-studio instalado. O ec-studio MUST NOT ler `project.json` nem depender de outro plugin para essa aba.

#### Scenario: Só o ec-studio instalado
- **WHEN** nenhum outro mod está instalado e a pessoa abre a aba Projeto (`5` em CODE ou `<leader>5`)
- **THEN** a aba mostra o nome do projeto, o git, as linguagens e a stack

#### Scenario: Arquivo antigo na pasta da sessão
- **WHEN** existe um `project.json` antigo em `$XDG_RUNTIME_DIR/opencode-ec-studio/<sessão>/` com outro nome de projeto
- **THEN** a aba ignora o arquivo e mostra o que o ec-studio coletou

### Requirement: O que a aba Projeto mostra
A aba Projeto SHALL ter duas sub-abas, `Resumo` e `Manual`, numa linha abaixo das abas, como a aba Specs. A sub-aba Resumo SHALL mostrar, nesta ordem: o nome do projeto (raiz do git, ou a pasta fora de um repositório), a versão quando houver, o caminho e o remoto `origin`; a seção git com branch, à frente/atrás, conflitos, staged, modificados, novos e stashes (ou `✓ limpo`) e os últimos 3 commits; a seção linguagens com a barra multicolorida e uma linha por linguagem; e a seção stack, em chips.

#### Scenario: Repositório com mudanças
- **WHEN** a pasta é um repositório na branch `main`, 2 commits à frente, com 1 arquivo em stage
- **THEN** a sub-aba Resumo mostra `main ↑2` e `● 1 staged`, sem `✓ limpo`

#### Scenario: Fora de um repositório
- **WHEN** a pasta não é um repositório git
- **THEN** a seção git diz "sem git nesta pasta" e as outras seções aparecem

#### Scenario: Sub-aba ao abrir
- **WHEN** a pessoa abre a aba Projeto pela primeira vez na sessão
- **THEN** a sub-aba Resumo está ativa, e `[` e `]` trocam entre Resumo e Manual

#### Scenario: Sub-aba guardada
- **WHEN** a pessoa está na sub-aba Manual, vai à aba Specs e volta à aba Projeto
- **THEN** a sub-aba Manual continua ativa, e a sub-aba da aba Specs também não mudou

### Requirement: Fontes da versão e das linguagens
A versão SHALL vir de `package.json`, `composer.json`, `pyproject.toml`, `Cargo.toml` ou `VERSION`. As linguagens SHALL ser a proporção por bytes dos arquivos rastreados pelo git, ignorando `vendor/`, `node_modules/`, `dist/`, `build/`, `.venv/`, `third_party/`, `public/build/` e `*.min.js`.

#### Scenario: Pastas de terceiros não contam
- **WHEN** a maior parte dos bytes rastreados está em `vendor/`
- **THEN** a barra de linguagens desconsidera esses arquivos

### Requirement: Detecção da stack
A stack SHALL listar, sem repetir e nesta ordem: até 3 frameworks do `package.json` (Next.js, Nuxt, Astro, SvelteKit, React, Vue, Svelte, Express, Vite, Tailwind) e o gerenciador (bun, pnpm, yarn ou npm); Laravel ou Composer; uv, Poetry, pyproject ou pip; Cargo; Go mod; Bundler; Ansible; Docker; Nix; e just ou make.

#### Scenario: Projeto Node com pnpm
- **WHEN** a raiz tem `package.json` com versão `1.4.2` e dependência `react`, e um `pnpm-lock.yaml`
- **THEN** a aba mostra `v1.4.2` e a stack `React · pnpm`

### Requirement: Quando os dados são atualizados
Os dados do projeto SHALL ser lidos de novo ao iniciar a sessão, ao fim de cada turno, ao mudar de diretório, a cada 20 segundos, ao tocar em atualizar (`r`) e ao rodar `/ec-projeto`. Duas leituras MUST NOT rodar ao mesmo tempo: um pedido que chega durante uma leitura agenda uma única leitura nova logo depois dela, e quem pediu espera essa leitura. Cada comando da leitura tem limite de 10 segundos.

#### Scenario: Commit feito pelo agente
- **WHEN** o agente faz um commit durante um turno
- **THEN** ao fim do turno a aba mostra o hash e o assunto do commit novo

#### Scenario: Troca de diretório durante uma leitura
- **WHEN** uma leitura está em andamento e a sessão muda de diretório
- **THEN** quando a leitura em curso termina, roda outra, e a aba passa a mostrar o projeto do diretório novo

#### Scenario: Leitura falha ou demora
- **WHEN** o `git ls-files` passa de 10 segundos ou o `git` não está instalado
- **THEN** a seção afetada fica sem dado, as outras aparecem e o painel continua respondendo

### Requirement: Comando /ec-projeto
`/ec-projeto` SHALL ser um comando do ec-studio que pede uma leitura, espera ela terminar e imprime no chat o resumo do projeto (nome, versão, caminho, git, remoto, último commit, linguagens e stack), com o painel aberto, recolhido ou sem doca. Sem nenhum dado, ele imprime `Não consegui ler o projeto.`

#### Scenario: /ec-projeto logo no início
- **WHEN** a primeira leitura da sessão ainda não terminou e a pessoa roda `/ec-projeto`
- **THEN** o comando espera a leitura e imprime o resumo, nunca um resumo vazio

#### Scenario: Painel recolhido
- **WHEN** o painel está recolhido e a pessoa roda `/ec-projeto`
- **THEN** o chat recebe o resumo e o painel continua recolhido

### Requirement: Lugar único do estado do git
A aba Projeto SHALL ser o único lugar que resume branch, à frente/atrás e limpo/sujo do projeto. O cabeçalho do painel e a linha de status MUST NOT repetir esses dados. A aba Git continua mostrando o branch e o que mais precisar para operar.

#### Scenario: Status line sem branch
- **WHEN** o painel está aberto num repositório limpo
- **THEN** a linha de status não mostra o branch nem `✓ limpo`, e a aba Projeto mostra os dois

### Requirement: Sub-aba Manual
A sub-aba Manual SHALL mostrar, nesta ordem:
- o cabeçalho, com a raiz do manual e a contagem por urgência;
- até 5 críticos, com `+N` quando houver mais;
- os módulos, com o número, o título, as alterações desde a análise e a marca `DESATUALIZADO`;
- o código sem módulo, por grupo, com a contagem;
- os benchmarks, do mais recente ao mais antigo;
- a validação, com os erros antes dos avisos e os segredos antes dos outros erros.

#### Scenario: Módulo desatualizado
- **WHEN** o módulo 05 tem 4 arquivos alterados desde a análise e o limiar é 3
- **THEN** a linha do 05 mostra `4 alterados · DESATUALIZADO`

#### Scenario: Críticos
- **WHEN** os resumos trazem 2 problemas críticos distintos
- **THEN** a sub-aba mostra `2 críticos` e as duas linhas, cada uma com o módulo

### Requirement: Detalhe do cursor na sub-aba Manual
A linha do cursor na sub-aba Manual SHALL mostrar, abaixo dela, o detalhe, até 10 linhas: os problemas e os arquivos alterados do módulo, os arquivos do grupo sem módulo, o resumo do benchmark, a evidência e os módulos de um crítico, ou o texto inteiro de uma mensagem de validação. Um módulo com alterações desconhecidas mostra `? alterados`.

#### Scenario: Detalhe do cursor
- **WHEN** o cursor está no grupo sem módulo `app/Services/` com 3 arquivos
- **THEN** os 3 arquivos aparecem abaixo da linha do grupo

### Requirement: Leitura do manual pelo painel
O painel SHALL ler o manual numa só chamada a `painel --json`, passando como `--raiz` a raiz do git da pasta da sessão (ou a pasta, fora de um repositório). A leitura roda ao abrir a sub-aba Manual pela primeira vez na sessão, ao `r`, depois de `i` e ao fim de cada turno do agente, sempre só com a sub-aba à vista. Roda uma chamada ao script por vez: um pedido durante uma leitura agenda uma só leitura depois dela. A leitura MUST NOT rodar no desenho da aba nem alterar arquivos.

#### Scenario: Atualizar à mão
- **WHEN** a pessoa tecla `r` na sub-aba Manual
- **THEN** o painel roda o script de novo e a sub-aba mostra o resultado novo

#### Scenario: Depois de o agente atualizar
- **WHEN** a sub-aba Manual está à vista e um turno do agente termina depois de atualizar o módulo 05
- **THEN** o painel lê o manual de novo, e o 05 deixa de aparecer como desatualizado

#### Scenario: Leitura lenta
- **WHEN** a leitura passa de 30 segundos
- **THEN** a sub-aba mostra o último resultado com o aviso `a leitura não terminou · r tenta de novo`, ou só o aviso, se não havia resultado, e o painel continua respondendo

### Requirement: Estados sem manual
Sem `manual_tecnico/`, a sub-aba Manual SHALL dizer que o projeto não tem manual e oferecer `criar manual`. Sem `python3`, ou com um anterior ao 3.9, SHALL dizer que o manual precisa do `python3` 3.9 ou mais novo. Com o script falhando, SHALL mostrar a primeira linha do erro. Nenhum desses estados MUST afetar a sub-aba Resumo.

#### Scenario: Projeto sem manual
- **WHEN** a pasta da sessão não tem `manual_tecnico/`
- **THEN** a sub-aba Manual diz `Este projeto não tem Manual Técnico` e mostra `c criar manual`

### Requirement: Ações que vão ao prompt
Na sub-aba Manual, as ações que precisam do agente SHALL pôr no prompt, sem enviar, o pedido `use a skill ec-studio-manual-tecnico: <modo>`:
- `u`: `atualizar <NN>` no módulo do cursor, ou `atualizar alterados` fora dele;
- `n`: `novo-modulo <nome>`;
- `b`: `benchmark <change>`;
- `c`, só sem manual: `criar`.

O rótulo de `u` e de `n` MUST dizer o custo (cerca de 15 min e 250 mil tokens por módulo), e o de `c`, que cada módulo criado custa o mesmo.

#### Scenario: Atualizar os desatualizados
- **WHEN** 05 e 06 estão desatualizados e a pessoa tecla `u` fora de um módulo
- **THEN** o rótulo mostra `u atualizar 2 módulos (~30 min, ~500 mil tokens)`, e o prompt recebe `use a skill ec-studio-manual-tecnico: atualizar alterados`, sem envio

#### Scenario: Nada desatualizado
- **WHEN** nenhum módulo está desatualizado e a pessoa tecla `u` fora de um módulo
- **THEN** a sub-aba avisa `nada desatualizado` e o prompt não muda

### Requirement: Campos de módulo novo e de benchmark
`n` e `b` SHALL abrir um campo de uma linha; Enter põe o pedido no prompt, e Esc ou Enter com o campo vazio fecham sem mudar o prompt. O texto MUST ser limpo antes de ir ao prompt: quebras de linha e `/` no início saem, e o tamanho fica em 80 caracteres. Em `b`, o nome precisa ser uma change de `openspec/changes/` ou do arquivo; senão o campo diz `change não encontrada` e continua aberto.

#### Scenario: Módulo novo
- **WHEN** a pessoa tecla `n`, digita `Notificações` e Enter
- **THEN** o prompt recebe `use a skill ec-studio-manual-tecnico: novo-modulo Notificações`, sem envio

#### Scenario: Benchmark de change inexistente
- **WHEN** a pessoa tecla `b`, digita `nao-existe` e Enter
- **THEN** o campo mostra `change não encontrada`, e o prompt não muda

### Requirement: Ações que o painel roda
Na sub-aba Manual, `i` SHALL regenerar o `index.html` com dois toques, como as outras ações de dois toques do painel (o primeiro mostra `i de novo regenera o índice`, e qualquer outra tecla desarma), e depois ler o manual de novo, o que já valida. Uma falha mostra a primeira linha do erro.

#### Scenario: Regenerar o índice
- **WHEN** a pessoa tecla `i` duas vezes
- **THEN** o `index.html` é regenerado, o manual é lido de novo, e a sub-aba mostra a contagem de erros e avisos

#### Scenario: Validação acusa segredo
- **WHEN** a leitura acha um possível segredo numa página
- **THEN** a seção Validação mostra o erro com o arquivo e a linha antes dos outros erros, sem o valor

### Requirement: Abrir o manual no navegador
Na sub-aba Manual, `o` SHALL abrir no navegador a página do módulo do cursor, o benchmark do cursor, ou o `index.html`. O painel MUST abrir só arquivos `.html` de nome simples (sem `/` e sem `-` no início) cujo caminho real, resolvidos os links simbólicos, fica dentro do manual, por caminho absoluto. Num crítico, `o` abre a página do primeiro módulo dele.

#### Scenario: Arquivo suspeito
- **WHEN** o `modulos.json` dá a um módulo o arquivo `../../etc/passwd`
- **THEN** `o` nesse módulo diz `arquivo inválido no manifesto` e não abre nada

### Requirement: Teclas da aba Projeto
O mapa de teclas, a ajuda e o README SHALL listar as teclas da sub-aba Manual (`u`, `n`, `b`, `c`, `i`, `o`), o `r` também nela e o uso de `[` e `]` também na aba Projeto. As teclas MUST NOT colidir com as comuns.

#### Scenario: Ajuda na sub-aba Manual
- **WHEN** a pessoa abre a ajuda (`0`) na sub-aba Manual
- **THEN** a ajuda lista as seis teclas com as suas ações

### Requirement: Manual no Workbench
No Workbench, a sub-aba Manual SHALL usar duas colunas: à esquerda, a lista (críticos, módulos, código sem módulo, benchmarks, validação); à direita, o detalhe do item do cursor sem o limite de 10 linhas.

#### Scenario: Detalhe do módulo
- **WHEN** o Workbench está aberto na sub-aba Manual com o cursor no módulo 05
- **THEN** a coluna da direita mostra os problemas do 05 por urgência e os arquivos alterados desde a análise
