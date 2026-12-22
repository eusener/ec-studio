---
change: release-and-own-manual
---

# Revisão elephant-goldfish

## Rodada 1 · 2026-12-21

Um revisor com as três lentes.

- [x] **[bloqueante]** (spec, tasks 3.x) Quem garante que o manual está atualizado na release?
  - Elephant: "Atualizado" agora é o estado do `manual.py status`; a tarefa 3.1 o confere e o `release.sh` avisa os desatualizados.
- [x] **[bloqueante]** (spec Publicação, D1) Qual o estado depois de um push que falha, e o que faz a segunda execução?
  - Elephant: Envio atômico, e a segunda execução retoma a mesma versão. Requisito "Retomar uma publicação interrompida".
- [x] **[importante]** (spec Publicação) E se a tag existe ou o `main` está atrás do `origin`?
  - Elephant: O script para antes de mudar qualquer coisa. Dois cenários novos e testes na 1.2.
- [x] **[importante]** (spec) O que conta como mudança, e como o update detecta divergência, falta de rede ou de upstream?
  - Elephant: Definido nos cenários; divergência é a recusa do avanço simples.
- [x] **[importante]** (spec Página) A autorização é só rodar o script? A falha da página fica silenciosa?
  - Elephant: Entraram confirmação, `--yes`, `--dry-run` e a última linha com o estado da página.
- [x] **[importante]** (D5) De onde vêm as teclas e requisitos da referência, e se o repositório não existir?
  - Elephant: Fontes, caminho e erro escritos no design; roda sob demanda.
- [x] **[menor]** (spec Documentação) Como o README é lido?
  - Elephant: Só crases nas tabelas da seção `Teclado`.
- [x] **[menor]** (D2, D3) Qual instalador, e de onde vem `github-issues`?
  - Elephant: `scripts/install.sh` da base; `github-issues` é a capability criada pela change `forge-issues`. Escrito no design.

## Rodada 2 · 2026-12-21

Um revisor novo, com a lente de verificação.

- [x] **[importante]** (retomada) E se houver commits depois da tag, ou uma conferência falhar?
  - Elephant: Para sem enviar; cenário novo.
- [x] **[importante]** (`--yes`) O agente pode passá-lo?
  - Elephant: Só com autorização daquela versão, na conversa.
- [x] **[importante]** (D5) Um leitor quebrado daria "sem pendências"?
  - Elephant: Fonte vazia é erro, e as contagens aparecem.
- [x] **[importante]** (manual) O aviso garante o manual atualizado?
  - Elephant: Não: em geral é só aviso. Na primeira release, a tarefa 3.2 atualiza antes de publicar.
- [x] **[menor]** (origin) A comparação usa dados velhos?
  - Elephant: O script busca antes; sem rede, para.
- [x] **[menor]** (módulos) Quais valem?
  - Elephant: Os do design; a spec aponta para eles.
- [x] **[menor]** (diferencas.md) Qual formato?
  - Elephant: Tabela definida em D5.
