---
change: native-panel-foundation
---

# Revisão elephant-goldfish

## Rodada 1 · 2026-12-21

Três revisores, um por lente.

- [x] **[bloqueante]** (tasks 1.1) Com que mensagem, em que commit, e o que fazer se o usuário recusar o commit das mudanças pendentes?
  - Elephant: Commit próprio com três arquivos e mensagem definida; sem autorização, a change para.
- [x] **[bloqueante]** (D1, tasks 1.2) O que conta como protótipo reprovado?
  - Elephant: Critério de aprovação escrito em D1, com itens obrigatórios e desejáveis.
- [x] **[bloqueante]** (D5, critérios) Se só a janela de cópia funcionar, a change termina?
  - Elephant: Não. Escrever no prompt é obrigatório no protótipo, e o INTENT diz que a janela é só reserva.
- [x] **[bloqueante]** (agent-requests) O que o `y` faz com texto já no prompt?
  - Elephant: Pedido curto entra no cursor; bloco de terceiros substitui com dois toques. Textos exatos nos cenários.
- [x] **[importante]** (INTENT) Quais teclas de Git e Specs já existem?
  - Elephant: Premissa: só as da 1.0.0 entram aqui.
- [x] **[importante]** (INTENT) Onde estão os scripts e o manual escolhidos como extras?
  - Elephant: Na change `release-and-own-manual`; escrito nas premissas.
- [x] **[importante]** (studio-distribution) Quem renomeia as skills, e a pessoa fica sem elas no intervalo?
  - Elephant: `openspec-panel-parity` renomeia. O instalador só tira o nome antigo quando o novo existe.
- [x] **[importante]** (studio-distribution) Como reconhecer um link deste projeto?
  - Elephant: Regra exata no requisito, com cenários novos, incluindo `--project`.
- [x] **[importante]** (studio-pane-layout) Como saber que outro painel está aberto?
  - Elephant: D10, com uma regra segura se não der para saber.
- [x] **[importante]** (D3) E se o foco some com um campo aberto, ou o plugin recarrega?
  - Elephant: D3 completado: desarma, volta a NORMAL e guarda o texto.
- [x] **[importante]** (atalhos) E se `<leader><dígito>` colidir?
  - Elephant: Passou para o protótipo, com parada. D12 define `<leader>0` e `<leader>7`.
- [x] **[importante]** (tasks) O que é automático e o que é manual?
  - Elephant: D13 e o roteiro manual.
- [x] **[importante]** (tasks) Requisitos sem tarefa: avisos, comandos, preferências, áreas ausentes.
  - Elephant: Tarefas 2.5 e 3.6.
- [x] **[importante]** (tasks 2.4) Sem testes prévios, como saber que nada mudou?
  - Elephant: A 1.4 cria os testes antes da divisão, e a 2.4 tem limite objetivo.
- [x] **[importante]** (tasks 1.3) O inventário cobre o que não é comando?
  - Elephant: Agora inclui badges, diálogos e textos. Trocas da proposal não contam como perda.
- [x] **[importante]** (file-browser) Qual a ordem de gravidade dos badges?
  - Elephant: Escrita no requisito, igual à referência.
- [x] **[menor]** (D8) Como a troca de tema é percebida?
  - Elephant: Tema do OpenCode é reativo; Omarchy e `cli.json` a cada 2 segundos.
- [x] **[menor]** (layout) De onde vem o 144?
  - Elephant: Da referência; escrito nas premissas.

## Rodada 2 · 2026-12-21

Um revisor novo, com a lente de verificação.

- [x] **[importante]** (tasks 2.4) Quem leva Arquivos e Diffs?
  - Elephant: A própria 2.4, sem mudar comportamento; a 5.x os melhora depois.
- [x] **[importante]** (badges) Removido é um estado?
  - Elephant: É, mas só aparece no badge da pasta.
- [x] **[importante]** (D10) A reserva pode abrir por cima de um diff?
  - Elephant: Podia. Agora a reserva é não abrir sozinho, e isso é dito ao usuário.
- [x] **[importante]** (D11) Os slots da linha recolhida e da sidebar existem?
  - Elephant: Já são usados na 1.0.0; o clique entrou no protótipo, com o atalho como reserva.
- [x] **[importante]** (`m`) E sem `generate.text`?
  - Elephant: Aviso e digitação à mão; cenário em `git-tab-parity`. Até lá vale o gerador atual.
- [x] **[importante]** (links) Quais nomes contam, e o que são `ec-ide` e `ec-spec`?
  - Elephant: Lista exata no requisito.
- [x] **[menor]** (atalhos) `<leader>1` a `6` com o painel fechado?
  - Elephant: Abrem na aba, em NORMAL; cenário novo.
- [x] **[menor]** (agent-requests) Espaço final e pedido de conflito?
  - Elephant: Regra única no requisito; conflito é pedido curto.
