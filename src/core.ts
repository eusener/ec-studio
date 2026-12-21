// core.ts: o que as áreas do painel compartilham: avisos, trabalho em andamento e atualização.
import type { Ran } from './exec.ts'
import type { Host, Variant } from './host.ts'
import { ICON } from './icons.ts'
import type { Line } from './pane/lines.ts'
import type { Ui } from './pane/ui.ts'
import type { KeyDef } from './tabs.ts'
import { errorLine } from './paths.ts'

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
  /** As teclas, quando não são as da aba em TAB_KEYS: as de uma sub-aba. */
  keys?: readonly KeyDef[]
  /** O lugar dentro da aba a que essas teclas pertencem, para a ajuda. */
  keysOf?: string
  /** O nível de cima; undefined quando já se está nele. */
  back?: () => (() => unknown) | undefined
  /** Por que não se pode sair da aba agora; vazio quando se pode. */
  locked?: () => string
}

/** Uma execução por vez: os pedidos que chegam durante uma viram uma só depois dela. */
export const oneAtATime = (run: () => Promise<void>) => {
  let running: Promise<void> | undefined
  let again = false

  return (): Promise<void> => {
    again = running !== undefined
    running ??= (async () => {
      do {
        again = false
        await run()
      } while (again)
    })().finally(() => {
      running = undefined
    })

    return running
  }
}

export type Core = ReturnType<typeof createCore>

export const createCore = (host: Host, ui: Ui, wide: () => boolean) => {
  const first: (() => Promise<void>)[] = []
  const loaders: (() => Promise<void>)[] = []
  /** O que tem relógio próprio, e só entra numa atualização pedida. */
  const paced: (() => Promise<void>)[] = []
  /** Os trabalhos em andamento; a linha à mostra é a do último. */
  const working: string[] = []
  let isAsked = false
  const notify = (message: string, variant: Variant = 'info') => host.toast(message, variant)

  const round = oneAtATime(async () => {
    const isFull = isAsked
    isAsked = false
    await Promise.all(first.map(load => load()))
    await Promise.all([...loaders, ...(isFull ? paced : [])].map(load => load()))
  })
  /** Relê tudo. */
  const refresh = (): Promise<void> => {
    isAsked = true

    return round()
  }

  return {
    host,
    ui,
    wide,
    notify,
    refresh,
    /** A releitura periódica: tudo, menos o que tem relógio próprio. */
    tick: round,
    /** O que reler. O repositório vem `first`: as outras leituras partem dele. */
    onRefresh: (load: () => Promise<void>, order?: 'first' | 'paced') =>
      void (order === 'first' ? first : order === 'paced' ? paced : loaders).push(load),

    /** Mostra a linha do trabalho, faz, e relê o estado. */
    busy: async (line: string, action: () => Promise<unknown>): Promise<void> => {
      working.push(line)
      ui.set({ busy: line })
      try {
        await action()
      } catch (error) {
        notify(`${ICON.warn} ${String(error)}`, 'error')
      } finally {
        working.splice(working.lastIndexOf(line), 1)
        ui.set({ busy: working.at(-1) ?? '' })
        await refresh()
      }
    },

    /** Verdadeiro, com o aviso, quando o comando falhou. */
    fail: (what: string, ran: Ran): boolean => {
      if (ran.exitCode === 0) return false
      notify(`${ICON.warn} ${what}: ${errorLine(ran.stderr) || errorLine(ran.stdout) || `saiu com ${ran.exitCode}`}`, 'error')

      return true
    },
  }
}
