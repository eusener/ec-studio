// openspec.ts: parsers, planning-file resolution, dependency graph, and CLI readers for OpenSpec inside ec-studio.
import { readdir, readFile, writeFile } from 'node:fs/promises'

import { run } from './exec.ts'
import type { Ran } from './exec.ts'
import { ICON } from './icons.ts'
import { basename, firstLine } from './paths.ts'
import type { Activity, Artifact, Review, SpecChange, SpecDoc, SpecProject, SpecTask } from './types.ts'
import type { ToneName } from './ui-kit.ts'

export const SPEC_REFRESH_MS = 8000
export const RUNNING_MS = 5 * 60 * 1000
export const MAX_TASK_ROWS = 40
export const MAX_OPEN_QUESTIONS = 4
export const BAR = 10
export const MAX_DOC_CHARS = 90_000

export const EMPTY_SPEC_DOC: SpecDoc = { change: '', file: '', text: '', hash: '' }
export const EMPTY_SPEC_PROJECT: SpecProject = {
  isProject: false,
  root: '',
  changes: [],
  archived: [],
  error: '',
  errorKind: '',
}
export const EMPTY_ACTIVITY: Activity = { change: '', what: '', at: 0 }

export const stripDate = (name: string): string => name.replace(/^\d{4}-\d{2}-\d{2}-/, '')

export const classifyFailure = (ran: Ran): { kind: 'missing' | 'failed'; detail: string } => {
  const said = firstLine(ran.stderr || ran.stdout).slice(0, 200)
  const isMissing = ran.exitCode === 127 || ran.exitCode === -1

  return { kind: isMissing ? 'missing' : 'failed', detail: said || `saiu com ${ran.exitCode}` }
}

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

export const readTextFile = async (path: string): Promise<string | undefined> => {
  try {
    return await readFile(path, 'utf8')
  } catch {
    return undefined
  }
}

export const writeTextFile = async (path: string, content: string): Promise<void> => {
  await writeFile(path, content, 'utf8')
}

const frontmatter = (text: string): string => /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? ''

