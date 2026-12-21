// omarchy.ts: a paleta do tema do Omarchy em uso, para o painel acompanhá-lo quando o OpenCode
// está no tema `system`.
import type { System } from './host.ts'
import { luminance } from './ui-kit.ts'
import type { Paint } from './ui-kit.ts'

const HEX = /^#[0-9a-f]{6}$/i

/** As linhas `chave = "valor"` de um colors.toml; o resto é pulado. */
export const parseColors = (text: string): Record<string, string> =>
  Object.fromEntries(
    text.split('\n').flatMap(line => {
      const [, key, value] = /^\s*([A-Za-z0-9_]+)\s*=\s*"([^"]*)"/.exec(line) ?? []

      return key === undefined || value === undefined ? [] : [[key, value]]
    }),
  )

/**
 * As cores do painel a partir das de um tema. O Omarchy 4 dá nome a elas; os temas do 3 podem ter
 * só color0 a color15. Undefined sem fundo ou texto utilizável.
 */
export const paintOf = (colors: Readonly<Record<string, string>>): Paint | undefined => {
  const pick = (...keys: string[]) => keys.map(key => colors[key]).find(value => value !== undefined && HEX.test(value))
  const ground = pick('background', 'color0')
  const fg = pick('foreground', 'color7', 'color15')

  if (ground === undefined || fg === undefined) return undefined

  return {
    ground,
    fg,
    isDark: colors.mode === 'light' ? false : colors.mode === 'dark' ? true : luminance(ground) < 0.5,
    brand: pick('accent', 'cyan', 'color6'),
    dim: pick('dark_foreground', 'color8'),
    ok: pick('green', 'color2'),
    warn: pick('yellow', 'color3'),
    bad: pick('red', 'color1'),
    git: pick('magenta', 'color5'),
    link: pick('blue', 'color4'),
    note: pick('orange', 'bright_yellow', 'color11'),
  }
}

/** Se o OpenCode está no tema `system`: sem tema escolhido no cli.json, não está. */
export const usesSystemTheme = async (system: System): Promise<boolean> => {
  const config = system.env('XDG_CONFIG_HOME') || `${system.env('HOME')}/.config`

  try {
    const told: unknown = JSON.parse(await system.fs.read(`${config}/opencode/cli.json`))

    return (told as { theme?: { name?: unknown } }).theme?.name === 'system'
  } catch {
    return false
  }
}

/** Um leitor que só relê as cores quando o tema mudou. Devolve undefined quando não há o que acompanhar. */
export const omarchyReader = (system: System) => {
  const dir = `${system.env('XDG_STATE_HOME') || `${system.env('HOME')}/.local/state`}/omarchy/current`
  let seen = ''
  let paint: Paint | undefined

  return async (): Promise<Paint | undefined> => {
    if (!(await usesSystemTheme(system))) return undefined
    try {
      const generation = await system.fs.read(`${dir}/theme.generation`)

      if (generation !== seen || paint === undefined) {
        paint = paintOf(parseColors(await system.fs.read(`${dir}/theme/colors.toml`)))
        seen = generation
      }

      return paint
    } catch {
      return undefined
    }
  }
}
