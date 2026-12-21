// pane/lines.ts: a linguagem em que as abas descrevem o que mostram. Uma aba devolve linhas; delas
// saem o desenho, o cursor, o clique, o rodapé e a ajuda, e por isso clique e teclado são iguais.
import { ICON } from '../icons.ts'
import { plain, textWidth, truncate, truncatePath, wrapText } from '../ui-kit.ts'
import type { ToneName } from '../ui-kit.ts'

export type Seg = {
  text: string
  tone?: ToneName
  bg?: ToneName
  bold?: boolean
  /** Cor própria, fora dos papéis: a de uma linguagem de programação. */
  color?: string
}

/** Um pedaço da linha. Com `press`, é acionável: o cursor para nele, e o clique vale o mesmo. */
export type Cell = {
  segs: readonly Seg[]
  key?: string
  press?: () => unknown
  /** Encolhe quando a linha não cabe: `path` corta no começo, `end` no fim. */
  flex?: 'end' | 'path'
}

export type Line = {
  cells: readonly Cell[]
  /** Preso à borda direita. */
  right?: readonly Cell[]
  /** O lugar do campo de texto aberto; a linha não tem mais nada. */
  field?: { rows: number }
}

export const seg = (text: string, tone: ToneName = 'fg', more: Omit<Seg, 'text' | 'tone'> = {}): Seg => ({
  text: plain(text), tone, ...more,
})
export const bold = (text: string, tone: ToneName = 'fg'): Seg => seg(text, tone, { bold: true })

export const cell = (...segs: Seg[]): Cell => ({ segs })
export const BLANK: Line = { cells: [] }

/** Uma linha de texto que não se aciona. */
export const textLine = (text: string, tone: ToneName = 'fg', more: Omit<Seg, 'text' | 'tone'> = {}): Line => ({
  cells: [{ segs: [seg(text, tone, more)], flex: 'end' }],
})

/** Um texto longo, inteiro, em quantas linhas precisar. */
export const paragraph = (text: string, width: number, tone: ToneName = 'fg', indent = ''): Line[] =>
  wrapText(plain(text), Math.max(8, width - textWidth(indent))).map(line => textLine(`${indent}${line}`, tone))

/** O título de uma seção, com a contagem à direita. */
export const title = (icon: string, name: string, tone: ToneName, count?: string, countTone: ToneName = 'dim'): Line => ({
  cells: [{ segs: [bold(`${icon} ${name}`, tone)], flex: 'end' }],
  ...(count === undefined ? {} : { right: [cell(seg(count, countTone))] }),
})

export const button = (key: string, label: string, tone: ToneName, press: () => unknown): Cell => ({
  key, press, segs: [seg(label, tone)],
})

/** Botões lado a lado, em quantas linhas a largura pedir. */
export const buttonRows = (cells: readonly Cell[], width: number): Line[] => {
  const rows: Cell[][] = [[]]
  let used = 0

  for (const one of cells) {
    const size = cellWidth(one) + 1

    if (used > 0 && used + size > width) {
      rows.push([])
      used = 0
    }
    rows.at(-1)?.push({ ...one, segs: [...one.segs, seg(' ')] })
    used += size
  }

  return rows.map(row => ({ cells: row }))
}

/** O filtro em uso, com o × que o limpa. */
export const filterLine = (filter: string, clear: () => unknown): Line[] =>
  filter === ''
    ? []
    : [{ cells: [{ segs: [seg('  filtro: ', 'dim'), seg(filter, 'brand')], flex: 'end' }, { press: clear, segs: [seg(' ×', 'dim')] }] }]

export const warning = (what: string, cause: string, next: string, width: number): Line[] => [
  ...paragraph(`${ICON.warn} ${what}`, width, 'bad'),
  ...(cause === '' ? [] : paragraph(cause, width, 'dim')),
  ...(next === '' ? [] : paragraph(next, width, 'fg')),
]

// ── Cursor ──────────────────────────────────────────────────────────────────