/** The names `depends_on` lists, inline (`[a, b]`) or as a YAML list. */
export const parseDependsOn = (text: string): string[] => {
  const head = frontmatter(text)
  const clean = (name: string) => name.trim().replace(/^["']|["']$/g, '').trim()
  const inline = /^depends_on:[ \t]*\[(.*)\][ \t]*$/m.exec(head)

  if (inline !== null) {
    return (inline[1] ?? '').split(',').map(clean).filter(Boolean)
  }
  const block = /^depends_on:[ \t]*\r?\n((?:[ \t]*-[ \t]*.+(?:\r?\n|$))*)/m.exec(head)

  if (block !== null) {
    return (block[1] ?? '')
      .split('\n')
      .map(line => clean(line.replace(/^\s*-\s*/, '')))
      .filter(Boolean)
  }
  const single = /^depends_on:[ \t]*([^\s[].*)$/m.exec(head)

  return single === null ? [] : [clean(single[1] ?? '')].filter(Boolean)
}

/** The objective line of INTENT.md, or its title. */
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

export const buildOrder = (changes: readonly SpecChange[]): { order: string[]; cycle: string[] } => {
  const names = new Set(changes.map(change => change.name))
  const waiting = new Map(
    changes.map(change => [change.name, change.dependsOn.filter(dep => names.has(dep) && dep !== change.name)]),
  )
  const order: string[] = []

  while (waiting.size > 0) {
    const free = [...waiting].filter(([, deps]) => deps.every(dep => order.includes(dep))).map(([name]) => name)

    if (free.length === 0) {
      return { order, cycle: [...waiting.keys()] }
    }
    for (const name of free) {
      order.push(name)
      waiting.delete(name)
    }
  }

  return { order, cycle: [] }
}

export type FsEntry = { name: string; kind: 'file' | 'dir' | 'other'; isLink?: boolean }

const CAPABILITY = /^[a-z0-9][a-z0-9._-]*$/
const isPlainFile = (entries: readonly FsEntry[], name: string): boolean =>
  entries.some(entry => entry.name === name && entry.kind === 'file' && entry.isLink !== true)
const isPlainDir = (entry: FsEntry): boolean => entry.kind === 'dir' && entry.isLink !== true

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

export const hashText = (text: string): string => {
  let hash = 5381

  for (let at = 0; at < text.length; at++) {
    hash = ((hash << 5) + hash + text.charCodeAt(at)) | 0
  }

  return (hash >>> 0).toString(16)
}

export const forField = (text: string): string => text.replace(/\r\n?/g, '\n')

export const toSave = (original: string, typed: string): string => {
  let text = forField(typed)

  if (original.endsWith('\n') && !text.endsWith('\n')) {
    text += '\n'
  }
  const breaks = original.match(/\r?\n/g) ?? []
  const isCrlf = breaks.length > 0 && breaks.every(one => one === '\r\n')

  return isCrlf ? text.replace(/\n/g, '\r\n') : text
}

export const fileLabel = (file: string): string => {
  const capability = /^specs\/(.+)\/spec\.md$/.exec(file)?.[1]

  return capability === undefined ? file : `spec · ${capability}`
}

const listDirEntries = async (path: string): Promise<FsEntry[]> => {
  try {
    const listed = await readdir(path, { withFileTypes: true })

    return listed.map(entry => ({
      name: entry.name,
      kind: entry.isDirectory() ? 'dir' : entry.isFile() ? 'file' : 'other',
      isLink: entry.isSymbolicLink(),
    }))
  } catch {
    return []
  }
}

export const listPlanningFiles = async (root: string): Promise<string[]> => {
  const top = await listDirEntries(root)
  const hasSpecs = top.some(entry => entry.name === 'specs' && isPlainDir(entry))
  const specs = hasSpecs ? await listDirEntries(`${root}/specs`) : []
  const capabilities = Object.fromEntries(
    await Promise.all(
      specs
        .filter(entry => isPlainDir(entry) && CAPABILITY.test(entry.name))
        .map(async entry => [entry.name, await listDirEntries(`${root}/specs/${entry.name}`)] as const),
    ),
  )

  return planningFiles(top, specs, capabilities)
}

const CHANGE_PATH = /openspec\/changes\/(?!archive\/)([a-z0-9][\w.-]*)/i
const CHANGE_FLAG = /--change[= ]+["']?([a-z0-9][\w.-]*)/i

export const changeOfCall = (tool: string, input: Record<string, unknown>, nowMs = Date.now()): Activity | undefined => {
  const command = typeof input.command === 'string' ? input.command : ''
  const path =
    typeof input.file_path === 'string'
      ? input.file_path
      : typeof input.filePath === 'string'
        ? input.filePath
        : typeof input.path === 'string'
          ? input.path
          : ''
  const text = `${command} ${path}`
  const change = CHANGE_PATH.exec(text)?.[1] ?? CHANGE_FLAG.exec(command)?.[1]

  if (change === undefined) return undefined
  const lowerTool = tool.toLowerCase()
  const what =
    path !== ''
      ? `${lowerTool === 'read' ? 'lendo' : 'editando'} ${basename(path)}`
      : /openspec\s+instructions\s+apply/.test(command)
        ? 'implementando'
        : /openspec\s+archive/.test(command)
          ? 'arquivando'
          : /openspec\s+validate/.test(command)
            ? 'validando'
            : 'openspec'

  return { change, what, at: nowMs }
}

export const isRunning = (change: string, now: Activity, nowMs = Date.now()): boolean =>
  now.change === change && nowMs - now.at < RUNNING_MS

export const bar = (done: number, total: number): string => {
  const filled = total === 0 ? 0 : Math.round((done / total) * BAR)

  return `${'▰'.repeat(filled)}${'▱'.repeat(BAR - filled)}`
}

export const artifactTone = (status: string): ToneName =>
  status === 'done' ? 'ok' : status === 'ready' ? 'warn' : status === 'skipped' ? 'dim' : 'bad'

export const artifactMark = (status: string): string =>
  status === 'done' ? ICON.check : status === 'ready' ? ICON.open : status === 'skipped' ? '–' : ICON.lock

export type DepState = 'archived' | 'pending' | 'done' | 'missing'

export const depState = (name: string, state: SpecProject): DepState => {
  const active = state.changes.find(change => change.name === name)

  if (active !== undefined) {
    return active.totalTasks > 0 && active.completedTasks === active.totalTasks ? 'done' : 'pending'
  }

  return state.archived.some(one => one === name || stripDate(one) === name) ? 'archived' : 'missing'
}

export const blockersOf = (change: SpecChange, state: SpecProject): string[] =>
  change.dependsOn.filter(dep => {
    const told = depState(dep, state)

    return told === 'pending' || told === 'missing'
  })

type Listed = { name?: string; completedTasks?: number; totalTasks?: number; lastModified?: string; status?: string }
type Status = {
  changeName?: string
  schemaName?: string
  changeRoot?: string
  isPlanningComplete?: boolean
  artifacts?: { id?: string; status?: string; requires?: string[] }[]
  artifactPaths?: Record<string, { existingOutputPaths?: string[] }>
}

export const readSpecProjectState = async (cwd: string): Promise<SpecProject> => {
  const ranList = await run(['openspec', 'list', '--json'], cwd)
  const listed = parseJson(ranList.stdout) as
    | { changes?: Listed[]; root?: { path?: string } | null }
    | undefined
  const fresh: SpecProject = { ...EMPTY_SPEC_PROJECT }

  if (listed === undefined) {
    const told = classifyFailure(ranList)
    fresh.errorKind = told.kind
    fresh.error = told.detail

    return fresh
  }
  if (listed.root === null || listed.root === undefined) {
    fresh.root = cwd

    return fresh
  }

  fresh.isProject = true
  fresh.root = listed.root.path ?? cwd
  const [status, archived] = await Promise.all([
    run(['openspec', 'status', '--all', '--json'], fresh.root),
    run(['openspec', 'list', '--archived', '--json'], fresh.root),
  ])
  const statuses = new Map(
    ((parseJson(status.stdout) as { changes?: Status[] } | undefined)?.changes ?? []).map(one => [
      one.changeName ?? '',
      one,
    ]),
  )
  fresh.archived = ((parseJson(archived.stdout) as { changes?: Listed[] } | undefined)?.changes ?? [])
    .map(one => one.name ?? '')
    .filter(Boolean)
  fresh.changes = await Promise.all(
    (listed.changes ?? []).map(async (one): Promise<SpecChange> => {
      const name = one.name ?? ''
      const told = statuses.get(name)
      const root = told?.changeRoot ?? `${fresh.root}/openspec/changes/${name}`
      const [intent, review, tasks, files] = await Promise.all([
        readTextFile(`${root}/INTENT.md`),
        readTextFile(`${root}/REVIEW.md`),
        readTextFile(`${root}/tasks.md`),
        listPlanningFiles(root),
      ])
      const artifacts: Artifact[] = (told?.artifacts ?? []).map(artifact => ({
        id: artifact.id ?? '',
        status: (artifact.status ?? 'blocked') as Artifact['status'],
        requires: artifact.requires ?? [],
      }))
      const capabilities = (told?.artifactPaths?.specs?.existingOutputPaths ?? [])
        .map(path => /\/specs\/(.+)\/spec\.md$/.exec(path)?.[1] ?? '')
        .filter(Boolean)

      return {
        name,
        completedTasks: one.completedTasks ?? 0,
        totalTasks: one.totalTasks ?? 0,
        lastModified: one.lastModified ?? '',
        status: one.status ?? '',
        schema: told?.schemaName ?? '',
        root,
        isPlanningComplete: told?.isPlanningComplete ?? false,
        artifacts,
        capabilities,
        hasIntent: intent !== undefined,
        intent: intent === undefined ? '' : parseIntent(intent),
        dependsOn: intent === undefined ? [] : parseDependsOn(intent),
        review: parseReview(review),
        tasks: parseTasks(tasks),
        files,
      }
    }),
  )

  return fresh
}

export const validateChange = async (
  root: string,
  changeName: string,
): Promise<{ ok: boolean; message: string }> => {
  const ran = await run(['openspec', 'validate', changeName, '--json'], root)
  const told = parseJson(ran.stdout) as
    | { items?: { valid?: boolean; issues?: { level?: string; message?: string }[] }[] }
    | undefined
  const item = told?.items?.[0]

  if (item === undefined) {
    return {
      ok: false,
      message: `${ICON.warn} validate: ${firstLine(ran.stderr || ran.stdout) || `saiu com ${ran.exitCode}`}`,
    }
  }
  const problems = (item.issues ?? []).filter(issue => issue.level !== 'INFO')

  if (item.valid === true && problems.length === 0) {
    return { ok: true, message: `${ICON.valid} ${changeName} válida` }
  }

  return {
    ok: false,
    message: `${ICON.warn} ${changeName}: ${problems.length} problema(s) — ${firstLine(problems[0]?.message ?? '')}`,
  }
}
