---
name: ec-spec-review
description: Revisão elephant-goldfish de uma change do OpenSpec. Inicia subagentes ec-spec-goldfish sem contexto que só leem os artefatos e questionam a proposta; depois a sessão principal (o elephant, com todo o contexto) responde cada pergunta, corrige os artefatos e registra tudo em REVIEW.md. Use quando o usuário pedir para revisar, questionar ou validar uma proposta/change, ou quando a skill openspec-propose pedir.
---

Dois papéis:

- **Goldfish**: subagentes `ec-spec-goldfish`, novos, sem memória da conversa. Leem só os arquivos da change e perguntam tudo o que não está escrito. O que eles não entendem é furo da proposta.
- **Elephant**: você, a sessão principal. Lembra da conversa, conhece o código e o histórico. Responde cada pergunta, e quando a resposta não está nos artefatos, corrige os artefatos: a resposta tem que ficar escrita, não só dita.

Esta skill é de planejamento: edita só arquivos da change (INTENT.md, proposal, design, specs, tasks, REVIEW.md). Não edite código.

## Passos

1. **Escolha a change.** Se o usuário não disse qual, rode `openspec list --json`; havendo só uma ativa, use-a; havendo várias, pergunte. Rode `openspec status --change "<nome>" --json` e pegue `changeRoot` e os caminhos em `artifactPaths.*.existingOutputPaths`.

2. **Garanta o INTENT.md.** Sem ele, os goldfish não têm contra o que julgar. Se não existir, crie seguindo a skill `ec-spec-intent` antes de seguir.

3. **Monte a lista de arquivos**, caminhos absolutos: `INTENT.md`, `proposal.md`, `design.md` (se existir), cada `specs/**/spec.md`, `tasks.md`. Inclua o `REVIEW.md` anterior só na rodada 2.

4. **Solte os goldfish em paralelo**: três chamadas de subagente (`task` / subagente `ec-spec-goldfish`) na mesma mensagem, uma por lente. Cada prompt leva só: a lente, a lista de arquivos e a frase "Leia somente estes arquivos." Não explique a change, não resuma a conversa, não diga o que você acha: isso contaminaria o goldfish.

   - **Lente 1 · Intenção**: a proposta entrega o que o INTENT.md pede? Falta algo? Sobra escopo? Os critérios de sucesso são cobertos por requisitos e tarefas?
   - **Lente 2 · Lacunas e riscos**: ambiguidades, casos de borda, falhas, dados existentes e migração, segurança, compatibilidade, dependências não declaradas.
   - **Lente 3 · Executabilidade**: as tasks são concretas, ordenadas, verificáveis e cobrem cada requisito? Os cenários das specs são testáveis? Alguém sem contexto saberia quando terminou?

   Se o usuário pedir mais rigor, use cinco goldfish (acrescente "Lente 4 · Simplicidade: dá para entregar o objetivo com menos?" e "Lente 5 · Contradições entre os artefatos").

5. **Consolide.** Junte as perguntas, elimine duplicadas, mantenha a severidade mais alta quando duas lentes acharem a mesma coisa.

6. **Responda como elephant**, pergunta por pergunta:
   - Se a resposta está na conversa, no código ou no histórico: responda e **corrija o artefato** para que a resposta fique escrita (requisito novo, cenário, tarefa, premissa no INTENT.md, `depends_on`...).
   - Se a pergunta revela escopo inflado ou errado: ajuste os artefatos e diga o que mudou.
   - Se só o usuário pode decidir: não invente. Junte essas perguntas e faça-as ao usuário com a ferramenta `question` (ou em lista objetiva), depois aplique as respostas.
   - Se a pergunta não procede: diga por quê em uma frase. Isso também conta como respondida.

7. **Registre em `<changeRoot>/REVIEW.md`** (crie ou acrescente uma rodada nova no fim):

   ```markdown
   ---
   change: <nome>
   ---

   # Revisão elephant-goldfish

   ## Rodada 1 · <AAAA-MM-DD>

   - [x] **[bloqueante]** (design.md) Pergunta do goldfish?
     - Elephant: resposta. Artefato atualizado: `design.md` (seção X).
   - [ ] **[importante]** (tasks.md) Pergunta que ainda depende do usuário?
     - Elephant: o que falta decidir.
   ```

   `- [x]` é respondida, `- [ ]` é aberta. O painel `/ec-spec` conta essas caixas: não use outro formato.

8. **Rodada 2 (só se houve bloqueante).** Solte **um** goldfish novo com a lente "Verificação: as respostas do REVIEW.md resolvem as perguntas e estão refletidas nos artefatos?", passando os arquivos atualizados e o REVIEW.md. Registre como "Rodada 2". Pare aí: no máximo duas rodadas.

9. **Feche** com um resumo curto para o usuário: quantas perguntas, quantas respondidas, quais artefatos mudaram, e o que ainda está aberto. Rode `openspec validate "<nome>"` e informe se passou. Não comece a implementação.
