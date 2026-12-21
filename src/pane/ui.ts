// pane/ui.ts: o estado de tela do painel: aba, cursor, confirmação de dois toques, campo e menu
// abertos. O modo não está aqui: ele é o foco do painel (window.ts).
import { createSignal } from 'solid-js'
import { createStore } from 'solid-js/store'

import type { Host, Timer } from '../host.ts'
import type { SpecSubTab, Tab } from '../types.ts'
import { wrapText } from '../ui-kit.ts'
import type { ToneName } from '../ui-kit.ts'
import { BLANK, seg } from './lines.ts'
import type { Cell, Line, Seg } from './lines.ts'

/** Quanto uma ação armada espera o segundo toque. */
export const CONFIRM_MS = 5000

export type Field = {
  id: string
  /** A linha embaixo da qual o campo abre. */
  at: string
  label: string
  placeholder: string
  /** Altura; mais de uma linha aceita quebras com Alt+Enter ou Ctrl+J. */
  rows?: number
  /** `false`, na hora ou depois, é uma recusa: o campo reabre com o texto. */
  submit: (text: string) => unknown
  /** O que fazer quando a pessoa desiste do campo. */
  cancel?: () => unknown
}

export type MenuItem = {
  key: string
  label: string
  hint?: string
  tone?: ToneName
  /** O nome da ação, quando ela pede dois toques. */
  confirm?: string | (() => string)
  /** Conferido antes de armar; `false` recusa, com o aviso já dado. */
  guard?: () => Promise<boolean>
  run: () => unknown
}
export type Menu = {
  at: string
  title: string
  items: readonly MenuItem[]
  /** O que o menu diz antes das escolhas. */
  note?: () => readonly Seg[]
}

export type Ui = ReturnType<typeof createUi>

export const createUi = (host: Host, start: { tab: Tab }) => {
  const [state, set] = createStore({
    tab: start.tab,
    specSub: 'changes' as SpecSubTab,
    cursor: '',
    filter: '',
    help: false,
    busy: '',
    armed: '',
    /** A tecla que armou, como os textos a mostram. */
    armedBy: '',
    /** Se o teclado está no campo aberto. */
    editing: false,
  })
  const [field, setField] = createSignal<Field | undefined>()
  const [menu, setMenu] = createSignal<Menu | undefined>()
  /** A primeira linha à mostra, da lista e do detalhe. */
  const [top, setTop] = createSignal(0)
  const [detailTop, setDetailTop] = createSignal(0)
  const drafts = new Map<string, string>()
  let pressing = 'clique'
  let expiry: Timer | undefined
  let readCursor = (): string => state.cursor
  let hasFocus = (): boolean => true

  const disarm = () => {
    expiry?.cancel()
    set({ armed: '', armedBy: '' })
  }

  const ui = {
    state,
    set,
    field,
    menu,
    top,
    setTop,
    detailTop,
    setDetailTop,
    drafts,
    disarm,

    /** A linha do cursor de fato: a guardada, ou a primeira quando ela sumiu. */
    cursor: (): string => readCursor(),
    bindCursor: (read: () => string) => {
      readCursor = read
    },

    bindFocus: (read: () => boolean) => {
      hasFocus = read
    },

    moveTo: (cursor: string) => {
      set({ cursor })
      setDetailTop(0)
    },

    /**
     * Roda uma tecla ou um clique. Outra tecla que não a que armou cancela antes; e uma ação que
     * não era a armada cancela depois.
     */
    press: (by: string, run: () => unknown): unknown => {
      if (state.armed !== '' && by !== state.armedBy) disarm()
      pressing = by
      const was = state.armed
      const told = run()
      if (was !== '' && state.armed === was) disarm()

      return told
    },

    /** Verdadeiro no segundo toque; no primeiro, arma e espera. */
    confirmed: (key: string): boolean => {
      if (state.armed === key) {
        disarm()

        return true
      }
      expiry?.cancel()
      set({ armed: key, armedBy: pressing })
      expiry = host.clock.after(CONFIRM_MS, disarm)

      return false
    },

    /** Arma sem um toque antes: o próximo `by` confirma. É o fim de um campo que o Enter só guarda. */
    arm: (key: string, by: string) => {
      expiry?.cancel()
      set({ armed: key, armedBy: by })
      expiry = host.clock.after(CONFIRM_MS, disarm)
    },

    /** O rótulo da ação, ou a pergunta enquanto ela está armada. */
    ask: (key: string, label: string, action = label): string =>
      state.armed === key ? `${action}? ${state.armedBy} de novo` : label,

    /** Abre o campo; com `isPaused`, com o texto à vista e o teclado fora dele. */
    openField: (one: Field, text?: string, isPaused = false) => {
      setMenu(undefined)
      if (text !== undefined) drafts.set(one.id, text)
      setField(one)
      set({ editing: !isPaused })
    },
    /** Volta a digitar no campo que ficou aberto. */
    resume: () => set({ editing: true }),
    /** O teclado sai do campo; ele continua aberto, com o texto. */
    pause: () => set({ editing: false }),
    closeField: () => {
      const one = field()

      if (one === undefined) return
      drafts.delete(one.id)
      setField(undefined)
      set({ editing: false })
    },
    submitField: async (text: string) => {
      const one = field()

      if (one === undefined) return
      setField(undefined)
      drafts.delete(one.id)
      set({ editing: false })
      const { tab } = state
      const at = readCursor()
      if ((await one.submit(text)) !== false || state.tab !== tab || field() !== undefined || menu() !== undefined) return
      // Quem já foi fazer outra coisa encontra o texto, mas não perde o teclado para o campo.
      ui.openField(one, text, !hasFocus() || readCursor() !== at)
    },

    openMenu: (one: Menu) => {
      setMenu(one)
      set({ cursor: one.items[0]?.key ?? '' })
    },
    /** Fecha o menu e devolve o cursor à linha de onde ele saiu. */
    closeMenu: () => {
      const one = menu()

      if (one === undefined) return
      setMenu(undefined)
      set({ cursor: one.at })
    },

    /** Limpa a tela e vai a outro lugar de uma vez: ninguém vê o cursor vazio no lugar antigo. */
    reset: (to: { tab?: Tab; specSub?: SpecSubTab; cursor?: string } = {}) => {
      disarm()
      setMenu(undefined)
      setField(undefined)
      setTop(0)
      setDetailTop(0)
      set({ cursor: '', filter: '', help: false, editing: false, ...to })
    },
  }

  return ui
}

