// pane/help.ts: a lista de todas as teclas, tirada do mapa.
import { COMMON_KEYS, TABS, TAB_DIGITS, TAB_KEYS, keyName } from '../tabs.ts'
import type { KeyDef } from '../tabs.ts'
import type { Tab } from '../types.ts'
import { ICON } from '../icons.ts'
import { BLANK, bold, seg, title } from './lines.ts'
import type { Line } from './lines.ts'

const row = (keys: string, words: string): Line => ({ cells: [{ segs: [bold(`  ${keys.padEnd(16)}`, 'brand'), seg(words)], flex: 'end' }] })
const rows = (defs: readonly KeyDef[]): Line[] => defs.map(def => row(def.keys.map(keyName).join(' '), def.label))

const SKILLS = [
  ['ec-studio-intent', ' escreve o INTENT.md de uma change'],
  ['ec-studio-review', ' revisa a change com agentes ec-studio-goldfish'],
] as const

export const helpLines = (tab: Tab, chord: string): Line[] => {
  const name = TABS.find(one => one.tab === tab)?.label ?? ''

  return [
    title(ICON.menu, 'Do prompt', 'link'),
    row(chord, 'abre o painel e entra nele'),
    ...(TAB_KEYS[tab].length === 0 ? [] : [BLANK, title(ICON.menu, `Aba ${name}`, 'link'), ...rows(TAB_KEYS[tab])]),
    ...(tab === 'spec' ? [BLANK, title(ICON.menu, 'Skills do fluxo', 'link'), ...SKILLS.map(([name, words]) => row(name, words))] : []),
    BLANK,
    title(ICON.menu, 'Em todas as abas', 'link'),
    row(TAB_DIGITS, 'troca de aba'),
    ...rows(COMMON_KEYS),
  ]
}
