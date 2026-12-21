// agent.ts: leva pedidos ao agente. Referências e revisões entram no prompt, para a pessoa revisar;
// as ações da change são enviadas direto.
import type { Core } from './core.ts'
import type { Sides } from './git/commands.ts'
import { ICON } from './icons.ts'

/** `@src/git.ts `; uma pasta termina em `/`. */
export const referenceOf = (path: string, isDir: boolean): string => `@${path}${isDir ? '/' : ''} `

export const reviewAsk = (path: string): string => `Revise o diff de @${path} `

/**
 * O pedido de resolver um arquivo. No rebase o git troca os lados: "nosso" é o branch de destino, e
 * "deles" é o commit que está sendo reaplicado.
 */
export const conflictAsk = (path: string, operation: string): string => {
  const file = `@${path}`
  const what = operation === '' ? 'deixado por um stash ou apply' : `deixado pelo ${operation}`
  const sides =
    operation === 'rebase'
      ? 'o lado de cima (HEAD, "nosso") é o branch sobre o qual o rebase reaplica, e o de baixo ("deles") é o commit sendo reaplicado'
      : 'o lado de cima (HEAD, "nosso") é o branch atual, e o de baixo ("deles") é o que está entrando'

  return `Resolva o conflito de ${file} ${what}. Os dois lados estão entre <<<<<<< e >>>>>>>: ${sides}. Junte o que cada lado tem de certo, tire os marcadores e não faça commit nem continue o ${operation === '' ? 'trabalho' : operation}. `
}

const filesOf = (paths: readonly string[]): string => paths.map(path => `@${path}`).join(' ')
const listed = (commits: readonly string[]): string => (commits.length === 0 ? 'nenhum' : commits.join('; '))

/** O pedido de resolver todos os arquivos em conflito, com os lados que `readSides` leu. */
export const resolveAllAsk = (sides: Sides, files: readonly string[]): string => {
  const how = 'Junte o que cada lado tem de certo e tire os marcadores'

  if (sides.op === 'merge') {
    return `Resolva todos os conflitos do merge de ${sides.theirs} em ${sides.ours}: ${filesOf(files)}. O lado de cima (HEAD, "nosso") é ${sides.ours}, e o de baixo ("deles") é ${sides.theirs}. Commits de ${sides.ours} desde a base comum: ${listed(sides.oursCommits)}. Commits de ${sides.theirs} desde a base comum: ${listed(sides.theirsCommits)}. ${how}; não faça commit nem continue o merge. `
  }
  if (sides.op === 'rebase') {
    return `Resolva todos os conflitos do rebase de ${sides.branch} sobre ${sides.onto}, no commit ${sides.commit || '?'}: ${filesOf(files)}. No rebase os lados se invertem: o de cima (HEAD, "nosso") é ${sides.onto} com o que já foi reaplicado, e o de baixo ("deles") é o commit da vez de ${sides.branch}. ${how}; não faça commit nem continue o rebase. `
  }

  return `Resolva todos os conflitos do ${sides.op} de ${sides.commit || '?'} em ${sides.branch}: ${filesOf(files)}. O lado de cima (HEAD, "nosso") é ${sides.branch}, e o de baixo ("deles") é o que o ${sides.op} ${sides.op === 'revert' ? 'desfaz' : 'aplica'}. ${how}; não faça commit nem continue o ${sides.op}. `
}

/** A revisão de um merge à espera, já sem conflitos: o agente lê os dois diffs. */
export const mergeReviewAsk = (ours: string, theirs: string): string =>
  `Revise o merge de ${theirs} em ${ours}, que espera continuar. Rode \`git diff HEAD\` (o resultado contra ${ours}, o nosso) e \`git diff MERGE_HEAD\` (contra ${theirs}, o deles) e aponte o que se perdeu ou ficou incoerente de cada lado. Não faça commit nem continue o merge. `

export type Agent = ReturnType<typeof createAgent>

/** `toPrompt` devolve o teclado ao prompt, saindo do Workbench quando é ele que está à mostra. */
export const createAgent = (core: Core, toPrompt: () => Promise<void>) => {
  const { host, ui, notify } = core

  const put = async (text: string, mode: 'insert' | 'replace'): Promise<void> => {
    await toPrompt()
    if (!host.prompt.fill(text, mode)) await host.copy('ec-studio · não foi enviado: copie para o prompt', text)
  }

  return {
    /** Um pedido curto, na posição do cursor do prompt; o que já estava lá fica. */
    ask: (text: string): Promise<void> => put(text, 'insert'),

    /** Troca o prompt sem perguntar: quem chama já perguntou. */
    replace: (text: string): Promise<void> => put(text, 'replace'),

    /** Um pedido com texto de terceiros substitui o prompt; com algo lá, só no segundo toque. */
    block: async (key: string, text: string): Promise<void> => {
      if (host.prompt.read()?.trim() !== '' && !ui.confirmed(key)) {
        notify(`${ICON.warn} ${ui.ask(key, '', 'substituir rascunho')}`, 'warning')

        return
      }
      await put(text, 'replace')
    },

    /** Um pedido da pessoa, enviado à sessão atual ou a uma nova. */
    send: async (text: string, told: string): Promise<void> => {
      await toPrompt()
      try {
        await host.prompt.submit(text)
        notify(`${ICON.agent} ${told}`, 'success')
      } catch (error) {
        notify(`${ICON.warn} ${String(error)}`, 'error')
      }
    },
  }
}
