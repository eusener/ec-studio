// spec/parse.ts: o que a aba Specs lê dos arquivos de uma change, sem tocar no disco. Lê o INTENT.md
// igual ao ec-studio do outro agente: as fixtures em tests/fixtures/spec/ são as mesmas.
import type { Ran } from '../exec.ts'
import { isMissing } from '../exec.ts'
import type { DirEntry } from '../host.ts'
import { basename, firstLine } from '../paths.ts'
import type { Activity, Review, SpecChange, SpecTask } from '../types.ts'

export const RUNNING_MS = 5 * 60 * 1000
export const MAX_OPEN_QUESTIONS = 4

/** A change que um branch `feat/<change>` nomeia, ou vazio. */
export const changeOfBranch = (branch: string): string => (/^feat\/(.+)$/.exec(branch)?.[1] ?? '').trim()

/** Por que um comando não respondeu, com a primeira linha do que ele disse. */
export const classifyFailure = (ran: Ran): { kind: 'missing' | 'failed'; detail: string } => {
  const said = firstLine(ran.stderr || ran.stdout).slice(0, 200)

  return { kind: isMissing(ran) ? 'missing' : 'failed', detail: said || `saiu com ${ran.exitCode}` }
}

export const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

const frontmatter = (text: string): string => /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? ''

