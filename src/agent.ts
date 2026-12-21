// agent.ts: leva pedidos ao agente. Referências e revisões entram no prompt, para a pessoa revisar;
// as ações da change são enviadas direto.
import type { Core } from './core.ts'
import { ICON } from './icons.ts'

/** `@src/git.ts `; uma pasta termina em `/`. */
export const referenceOf = (path: string, isDir: boolean): string => `@${path}${isDir ? '/' : ''} `

export const reviewAsk = (path: string): string => `Revise o diff de @${path} `

export const conflictAsk = (path: string, operation: string): string =>
  `Resolva o conflito de @${path}${operation === '' ? '' : ` no ${operation}`}, sem fazer commit. `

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
