---
change: git-tab-parity
---

# Revisão elephant-goldfish

## Rodada 1 · 2026-12-21

Um revisor com as três lentes.

- [x] **[bloqueante]** (Sub-abas) A spec exige CI e Segurança, que são de outras changes.
  - Elephant: Só aparecem quando existem. O INTENT diz onde esses cenários são verificados.
- [x] **[bloqueante]** (specs) `hooks/git.ts` e "como hoje" não existem aqui.
  - Elephant: Trocados por comportamento descrito.
- [x] **[importante]** (pedidos) O que envia direto?
  - Elephant: Nada nesta aba; premissa escrita.
- [x] **[importante]** (tasks) Requisitos sem tarefa.
  - Elephant: Tarefas 1.4 e 4.6 novas, e a 2.1 e a 3.2 citam os requisitos.
- [x] **[importante]** (D3) Faltam números, textos e padrões.
  - Elephant: D6 e D7.
- [x] **[importante]** (clone, Helix) Como distinguir `dono/repo` de caminho, e sem `hx`?
  - Elephant: D8.
- [x] **[menor]** (worktrees) Destino ocupado, branch em uso e o que é "suja"?
  - Elephant: Cenário novo, definição e testes na 3.4.
- [x] **[menor]** (termos) Workbench, linhas e dois toques sem definição.
  - Elephant: São da change base, citada nas premissas.

## Rodada 2 · 2026-12-21

Um revisor novo, com a lente de verificação.

- [x] **[importante]** (Sub-abas) Cenários que esta change não consegue mostrar.
  - Elephant: A condição "existe" está nos cenários; os dois passam com uma sub-aba de teste registrada.
- [x] **[importante]** (D7) Onde está o texto do pedido da mensagem?
  - Elephant: Nas constantes da referência, nomeadas em D7.
- [x] **[importante]** (D6) A limpeza estragaria um commit que cita OpenCode?
  - Elephant: Estragaria. D6 estava errada sobre a referência; agora só linhas de coautoria e `Generated with` saem.
- [x] **[importante]** (D8) `../x` passa na regra?
  - Elephant: Não: a recusa vem antes. Escrito e testado.
- [x] **[importante]** (tasks 4.3) Como testar `gh` e remoto protegido?
  - Elephant: CLI simulado e um `pre-receive` que recusa.
- [x] **[importante]** (worktrees, D2) Nome da pasta, `forçar?`, branch e coluna direita?
  - Elephant: Requisitos e cenários novos.
- [x] **[menor]** (clone) Cenário no lugar errado.
  - Elephant: Movido.
- [x] **[menor]** (conflitos) "O agente recebe"?
  - Elephant: O prompt recebe, sem enviar.