/** Os valores de uma chave do frontmatter: em linha (`[a, b]`), em lista YAML, ou um só. */
const listOf = (text: string, key: string): string[] => {
  const head = frontmatter(text)
  const clean = (name: string) => name.trim().replace(/^["']|["']$/g, '').trim()
  const inline = new RegExp(`^${key}:[ \\t]*\\[(.*)\\][ \\t]*$`, 'm').exec(head)

  if (inline !== null) {
    return (inline[1] ?? '').split(',').map(clean).filter(Boolean)
  }
  const block = new RegExp(`^${key}:[ \\t]*\\r?\\n((?:[ \\t]*-[ \\t]*.+(?:\\r?\\n|$))*)`, 'm').exec(head)

  if (block !== null) {
    return (block[1] ?? '')
      .split('\n')
      .map(line => clean(line.replace(/^\s*-\s*/, '')))
      .filter(Boolean)
  }
  const single = new RegExp(`^${key}:[ \\t]*([^\\s[].*)$`, 'm').exec(head)

  return single === null ? [] : [clean(single[1] ?? '')].filter(Boolean)
}

export const parseDependsOn = (text: string): string[] => listOf(text, 'depends_on')

/** Os valores que valem, sem repetir, e à parte os que não valem, como escritos. */
const sorted = <T>(values: readonly string[], read: (value: string) => T | undefined): { good: T[]; bad: string[] } => {
  const good: T[] = []
  const bad: string[] = []

  for (const value of values) {
    const one = read(value)
    if (one === undefined) bad.push(value)
    else if (!good.includes(one)) good.push(one)
  }

  return { good, bad }
}

/** As issues ligadas: inteiros positivos; `#12` vale 12. */
export const parseIssues = (text: string): { issues: number[]; bad: string[] } => {
  const { good, bad } = sorted(listOf(text, 'issues'), value => {
    const plain = value.replace(/^#/, '')

    return /^[1-9]\d*$/.test(plain) && Number.isSafeInteger(Number(plain)) ? Number(plain) : undefined
  })

  return { issues: good, bad }
}

/** Os alertas de segurança ligados: `dependabot#2`, `code-scanning#5`, `secret-scanning#1`. */
export const parseAlerts = (text: string): { alerts: string[]; bad: string[] } => {
  const { good, bad } = sorted(listOf(text, 'alerts'), value => {
    const number = /^(?:dependabot|code-scanning|secret-scanning)#([1-9]\d*)$/.exec(value)?.[1]

    return number !== undefined && Number.isSafeInteger(Number(number)) ? value : undefined
  })

  return { alerts: good, bad }
}

/** O primeiro parágrafo embaixo de um dos títulos `## `, numa linha só. */
export const sectionText = (text: string, headings: readonly string[]): string => {
  const lines = text.split(/\r?\n/)
  const at = lines.findIndex(line => headings.some(heading => line.trim().toLowerCase() === `## ${heading}`.toLowerCase()))
  if (at === -1) return ''
  const after = lines.slice(at + 1)
  const start = after.findIndex(line => line.trim() !== '')
  const paragraph: string[] = []

  for (const line of after.slice(Math.max(start, 0))) {
    if (line.trim() === '' || line.startsWith('#')) break
    paragraph.push(line.trim())
  }

  return paragraph.join(' ')
}

/** A linha do objetivo do INTENT.md, ou o título dele. */
export const parseIntent = (text: string): string => {
  const objective = /^##\s+Objetivo\s*\r?\n+([\s\S]*?)(?:\r?\n##\s|$)/m.exec(text)?.[1]
  const line = (objective ?? '')
    .split('\n')
    .map(part => part.trim())
    .find(part => part !== '' && !part.startsWith('<'))

  if (line !== undefined) {
    return line
  }

  return /^#\s+(?:Intent:\s*)?(.+)$/m.exec(text)?.[1]?.trim() ?? ''
}

export const parseReview = (text: string | undefined): Review => {
  if (text === undefined) {
    return { exists: false, open: 0, answered: 0, openQuestions: [] }
  }
  let open = 0
  let answered = 0
  const openQuestions: string[] = []

  for (const line of text.split('\n')) {
    const box = /^- \[( |x|X)\]\s+(.*)$/.exec(line)

    if (box === null) continue
    if (box[1] === ' ') {
      open++
      openQuestions.push((box[2] ?? '').replaceAll('**', '').trim())
    } else {
      answered++
    }
  }

  return { exists: true, open, answered, openQuestions: openQuestions.slice(0, MAX_OPEN_QUESTIONS) }
}

export const parseTasks = (text: string | undefined): SpecTask[] => {
  if (text === undefined) return []
  const tasks: SpecTask[] = []

  for (const line of text.split('\n')) {
    const heading = /^##\s+(.+)$/.exec(line)
    const box = /^\s*- \[( |x|X)\]\s+(.+)$/.exec(line)

    if (heading !== null) {
      tasks.push({ text: (heading[1] ?? '').trim(), isHeading: true, isDone: false })
    } else if (box !== null) {
      tasks.push({ text: (box[2] ?? '').trim(), isHeading: false, isDone: box[1] !== ' ' })
    }
  }

  return tasks
}

/** As changes numa ordem que põe cada uma depois do que ela espera. */
export const buildOrder = (changes: readonly SpecChange[]): { order: string[]; cycle: string[] } => {
  const names = new Set(changes.map(change => change.name))
  const waiting = new Map(
    changes.map(change => [change.name, change.dependsOn.filter(dep => names.has(dep) && dep !== change.name)]),
  )
  const order: string[] = []

  while (waiting.size > 0) {
    const free = [...waiting].filter(([, deps]) => deps.every(dep => order.includes(dep))).map(([name]) => name)

    if (free.length === 0) {
      // Quem só espera pelo ciclo não faz parte dele.
      const cycle = new Set(waiting.keys())
      for (let size = -1; size !== cycle.size; ) {
        size = cycle.size
        for (const name of cycle) {
          if (![...cycle].some(one => waiting.get(one)?.includes(name))) cycle.delete(name)
        }
      }

      return { order, cycle: [...cycle] }
    }
    for (const name of free) {
      order.push(name)
      waiting.delete(name)
    }
  }

  return { order, cycle: [] }
}

export type FsEntry = Omit<DirEntry, 'isLink'> & { isLink?: boolean }

const CAPABILITY = /^[a-z0-9][a-z0-9._-]*$/
export const isCapability = (name: string): boolean => CAPABILITY.test(name)
const isPlainFile = (entries: readonly FsEntry[], name: string): boolean =>
  entries.some(entry => entry.name === name && entry.kind === 'file' && entry.isLink !== true)
export const isPlainDir = (entry: FsEntry): boolean => entry.kind === 'dir' && entry.isLink !== true

/** Os arquivos de planejamento, na ordem do fluxo. Links e nomes estranhos ficam de fora. */
export const planningFiles = (
  root: readonly FsEntry[],
  specs: readonly FsEntry[],
  capabilities: Readonly<Record<string, readonly FsEntry[]>>,
): string[] => {
  const has = (name: string) => (isPlainFile(root, name) ? [name] : [])
  const hasSpecs = root.some(entry => entry.name === 'specs' && isPlainDir(entry))
  const specFiles = !hasSpecs
    ? []
    : specs
        .filter(entry => isPlainDir(entry) && CAPABILITY.test(entry.name))
        .map(entry => entry.name)
        .sort()
        .filter(name => isPlainFile(capabilities[name] ?? [], 'spec.md'))
        .map(name => `specs/${name}/spec.md`)

  return [
    ...has('INTENT.md'),
    ...has('proposal.md'),
    ...specFiles,
    ...has('design.md'),
    ...has('tasks.md'),
    ...has('REVIEW.md'),
  ]
}

export const resolveSpecFile = (change: Pick<SpecChange, 'root' | 'files'>, file: string): string | undefined =>
  file !== '' && change.files.includes(file) ? `${change.root}/${file}` : undefined

export const forField = (text: string): string => text.replace(/\r\n?/g, '\n')

/** O que gravar: as quebras de linha e a quebra final como eram; sem mudança, o próprio original. */
export const toSave = (original: string, typed: string): string => {
  if (forField(typed) === forField(original)) return original
  let text = forField(typed)

  if (original.endsWith('\n') && !text.endsWith('\n')) {
    text += '\n'
  }
  const breaks = original.match(/\r?\n/g) ?? []
  const isCrlf = breaks.length > 0 && breaks.every(one => one === '\r\n')

  return isCrlf ? text.replace(/\n/g, '\r\n') : text
}

// ── A issue de uma change ───────────────────────────────────────────────────

/** As seções do INTENT.md que a issue leva, nesta ordem. */
const ISSUE_SECTIONS = ['Objetivo', 'Problema', 'Critérios de sucesso'] as const

/** O texto da issue nova de uma change: o título do intent, as seções como escritas, e o nome dela. */
export const issueFromIntent = (change: string, intent: string | undefined): string => {
  if (intent === undefined) return change
  const text = forField(intent).replace(/<!--[\s\S]*?-->/g, '')
  const heading = /^#\s+(?:Intent:\s*)?(.+)$/m.exec(text)?.[1]?.trim() || change
  const sections = ISSUE_SECTIONS.flatMap(name => {
    const content = new RegExp(`^##\\s+${name}[ \\t]*\\n([\\s\\S]*?)(?=^##\\s|(?![\\s\\S]))`, 'm').exec(text)?.[1]?.trim() ?? ''

    return content === '' ? [] : [`## ${name}\n\n${content}`]
  })

  return [heading, ...sections, `Change do OpenSpec: \`${change}\``].join('\n\n')
}

/**
 * O INTENT.md com o número em `issues`, mantendo os que há, a forma da lista e as quebras de linha.
 * undefined para uma forma que não se reconhece: aí nada se grava.
 */
export const addIssue = (text: string, number: number): string | undefined => {
  const lines = forField(text).split('\n')
  const clean = (value: string) => value.trim().replace(/^["']|["']$/g, '').trim().replace(/^#/, '')
  if ((lines[0] ?? '').trim() !== '---') return toSave(text, `---\nissues: [${number}]\n---\n${forField(text)}`)
  const close = lines.findIndex((line, at) => at > 0 && line.trim() === '---')
  if (close === -1) return undefined
  const at = lines.findIndex((line, index) => index > 0 && index < close && /^issues:/.test(line))

  if (at === -1) {
    lines.splice(close, 0, `issues: [${number}]`)

    return toSave(text, lines.join('\n'))
  }
  const value = (lines[at] ?? '').slice('issues:'.length)
  if (/(^|\s)#/.test(value)) return undefined
  const inline = /^\s*\[(.*)\]\s*$/.exec(value)

  if (inline !== null) {
    const items = (inline[1] ?? '').split(',').map(item => item.trim()).filter(Boolean)
    if (items.some(item => clean(item) === String(number))) return text
    lines[at] = `issues: [${[...items, number].join(', ')}]`

    return toSave(text, lines.join('\n'))
  }
  if (value.trim() !== '') return undefined
  let last = at
  while (last + 1 < close && /^\s*-\s*\S/.test(lines[last + 1] ?? '')) last++

  if (last === at) {
    lines[at] = `issues: [${number}]`

    return toSave(text, lines.join('\n'))
  }
  if (lines.slice(at + 1, last + 1).some(line => clean(line.replace(/^\s*-\s*/, '')) === String(number))) return text
  lines.splice(last + 1, 0, `${/^(\s*)-/.exec(lines[last] ?? '')?.[1] ?? '  '}- ${number}`)

  return toSave(text, lines.join('\n'))
}

export const fileLabel = (file: string): string => {
  const capability = /^specs\/(.+)\/spec\.md$/.exec(file)?.[1]

  return capability === undefined ? file : `spec · ${capability}`
}

// ── Atividade ───────────────────────────────────────────────────────────────

const CHANGE_PATH = /openspec\/changes\/(?!archive(?![\w.-]))([a-z0-9][\w.-]*)/i
const CHANGE_FLAG = /--change[= ]+["']?([a-z0-9][\w.-]*)/i
const CHANGE_NAME = /openspec\s+(?:new\s+change|archive|validate|show)\s+["']?([a-z0-9][\w.-]*)/i
const COMMANDS: readonly (readonly [RegExp, string])[] = [
  [/openspec\s+new\s+change/, 'criando'],
  [/openspec\s+instructions\s+apply/, 'implementando'],
  [/openspec\s+archive/, 'arquivando'],
  [/openspec\s+validate/, 'validando'],
]

/** A change em que uma chamada de ferramenta mexe, e em que palavras; undefined se em nenhuma. */
export const changeOfCall = (tool: string, input: Record<string, unknown>, nowMs = Date.now()): Activity | undefined => {
  const text = (name: string): string => (typeof input[name] === 'string' ? (input[name] as string) : '')
  const command = text('command')
  // O apply_patch traz os caminhos no texto do patch.
  const patched = /^\*\*\* (?:Add|Update|Delete) File: (.*openspec\/changes\/.+)$/m.exec(text('patchText'))?.[1]?.trim()
  const path = text('filePath') || text('file_path') || text('path') || (patched ?? '')
  const change = CHANGE_PATH.exec(`${command} ${path}`)?.[1] ?? CHANGE_FLAG.exec(command)?.[1] ?? CHANGE_NAME.exec(command)?.[1]

  if (change === undefined) return undefined
  const what =
    path !== ''
      ? `${tool.toLowerCase() === 'read' ? 'lendo' : 'editando'} ${basename(path)}`
      : (COMMANDS.find(([pattern]) => pattern.test(command))?.[1] ?? 'openspec')

  return { change, what, at: nowMs }
}

export const isRunning = (now: Activity, nowMs: number): boolean => now.change !== '' && nowMs - now.at < RUNNING_MS
