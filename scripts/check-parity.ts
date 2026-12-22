// check-parity.ts [<referência>]: compara este ec-studio com o do Claude Code, só lendo a referência
// (padrão ../ec-studio-claude). Lista as teclas e os requisitos de lá que faltam aqui e não estão em
// docs/diferencas.md, com o motivo. Aqui, contam também os requisitos das changes ainda ativas. Roda sob demanda: precisa do repositório vizinho.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { CI_KEYS, COMMON_KEYS, ENTER_BIND, ISSUE_ACTIONS, MANUAL_KEYS, PROBLEM_KEYS, SECURITY_KEYS, TABS, TAB_KEYS } from '../src/tabs.ts'
import type { KeyDef } from '../src/tabs.ts'

/** Cada área com as teclas dela; `prompt` são os atalhos do prompt. */
export type KeyMap = ReadonlyMap<string, ReadonlySet<string>>
export type Source = { keys: KeyMap; requirements: ReadonlySet<string> }
export type Accepted = ReadonlyMap<string, string>
export type Report = { counts: string[]; missing: string[]; problems: string[] }

const keysOf = (defs: readonly { keys?: readonly string[]; key?: string }[]): Set<string> => new Set(defs.flatMap(def => def.keys ?? (def.key === undefined ? [] : [def.key])))

/** As teclas deste painel, com os nomes das áreas da referência. */
export const ours = (): KeyMap => {
  const issues = TAB_KEYS.spec.filter(def => (ISSUE_ACTIONS as readonly string[]).includes(def.id))

  return new Map([
    ['prompt', new Set([ENTER_BIND])],
    ['comum', new Set([...keysOf(COMMON_KEYS), ...TABS.map((_, at) => String(at + 1))])],
    ...TABS.filter(({ tab }) => tab !== 'project').map(({ tab }): [string, Set<string>] => [tab, keysOf(TAB_KEYS[tab])]),
    ['project', keysOf(MANUAL_KEYS)],
    ['ci', keysOf(CI_KEYS)],
    ['security', keysOf(SECURITY_KEYS)],
    ['issues', keysOf([...issues, ...PROBLEM_KEYS] satisfies KeyDef[])],
  ])
}

const specFiles = (dir: string): string[] =>
  existsSync(dir) ? (readdirSync(dir, { recursive: true }) as string[]).filter(path => path.endsWith('spec.md')).map(path => join(dir, path)) : []
