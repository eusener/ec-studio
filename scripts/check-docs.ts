// check-docs.ts: a seção `Teclado` do README acompanha o mapa de teclas do painel (src/tabs.ts), nos dois
// sentidos. Vale só o que está entre crases na primeira coluna das tabelas de teclas e de atalhos.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { CI_KEYS, COMMON_KEYS, ENTER_BIND, MANUAL_KEYS, PROBLEM_KEYS, SECURITY_KEYS, TABS, TAB_KEYS, keyName } from '../src/tabs.ts'
import type { KeyDef } from '../src/tabs.ts'

/** O título de cada tabela e as teclas que ela tem de mostrar. */
export type Areas = ReadonlyMap<string, readonly string[]>

const PROMPT = 'No prompt'
const names = (defs: readonly KeyDef[]): string[] => defs.flatMap(def => def.keys.map(keyName))

export const AREAS: Areas = new Map([
  [PROMPT, [ENTER_BIND]],
  ['Em todas as abas', [...names(COMMON_KEYS), ...TABS.map((_, at) => String(at + 1))]],
  // As teclas da aba Projeto são as da sub-aba Manual, na mesma tabela.
  ...TABS.map(({ tab, label }): [string, string[]] => [label, names(tab === 'project' ? [...TAB_KEYS.project, ...MANUAL_KEYS] : TAB_KEYS[tab])]),
  ['CI', names(CI_KEYS)],
  ['Segurança', names(SECURITY_KEYS)],
  ['Problemas do manual', names(PROBLEM_KEYS)],
])

/** O que está entre crases na primeira coluna das tabelas de teclas de cada parte da seção `Teclado`. */
const shownIn = (readme: string): Map<string, string[]> => {
  const section = `\n${readme}`.split(/\n## Teclado[ \t]*\n/)[1]?.split(/\n## /)[0] ?? ''
  const parts = section.split(/^### /m).slice(1)

  return new Map(parts.map((part): [string, string[]] => {
    const title = part.slice(0, part.indexOf('\n')).trim()
    const tables = part.match(/(?:^\|.*\n?)+/gm) ?? []
    const rows = tables.filter(table => /^\|\s*(Tecla|Atalho)\s*\|/.test(table)).flatMap(table => table.split('\n').slice(2))

    return [title, rows.flatMap(row => [...(row.split('|')[1] ?? '').matchAll(/`([^`]+)`/g)].map(([, key]) => key ?? ''))]
  }))
}

export const docsProblems = (readme: string, areas: Areas = AREAS): string[] => {
  const shown = shownIn(readme)
  if (shown.size === 0) return ['o README não tem a seção "## Teclado" com as tabelas']
  const missing = [...areas].flatMap(([title, keys]) =>
    keys.filter(key => shown.get(title)?.includes(key) !== true).map(key => `${title}: falta \`${key}\` no README`),
  )
  const extra = [...shown].flatMap(([title, keys]) =>
    keys.filter(key => areas.get(title)?.includes(key) !== true).map(key => `${title}: o README cita \`${key}\`, que o painel não tem`),
  )

  return [...missing, ...extra]
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = docsProblems(readFileSync(new URL('../README.md', import.meta.url), 'utf8'))
  for (const problem of problems) console.error(`✘ ${problem}`)
  if (problems.length > 0) process.exit(1)
  console.log(`README em dia com o painel: ${[...AREAS.values()].flat().length} teclas em ${AREAS.size} tabelas`)
}
