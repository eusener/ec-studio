// core.ts: o que as áreas do painel compartilham: avisos, trabalho em andamento e atualização.
import type { Ran } from './exec.ts'
import type { Host, Variant } from './host.ts'
import { ICON } from './icons.ts'
import type { Line } from './pane/lines.ts'
import type { Ui } from './pane/ui.ts'
import { firstLine } from './paths.ts'

export type DrawContext = { width: number; wide: boolean }

export type Action = {
  /** Se a tecla faz algo agora, com o cursor onde está. */
  when: () => boolean
  run: () => unknown
  /** O rótulo no rodapé, quando não é o da tabela de teclas. */
  label?: () => string
}

/** Uma aba. Tudo o que o painel sabe dela é isto. */
export type Area = {
  lines: (on: DrawContext) => Line[]
  /** A coluna direita do Workbench. */
  detail?: (on: DrawContext) => Line[]
  /** Um texto para ler: `j` e `k` rolam em vez de mover o cursor. */
  reading?: () => boolean
  actions: Readonly<Record<string, Action>>
  /** O nível de cima; undefined quando já se está nele. */
  back?: () => (() => unknown) | undefined
  /** Por que não se pode sair da aba agora; vazio quando se pode. */
  locked?: () => string
}

export type Core = ReturnType<typeof createCore>

export const createCore = (host: Host, ui: Ui, wide: () => boolean) => {
  const first: (() => Promise<void>)[] = []
  const loaders: (() => Promise<void>)[] = []
  let running: Promise<void> | undefined
  let again = false
  const notify = (message: string, variant: Variant = 'info') => host.toast(message, variant)

  /** Relê tudo. Pedidos durante uma leitura viram uma só leitura depois dela. */
  const refresh = (): Promise<void> => {
    again = running !== undefined
    running ??= (async () => {
      do {
        again = false
        await Promise.all(first.map(load => load()))
        await Promise.all(loaders.map(load => load()))
      } while (again)
    })().finally(() => {
      running = undefined
    })

    return running
  }

  return {
    host,
    ui,
    wide,
    notify,
    refresh,
    /** O que reler. O repositório vem `first`: as outras leituras partem dele. */
    onRefresh: (load: () => Promise<void>, order?: 'first') => void (order === 'first' ? first : loaders).push(load),

    /** Mostra a linha do trabalho, faz, e relê o estado. */
    busy: async (line: string, action: () => Promise<unknown>): Promise<void> => {
      ui.set({ busy: line })
      try {
        await action()
      } catch (error) {
        notify(`${ICON.warn} ${String(error)}`, 'error')
      } finally {
        ui.set({ busy: '' })
        await refresh()
      }
    },

    /** Verdadeiro, com o aviso, quando o comando falhou. */
    fail: (what: string, ran: Ran): boolean => {
      if (ran.exitCode === 0) return false
      notify(`${ICON.warn} ${what}: ${firstLine(ran.stderr || ran.stdout) || `saiu com ${ran.exitCode}`}`, 'error')

      return true
    },
  }
}
