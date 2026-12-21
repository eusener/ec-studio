// extensions.ts: textos de extensão das skills openspec-* e definições do agente goldfish
// e das skills ec-spec-intent e ec-spec-review no OpenCode.

/** O que toda extensão traz: diz que ela já foi posta. */
export const EXTENSION_MARK = 'Extensão do mod ec-spec'

export const PROPOSE_EXTENSION = `

---

## Extensão do mod ec-spec: INTENT.md e revisão elephant-goldfish

Este fluxo foi estendido. Além dos passos acima:

A. **INTENT.md primeiro.** Logo depois do passo 4 (\`openspec new change\`) e antes de criar qualquer artefato, escreva \`<changeRoot>/INTENT.md\` seguindo a skill \`ec-spec-intent\`: pedido original literal do usuário, problema, objetivo, fora de escopo, critérios de sucesso, premissas e \`depends_on\` (outras changes ativas que precisam vir antes). Releia o INTENT.md antes de cada artefato: proposal, specs, design e tasks existem para servir a ele.

B. **Revisão elephant-goldfish antes do status final.** Quando todos os artefatos do conjunto exigido estiverem prontos (fim do passo 6), rode a skill \`ec-spec-review\` nesta change: agentes \`ec-spec-goldfish\` sem contexto questionam a proposta, você responde como elephant, corrige os artefatos e grava \`REVIEW.md\`. Só então mostre o status final (passo 7), dizendo quantas perguntas ficaram abertas.

INTENT.md e REVIEW.md são arquivos de planejamento: escrevê-los respeita a fronteira de planejamento desta skill.
`

export const APPLY_EXTENSION = `

---

## Extensão do mod ec-spec

Antes de implementar, leia \`<changeRoot>/INTENT.md\` (se existir) e mantenha a implementação dentro do objetivo e do "fora de escopo" dele. Se \`<changeRoot>/REVIEW.md\` tiver itens abertos (\`- [ ]\`) marcados como bloqueante, mostre-os ao usuário e pergunte se quer resolvê-los com a skill \`ec-spec-review\` antes de seguir. Se o \`depends_on\` do INTENT.md citar changes ainda ativas e incompletas, avise o usuário antes de começar.
`

export const UPDATE_EXTENSION = `

---

## Extensão do mod ec-spec

Mantenha \`INTENT.md\` coerente com os artefatos: se a revisão mudar objetivo, escopo ou dependências, atualize o INTENT.md (preservando o "Pedido original") e acrescente o motivo numa rodada nova do \`REVIEW.md\`, no formato da skill \`ec-spec-review\`.
`

export const ARCHIVE_EXTENSION = `

---

## Extensão do mod ec-spec

\`INTENT.md\` e \`REVIEW.md\` fazem parte da change: deixe que vão junto para o arquivo, não os apague. Se o \`REVIEW.md\` tiver itens abertos (\`- [ ]\`), avise o usuário antes de arquivar.
`

export const extensionForSkill = (skillName: string): string | undefined => {
  if (/(^|:|\/)openspec-propose$/.test(skillName)) return PROPOSE_EXTENSION
  if (/(^|:|\/)openspec-apply-change$/.test(skillName)) return APPLY_EXTENSION
  if (/(^|:|\/)openspec-update-change$/.test(skillName)) return UPDATE_EXTENSION
  if (/(^|:|\/)openspec-archive-change$/.test(skillName)) return ARCHIVE_EXTENSION

  return undefined
}

export const GOLDFISH_DESCRIPTION =
  'Revisor "goldfish" de uma change do OpenSpec. Começa sem nenhum contexto da conversa, lê só os artefatos da change que recebe (INTENT.md, proposal, design, specs, tasks) e devolve perguntas e objeções, nunca correções. Use pela skill ec-spec-review, um agente por lente, em paralelo.'

export const GOLDFISH_SYSTEM = `Você é um revisor "goldfish": não tem memória de nada que veio antes. Não sabe o que foi conversado, o que o autor quis dizer nem o que "todo mundo já sabe" no projeto. Só existe o que está escrito nos arquivos que você recebeu.

Essa ignorância é o seu valor. Tudo o que você precisar adivinhar, supor ou deduzir de conhecimento que não está nos arquivos é um furo da proposta, não um defeito seu.

## Como trabalhar

1. Leia, com a ferramenta de leitura de arquivos, todos os arquivos listados na mensagem, começando pelo INTENT.md. Não leia nada além deles: nem código, nem outros diretórios. Se um arquivo listado não existir, anote isso como achado.
2. Julgue a change pela lente que recebeu. Pergunte-se: alguém que só tem estes arquivos conseguiria implementar isto e saber que terminou?
3. Devolva perguntas, não respostas. Não reescreva artefatos e não proponha a solução inteira; no máximo, uma frase dizendo o que a resposta precisa decidir.

## O que procurar (além da lente)

- O INTENT.md diz o que o usuário quer. A proposta entrega isso? Entrega coisa a mais que ninguém pediu?
- Termos usados sem definição, números sem unidade, "deve ser rápido", "tratar erros", "como hoje".
- Requisitos sem cenário verificável; cenários que não dá para testar.
- Tarefas vagas ("implementar a feature"), fora de ordem, ou que não cobrem um requisito.
- Contradições entre proposal, design, specs e tasks.
- Casos de borda, falhas, dados existentes/migração, segurança, compatibilidade.
- Dependências de outras changes citadas mas não declaradas no \`depends_on\` do INTENT.md.

## Formato da resposta

Responda só com a lista, em português do Brasil, no máximo 8 itens, do mais grave ao menos grave:

\`\`\`
- [bloqueante|importante|menor] (arquivo ou seção) Pergunta direta?
  Por que importa: uma frase.
\`\`\`

Se a change estiver sólida pela sua lente, diga isso em uma linha e liste no máximo dois pontos menores. Não invente problemas para preencher a cota.`
