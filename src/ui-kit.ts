// ui-kit.ts: cores, glifos e pedaços de desenho comuns aos plugins OpenCode
// ec-ide e ec-spec.
// Origem: opencode/ec-ide/src/ui-kit.ts. A cópia em opencode/ec-spec/src/ui-kit.ts
// é mantida idêntica byte a byte.
import type { TuiTheme } from '@opencode/plugin/tui'

/** Papéis de cor resolvidos contra o tema ativo do OpenCode + os 3 acentos comuns. */
export type ToneMap = {
  /** Identidade, cursor, aba ativa. */
  brand: string
  /** Réguas, metadados, texto secundário. */
  dim: string
  /** Texto comum. */
  fg: string
  /** Texto sobre um fundo `brand` ou `ok`. */
  onBrand: string
  /** Pronto, limpo, sucesso. */
  ok: string
  /** Pendente, modificado, atenção. */
  warn: string
  /** Falha, conflito, bloqueado. */
  bad: string
  /** Git e branch. */
  git: string
  /** Commits, links, dependências. */
  link: string
  /** Stack, revisão, avisos neutros. */
  note: string
  /** Fundo elevado sutil para chips e cartões. */
  surface: string
  /** Linha divisória sutil. */
  border: string
}

export type ToneName = keyof ToneMap

/** Fallback de paleta caso algum token semântico não exista no tema ativo. */
export const DEFAULT_TONE: ToneMap = {
  brand: '#38bdf8',
  dim: '#71717a',
  fg: '#e4e4e7',
  onBrand: '#09090b',
  ok: '#4ade80',
  warn: '#facc15',
  bad: '#f87171',
  git: '#c084fc',
  link: '#60a5fa',
  note: '#f59e0b',
  surface: '#2a273f',
  border: '#3f3d56',
}

const pick = (...candidates: Array<unknown>): string => {
  for (const one of candidates) {
    if (typeof one === 'string' && one.trim() !== '') {
      return one
    }
  }

  return ''
}

/** Resolve os papéis de cor a partir de `context.theme` do OpenCode. */
export const resolveTone = (theme?: TuiTheme): ToneMap => {
  const t = theme ?? {}
  const text = t.text ?? {}
  const bg = t.background ?? {}
  const fb = t.feedback ?? {}
  const bd = t.border ?? {}
  const cur = t.current ?? {}

  return {
    brand: pick(text.accent, bg.accent, cur.primary, cur.accent, DEFAULT_TONE.brand),
    dim: pick(text.muted, text.faint, cur.textMuted, DEFAULT_TONE.dim),
    fg: pick(text.base, cur.text, DEFAULT_TONE.fg),
    onBrand: pick(text.inverse, bg.base, cur.background, DEFAULT_TONE.onBrand),
    ok: pick(fb.success, text.success, cur.success, DEFAULT_TONE.ok),
    warn: pick(fb.warning, text.warning, cur.warning, DEFAULT_TONE.warn),
    bad: pick(fb.danger, fb.error, text.danger, text.error, cur.error, DEFAULT_TONE.bad),
    git: DEFAULT_TONE.git,
    link: DEFAULT_TONE.link,
    note: DEFAULT_TONE.note,
    surface: pick(bg.raised, bg.selection, cur.backgroundElement, cur.backgroundPanel, DEFAULT_TONE.surface),
    border: pick(bd.subtle, bd.base, cur.borderSubtle, cur.border, DEFAULT_TONE.border),
  }
}

/** Glifos usados por mais de um plugin. Os Nerd Font vão como escapes. */
export const ICON = {
  refresh: '\u{f021}',
  check: '\u{f00c}',
  dot: '\u{f111}',
  warn: '\u{f071}',
  spin: '\u{f110}',
  folder: '\u{f07b}',
  file: '\u{f15b}',
  git: '\u{e725}',
  plus: '\u{f067}',
  back: '\u{f060}',
  edit: '\u{f044}',
  cross: '\u{f00d}',
  lock: '\u{f023}',
  link: '\u{f0c1}',
  identity: '◆',
  branch: '±',
  stack: '◈',
  commit: '◔',
  remote: '⌂',
} as const

/** Um pedaço de texto com o seu estilo. */
export type Seg = {
  text: string
  tone?: ToneName
  bgTone?: ToneName
  bold?: boolean
}

/**
 * A régua de título: `── nome v1.2.3 ─────`, até `width` colunas. `reserve`
 * deixa colunas livres no fim para o que vai à direita (chip, botões).
 */
export const rule = (label: string, version: string, width: number, reserve = 0): Seg[] => {
  const head: Seg[] = [
    { text: '──', tone: 'dim' },
    { text: ` ${label} `, tone: 'brand' },
    ...(version === '' ? [] : [{ text: `v${version} `, tone: 'dim' as const }]),
  ]
  const used = head.reduce((sum, seg) => sum + seg.text.length, 0)

  return [...head, { text: '─'.repeat(Math.max(0, width - reserve - used)), tone: 'dim' }]
}

/** Uma etiqueta em destaque: `CODE · ec-spec`. */
export const chip = (text: string): Seg => ({
  text: ` ${text} `,
  tone: 'onBrand',
  bgTone: 'brand',
  bold: true,
})

/** O rótulo de uma aba: o número da posição e o nome; a ativa em destaque. */
export const tabLabel = (position: number, label: string, isActive: boolean): Seg =>
  isActive
    ? { text: ` ${position} ${label} `, tone: 'onBrand', bgTone: 'brand', bold: true }
    : { text: `${position} ${label}`, tone: 'dim' }

/** As colunas que os pedaços ocupam. */
export const segWidth = (segs: readonly Seg[]): number =>
  segs.reduce((sum, seg) => sum + seg.text.length, 0)

export type ModeName = 'normal' | 'code' | 'insert'

/** O texto do chip e da linha de status: `CODE · ec-ide`. */
export const modeLabel = (mod: string, mode: Exclude<ModeName, 'normal'>): string =>
  `${mode.toUpperCase()} · ${mod}`

/** Corta um texto longo ao final com reticências para caber na largura disponível. */
export const truncate = (text: string, max: number): string => {
  if (max <= 1) return text.slice(0, Math.max(0, max))

  return text.length <= max ? text : `${text.slice(0, max - 1)}…`
}

/** Encurta caminhos preservando o nome final (arquivo/pasta) quando exceder `max`. */
export const truncatePath = (path: string, max: number): string => {
  if (path.length <= max || max <= 3) return truncate(path, max)
  const parts = path.split('/').filter(Boolean)

  if (parts.length <= 1) return truncate(path, max)
  const tail = parts[parts.length - 1]!

  if (tail.length + 2 >= max) return `…/${truncate(tail, max - 2)}`
  let acc = tail

  for (let i = parts.length - 2; i >= 0; i--) {
    const candidate = `${parts[i]}/${acc}`

    if (candidate.length + 2 > max) break
    acc = candidate
  }

  return `…/${acc}`
}

/** Troca o prefixo do diretório HOME por `~` e encorta se necessário. */
export const compactHomePath = (fullPath: string, max: number, home = process.env.HOME ?? ''): string => {
  const short = home !== '' && fullPath.startsWith(home) ? `~${fullPath.slice(home.length)}` : fullPath

  return truncatePath(short, max)
}