const namesIn = (text: string): string[] => [...text.matchAll(/^### Requirement:\s*(.+?)\s*$/gm)].map(([, name]) => name ?? '')

/** Os nomes `capability/requisito` de `openspec/specs`; com `changes`, também os que as changes ativas acrescentam. */
export const requirementsIn = (root: string, changes = false): Set<string> => {
  const specs = join(root, 'openspec/specs')
  const found = specFiles(specs).flatMap(path => namesIn(readFileSync(path, 'utf8')).map(name => `${relative(specs, join(path, '..'))}/${name}`))
  const dir = join(root, 'openspec/changes')
  const active = !changes || !existsSync(dir) ? [] : readdirSync(dir).filter(name => name !== 'archive').flatMap(name => specFiles(join(dir, name, 'specs')).map(path => ({ base: join(dir, name, 'specs'), path })))
  const added = active.flatMap(({ base, path }) => {
    const parts = readFileSync(path, 'utf8').split(/^## /m).filter(part => /^(ADDED|MODIFIED) /.test(part))

    return parts.flatMap(namesIn).map(name => `${relative(base, join(path, '..'))}/${name}`)
  })

  return new Set([...found, ...added])
}

/** A referência: o mapa de teclas de `mods/ec-studio/hooks/tabs.ts`, lido como texto, e os requisitos. */
export const reference = async (root: string): Promise<Source> => {
  const path = join(root, 'mods/ec-studio/hooks/tabs.ts')
  if (!existsSync(path)) throw new Error(`não achei ${path}: diga onde está o ec-studio do Claude Code, como primeiro argumento`)
  // Sem importar o arquivo de lá: o código vai como texto, sem os tipos.
  const code = stripTypeScriptTypes(readFileSync(path, 'utf8'), { mode: 'strip' })
  type Def = { key: string }
  const told = (await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)) as {
    CHORDS?: Record<string, string>; COMMON_KEYS?: Def[]; TAB_KEYS?: Record<string, Def[]>
  }

  return {
    keys: new Map([
      ['prompt', new Set(Object.keys(told.CHORDS ?? {}))],
      ['comum', keysOf(told.COMMON_KEYS ?? [])],
      ...Object.entries(told.TAB_KEYS ?? {}).map(([area, defs]): [string, Set<string>] => [area, keysOf(defs)]),
    ]),
    requirements: requirementsIn(root),
  }
}

/** As diferenças aceitas: `| tecla ou requisito | nome | motivo |`. */
export const acceptedIn = (text: string): { accepted: Map<string, string>; problems: string[] } => {
  const accepted = new Map<string, string>()
  const problems: string[] = []
  for (const line of text.split('\n')) {
    const cells = line.split('|').slice(1, -1).map(cell => cell.trim().replace(/^`(.*)`$/, '$1'))
    const [kind = '', name = '', why = ''] = cells
    if (cells.length < 3 || !['tecla', 'requisito'].includes(kind)) continue
    if (why === '') problems.push(`docs/diferencas.md: ${kind} ${name} sem motivo`)
    else accepted.set(`${kind} ${name}`, why)
  }

  return { accepted, problems }
}

export const compare = (theirs: Source, mine: Source, accepted: Accepted): Report => {
  const counts = [
    `referência: ${[...theirs.keys.values()].reduce((sum, one) => sum + one.size, 0)} teclas, ${theirs.requirements.size} requisitos`,
    `aqui: ${[...mine.keys.values()].reduce((sum, one) => sum + one.size, 0)} teclas, ${mine.requirements.size} requisitos`,
  ]
  const problems: string[] = []
  for (const [name, source] of [['referência', theirs], ['aqui', mine]] as const) {
    if (source.requirements.size === 0) problems.push(`${name}: nenhum requisito lido`)
    for (const area of ['prompt', 'comum']) if ((source.keys.get(area)?.size ?? 0) === 0) problems.push(`${name}: nenhuma tecla lida em ${area}`)
    if (source.keys.size < 3) problems.push(`${name}: só ${source.keys.size} áreas de teclas lidas`)
  }
  const common = mine.keys.get('comum') ?? new Set()
  const gaps = [
    ...[...theirs.keys].flatMap(([area, keys]) =>
      [...keys].filter(key => !(mine.keys.get(area)?.has(key) === true || (area !== 'prompt' && common.has(key)))).map(key => `tecla ${area}:${key}`)),
    ...[...theirs.requirements].filter(name => !mine.requirements.has(name)).map(name => `requisito ${name}`),
  ]
  const missing = gaps.filter(gap => !accepted.has(gap))
  for (const gap of accepted.keys()) if (!gaps.includes(gap)) problems.push(`docs/diferencas.md: ${gap} não é mais uma diferença`)

  return { counts, missing, problems }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const here = fileURLToPath(new URL('..', import.meta.url))
  try {
    const theirs = await reference(resolve(process.argv[2] ?? join(here, '../ec-studio-claude')))
    const listed = join(here, 'docs/diferencas.md')
    const { accepted, problems } = acceptedIn(existsSync(listed) ? readFileSync(listed, 'utf8') : '')
    const report = compare(theirs, { keys: ours(), requirements: requirementsIn(here, true) }, accepted)
    for (const line of report.counts) console.log(line)
    for (const line of report.missing) console.log(`falta: ${line}`)
    for (const line of [...problems, ...report.problems]) console.error(`✘ ${line}`)
    const bad = report.missing.length + problems.length + report.problems.length
    console.log(bad === 0 ? `✔ sem pendências (${accepted.size} diferenças aceitas)` : `✘ ${bad} pendências`)
    process.exit(bad === 0 ? 0 : 1)
  } catch (error) {
    console.error(`✘ ${error instanceof Error ? error.message : String(error)}`)
    process.exit(1)
  }
}