/** A pergunta do segundo toque da escolha armada. */
const questionOf = (ui: Ui, item: MenuItem): string => ui.ask(item.key, item.label, typeof item.confirm === 'function' ? item.confirm() : item.confirm)

const itemCell = (ui: Ui, item: MenuItem, words: string): Cell => ({
  key: item.key,
  press: async () => {
    if (item.confirm !== undefined) {
      if (item.guard !== undefined && ui.state.armed !== item.key) {
        const one = ui.menu()
        if (!(await item.guard()) || ui.menu() !== one || ui.state.armed === item.key) return
      }
      if (!ui.confirmed(item.key)) return
    }
    ui.closeMenu()
    await item.run()
  },
  segs: [seg(words, ui.state.armed === item.key ? 'warn' : (item.tone ?? 'fg'))],
  flex: 'end',
})

const menuLines = (ui: Ui, one: Menu, width: number): Line[] => [
  { cells: [{ segs: [seg(`  ╭ ${one.title}`, 'dim')], flex: 'end' }] },
  ...(one.note?.() ?? []).map((part): Line => ({ cells: [{ segs: [seg('  │ ', 'dim'), part], flex: 'end' }] })),
  ...one.items.flatMap((item): Line[] => {
    const isArmed = ui.state.armed === item.key
    const words = questionOf(ui, item)
    // Numa coluna estreita a pergunta desce, inteira, para as linhas de baixo.
    const isLong = isArmed && words.length + 6 > width

    return [
      {
        cells: [
          { segs: [seg('  │ ', 'dim')] },
          itemCell(ui, item, isLong ? item.label : words),
          ...(item.hint === undefined || isArmed ? [] : [{ segs: [seg(`  ${item.hint}`, 'dim')], flex: 'end' as const }]),
        ],
      },
      ...(isLong ? wrapText(words, Math.max(12, width - 8)).map((part): Line => ({ cells: [{ segs: [seg('  │     ', 'dim'), seg(part, 'warn')] }] })) : []),
    ]
  }),
  { cells: [{ segs: [seg('  ╰ h fecha', 'dim')] }] },
]

/** O campo aberto: o lugar dele enquanto se digita, ou o texto guardado, que `l` retoma. */
export const fieldLines = (ui: Ui, one: Field): Line[] => {
  const draft = ui.drafts.get(one.id) ?? ''
  const rows = one.rows ?? 1
  const [head = '', ...rest] = draft.split('\n').slice(0, rows)

  return [
    { cells: [{ segs: [seg(`  ${one.label}`, 'brand')], flex: 'end' }] },
    ui.state.editing
      ? { cells: [], field: { rows } }
      : {
          cells: [{ key: `field:${one.id}`, press: ui.resume, segs: [seg(draft === '' ? one.placeholder : head, draft === '' ? 'dim' : 'fg')], flex: 'end' }],
        },
    ...(ui.state.editing ? [] : rest.map((text): Line => ({ cells: [{ segs: [seg(`  ${text}`)], flex: 'end' }] }))),
    {
      cells: [
        {
          segs: [seg(ui.state.editing ? `  Enter confirma${rows > 1 ? ' · Alt+Enter quebra a linha' : ''} · esc prompt` : '  l edita · h cancela', 'dim')],
          flex: 'end',
        },
      ],
    },
  ]
}

/** As linhas da aba com o menu ou o campo aberto embaixo da linha dele. */
export const withOpen = (ui: Ui, lines: readonly Line[], width: number): Line[] => {
  const menu = ui.menu()
  const field = ui.field()
  const at = menu?.at ?? field?.at

  // Uma tela que já traz o campo, aberto ou pausado, não o recebe de novo.
  const hasField = lines.some(line => line.field !== undefined || line.cells.some(one => one.key === `field:${field?.id}`))
  if (at === undefined || hasField) return [...lines]
  const extra = menu !== undefined ? menuLines(ui, menu, width) : field !== undefined ? fieldLines(ui, field) : []
  const owner = lines.findIndex(line => [...line.cells, ...(line.right ?? [])].some(one => one.key === at))

  return owner === -1 ? [...extra, BLANK, ...lines] : [...lines.slice(0, owner + 1), ...extra, ...lines.slice(owner + 1)]
}
