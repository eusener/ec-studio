// pane/help.ts: a lista de todas as teclas, tirada do mapa.
import { COMMON_KEYS, TABS, TAB_DIGITS, TAB_KEYS, keyName } from '../tabs.ts'
import type { KeyDef } from '../tabs.ts'
import type { Tab } from '../types.ts'
import { ICON } from '../icons.ts'
import { wrapText } from '../ui-kit.ts'
import { BLANK, bold, seg, title } from './lines.ts'
import type { Line } from './lines.ts'

const COLUMN = 18
const row = (keys: string, words: string): Line => ({ cells: [{ segs: [bold(`  ${keys}`.padEnd(COLUMN), 'brand'), seg(words)], flex: 'end' }] })
const rows = (defs: readonly KeyDef[], width: number): Line[] =>
  defs.flatMap(def =>
    wrapText(def.help ?? def.label, Math.max(12, width - COLUMN)).map((words, at) => row(at === 0 ? def.keys.map(keyName).join(' ') : '', words)),
  )

const SKILLS = [
  ['ec-studio-intent', ' escreve o INTENT.md de uma change'],
  ['ec-studio-review', ' revisa a change com agentes ec-studio-goldfish'],
] as const
const MANUAL_SKILL = ['ec-studio-manual-tecnico', ' cria e mantém o manual, um agente por módulo'] as const
const TESTS_SKILL = ['ec-studio-qualidade', ' responde sobre as falhas, a cobertura e os cenários sem teste'] as const

/** `sub`: a sub-aba à mostra, quando ela tem teclas próprias. */
export const helpLines = (tab: Tab, chord: string, width: number, sub?: { label?: string; keys: readonly KeyDef[] }): Line[] => {
  const name = `${TABS.find(one => one.tab === tab)?.label ?? ''}${sub?.label === undefined ? '' : ` › ${sub.label}`}`
  const keys = sub?.keys ?? TAB_KEYS[tab]

  return [
    title(ICON.menu, 'Do prompt', 'link'),
    row(chord, 'abre o painel e entra nele'),
    ...(keys.length === 0 ? [] : [BLANK, title(ICON.menu, `Aba ${name}`, 'link'), ...rows(keys, width)]),
    ...(tab === 'spec' ? [BLANK, title(ICON.menu, 'Skills do fluxo', 'link'), ...SKILLS.map(([name, words]) => row(name, words))] : []),
    ...(tab === 'project' ? [BLANK, title(ICON.menu, 'Skill do manual', 'link'), row(...MANUAL_SKILL)] : []),
    ...(tab === 'tests' ? [BLANK, title(ICON.menu, 'Skill dos testes', 'link'), row(...TESTS_SKILL)] : []),
    BLANK,
    title(ICON.menu, 'Em todas as abas', 'link'),
    row(TAB_DIGITS, 'troca de aba'),
    ...rows(COMMON_KEYS, width),
  ]
}
