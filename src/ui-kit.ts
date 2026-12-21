// ui-kit.ts: os papéis de cor, os glifos e as contas de texto do painel.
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
  /** Links, issues, dependências. */
  link: string
  /** Revisão e avisos neutros. */
  note: string
}

export type ToneName = keyof ToneMap

/** O fundo escuro e o claro de quando o tema não diz o seu. */
const GROUND = { dark: '#0b0b10', light: '#ffffff' } as const

/** Um papel que falte no tema cai aqui, antes da correção de contraste. */
const BASE: ToneMap = {
  brand: '#38bdf8',
  dim: '#8b8b94',
  fg: '#e4e4e7',
  onBrand: '#09090b',
  ok: '#4ade80',
  warn: '#facc15',
  bad: '#f87171',
  git: '#c084fc',
  link: '#60a5fa',
  note: '#f59e0b',
}

export const MIN_CONTRAST = 4.5

const channels = (hex: string): number[] => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16))

export const luminance = (hex: string): number => {
  const [r = 0, g = 0, b = 0] = channels(hex).map(value => {
    const part = value / 255

    return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
  })

  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export const contrast = (one: string, other: string): number => {
  const [high = 0, low = 0] = [luminance(one), luminance(other)].sort((a, b) => b - a)

  return (high + 0.05) / (low + 0.05)
}

const mix = (from: string, to: string, part: number): string => {
  const end = channels(to)

  return `#${channels(from)
    .map((value, at) => Math.round(value + ((end[at] ?? 0) - value) * part).toString(16).padStart(2, '0'))
    .join('')}`
}

/** A cor, clareada ou escurecida só o que falta para ser lida sobre o fundo. */
export const legible = (color: string, ground: string): string => {
  const end = contrast('#ffffff', ground) > contrast('#000000', ground) ? '#ffffff' : '#000000'

  for (let part = 0; part < 1; part += 0.05) {
    const made = mix(color, end, part)

    if (contrast(made, ground) >= MIN_CONTRAST) return made
  }

  return end
}

export type Paint = Partial<ToneMap> & { ground?: string; isDark?: boolean }

/** Os papéis prontos para desenhar: faltas preenchidas e contraste corrigido. */
export const makeTones = (paint: Paint): ToneMap => {
  const ground = paint.ground ?? (paint.isDark === false ? GROUND.light : GROUND.dark)
  const role = (name: ToneName): string => legible(paint[name] ?? BASE[name], ground)
  const brand = role('brand')

  return {
    brand,
    dim: role('dim'),
    fg: role('fg'),
    onBrand: legible(ground, brand),
    ok: role('ok'),
    warn: role('warn'),
    bad: role('bad'),
    git: role('git'),
    link: role('link'),
    note: role('note'),
  }
}

/** `#rrggbb` de uma cor do OpenCode (objeto com `toInts`) ou de um texto; nada quando é transparente. */
const hexOf = (color: unknown): string | undefined => {
  if (typeof color === 'string') return /^#[0-9a-f]{6}$/i.test(color) ? color : undefined
  if (typeof color !== 'object' || color === null || !('toInts' in color) || typeof color.toInts !== 'function') return undefined
  const [r, g, b, a] = color.toInts() as number[]

  return a === 0 ? undefined : `#${[r, g, b].map(part => (part ?? 0).toString(16).padStart(2, '0')).join('')}`
}

/** Lê `text.feedback.success.base` de um tema, sem confiar na forma dele. */
const at = (theme: unknown, path: string): string | undefined => {
  let here: unknown = theme

  for (const step of path.split('.')) {
    if (typeof here !== 'object' || here === null) return undefined
    here = (here as Record<string, unknown>)[step]
  }

  return hexOf(here)
}

/** As cores do tema ativo do OpenCode. Git, links e avisos são acentos fixos do ec-studio. */
export const themePaint = (theme: unknown, mode: 'dark' | 'light' | undefined): Paint => ({
  ground: at(theme, 'background.base'),
  isDark: mode !== 'light',
  brand: at(theme, 'text.action.primary.base') ?? at(theme, 'hue.accent.500'),
  dim: at(theme, 'text.muted'),
  fg: at(theme, 'text.base'),
  ok: at(theme, 'text.feedback.success.base'),
  warn: at(theme, 'text.feedback.warning.base'),
  bad: at(theme, 'text.feedback.error.base'),
})

// ── Texto ───────────────────────────────────────────────────────────────────

const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{1f300}-\u{1faff}\u{20000}-\u{3fffd}]/u
const ZERO = /[\u0300-\u036f\u200b-\u200f\ufe00-\ufe0f]/u

const charWidth = (char: string): number => (ZERO.test(char) ? 0 : WIDE.test(char) ? 2 : 1)

/** As colunas que o texto ocupa no terminal. */
export const textWidth = (text: string): number => {
  let sum = 0

  for (const char of text) sum += charWidth(char)

  return sum
}

/** Texto de fora (arquivo, git, CLI) sem os caracteres que mexem no terminal. */
export const plain = (text: string): string => text.replace(/\t/g, '  ').replace(/[\u0000-\u001f\u007f-\u009f]/g, '')

/** Corta no fim, com `…`. */
export const truncate = (text: string, max: number): string => {
  if (textWidth(text) <= max) return text
  if (max <= 0) return ''
  let kept = ''
  let used = 0

  for (const char of text) {
    used += charWidth(char)
    if (used > max - 1) break
    kept += char
  }

  return `${kept}…`
}

/** Corta um caminho no começo, para o nome do arquivo ficar. */
export const truncatePath = (path: string, max: number): string => {
  if (textWidth(path) <= max) return path
  const parts = path.split('/')

  for (let from = 1; from < parts.length; from++) {
    const short = `…/${parts.slice(from).join('/')}`

    if (textWidth(short) <= max) return short
  }

  return truncate(parts.at(-1) ?? path, max)
}

/** `~` no lugar da pasta pessoal. */
export const homePath = (path: string, home: string | undefined): string =>
  home !== undefined && home !== '' && (path === home || path.startsWith(`${home}/`)) ? `~${path.slice(home.length)}` : path

/** Quebra um texto em linhas de até `width` colunas, nas palavras. */
export const wrapText = (text: string, width: number): string[] => {
  if (textWidth(text) <= width || width < 2) return [text]
  const lines: string[] = []
  let line = ''

  for (const word of text.split(/(?<= )/)) {
    if (textWidth(line + word.trimEnd()) <= width) {
      line += word
      continue
    }
    if (line.trim() !== '') lines.push(line.trimEnd())
    line = word
    while (textWidth(line.trimEnd()) > width) {
      let cut = ''

      for (const char of line) {
        if (textWidth(cut + char) > width) break
        cut += char
      }
      lines.push(cut)
      line = line.slice(cut.length)
    }
  }
  if (line.trim() !== '') lines.push(line.trimEnd())

  return lines
}