export type Stop = { key: string; press: () => unknown; line: number }

export const stopsOf = (lines: readonly Line[]): Stop[] =>
  lines.flatMap((line, at) =>
    [...line.cells, ...(line.right ?? [])].flatMap(one =>
      one.key === undefined || one.press === undefined ? [] : [{ key: one.key, press: one.press, line: at }],
    ),
  )

/** O cursor; o de uma linha que sumiu cai na primeira. */
export const cursorOf = (stops: readonly Stop[], cursor: string): string =>
  stops.some(stop => stop.key === cursor) ? cursor : (stops[0]?.key ?? '')

/** Uma linha abaixo ou acima, dando a volta nas pontas. */
export const step = (stops: readonly Stop[], cursor: string, by: 1 | -1): string => {
  if (stops.length === 0) return ''
  const at = stops.findIndex(stop => stop.key === cursorOf(stops, cursor))

  return stops[(at + by + stops.length) % stops.length]?.key ?? ''
}

/** A primeira; estando nela, a última. */
export const ends = (stops: readonly Stop[], cursor: string): string => {
  const first = stops[0]?.key ?? ''

  return cursorOf(stops, cursor) === first ? (stops.at(-1)?.key ?? '') : first
}

// ── Medidas ─────────────────────────────────────────────────────────────────

export const rowsOf = (line: Line): number => line.field?.rows ?? 1

/** Toda célula acionável reserva duas colunas para o cursor. */
const cursorWidth = (one: Cell): number => (one.key === undefined ? 0 : 2)
export const cellWidth = (one: Cell): number => cursorWidth(one) + one.segs.reduce((sum, part) => sum + textWidth(part.text), 0)
const widthOf = (cells: readonly Cell[]): number => cells.reduce((sum, one) => sum + cellWidth(one), 0)

/** Corta uma célula para `max` colunas, tirando do último pedaço que tem texto a perder. */
const shrink = (one: Cell, max: number): Cell => {
  let room = Math.max(0, max - cursorWidth(one))
  const last = one.segs.length - 1

  if (one.flex === 'path') {
    const head = one.segs.slice(0, last).reduce((sum, part) => sum + textWidth(part.text), 0)
    const path = one.segs[last]

    if (path !== undefined && room > head) {
      return { ...one, segs: [...one.segs.slice(0, last), { ...path, text: truncatePath(path.text, room - head) }] }
    }
  }
  const segs: Seg[] = []

  for (const part of one.segs) {
    if (room <= 0) break
    const text = truncate(part.text, room)
    segs.push({ ...part, text })
    if (text !== part.text) break
    room -= textWidth(text)
  }

  return { ...one, segs }
}

/** A linha na largura dada: nada quebra, e o que não cabe termina em `…`. */
export const fit = (line: Line, width: number): { cells: Cell[]; right: Cell[]; gap: number } => {
  const right = [...(line.right ?? [])]
  const room = Math.max(0, width - widthOf(right) - (right.length === 0 ? 0 : 1))
  let over = widthOf(line.cells) - room
  const cells = line.cells.map(one => {
    if (over <= 0 || one.flex === undefined) return one
    const size = cellWidth(one)
    const small = shrink(one, Math.max(cursorWidth(one) + 1, size - over))
    over -= size - cellWidth(small)

    return small
  })

  if (over > 0) {
    let left = room

    for (const [index, one] of cells.entries()) {
      cells[index] = cellWidth(one) > left ? shrink({ ...one, flex: 'end' }, left) : one
      left = Math.max(0, left - cellWidth(one))
    }
  }

  return { cells, right, gap: Math.max(0, width - widthOf(cells) - widthOf(right)) }
}

/** O começo da janela que mostra as linhas `from` a `to` (contadas em linhas do terminal). */
export const follow = (top: number, from: number, to: number, height: number, total: number): number => {
  const last = Math.max(0, total - height)
  let next = top

  if (to >= next + height) next = to - height + 1
  if (from < next) next = from

  return Math.min(last, Math.max(0, next))
}
