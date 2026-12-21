// spec/read.ts: lê o estado do OpenSpec pelo CLI e os arquivos das changes, e o que se conclui dele.
import type { System } from '../host.ts'
import { ICON } from '../icons.ts'
import { firstLine } from '../paths.ts'
import type { Activity, ArchivedChange, Artifact, SpecChange, SpecProject } from '../types.ts'
import {
  classifyFailure, isCapability, isPlainDir, parseAlerts, parseDependsOn, parseIntent, parseIssues, parseJson, parseReview,
  parseTasks, planningFiles, sectionText,
} from './parse.ts'
import type { FsEntry } from './parse.ts'

export const EMPTY_SPEC_PROJECT: SpecProject = {
  isProject: false,
  root: '',
  changes: [],
  archived: [],
  error: '',
  errorKind: '',
}
export const EMPTY_ACTIVITY: Activity = { change: '', what: '', at: 0 }

/** O objetivo de uma change ativa: o do INTENT.md, ou o porquê da proposta; undefined quando ela não existe. */
export const readGoal = async (system: System, root: string, change: string): Promise<string | undefined> => {
  const read = (file: string) => system.fs.read(`${root}/openspec/changes/${change}/${file}`).catch(() => undefined)
  const [intent, proposal] = await Promise.all([read('INTENT.md'), read('proposal.md')])
  if (intent === undefined && proposal === undefined) return undefined

  return sectionText(intent ?? '', ['Objetivo', 'Goal']) || sectionText(proposal ?? '', ['Por quê', 'Por que', 'Why', 'Motivação'])
}

export const listPlanningFiles = async (system: System, root: string): Promise<string[]> => {
  const listDirEntries = (path: string): Promise<FsEntry[]> => system.fs.list(path).catch(() => [])
  const top = await listDirEntries(root)
  const hasSpecs = top.some(entry => entry.name === 'specs' && isPlainDir(entry))
  const specs = hasSpecs ? await listDirEntries(`${root}/specs`) : []
  const capabilities = Object.fromEntries(
    await Promise.all(
      specs
        .filter(entry => isPlainDir(entry) && isCapability(entry.name))
        .map(async entry => [entry.name, await listDirEntries(`${root}/specs/${entry.name}`)] as const),
    ),
  )

  return planningFiles(top, specs, capabilities)
}

/**
 * O caminho de um arquivo de planejamento, conferido no disco agora: na lista da change, sem link no
 * caminho e dentro da pasta dela. Qualquer outro não se lê, não se grava e não se abre.
 */
export const planningPath = async (system: System, root: string, file: string): Promise<string | undefined> => {
  if (!(await listPlanningFiles(system, root)).includes(file)) return undefined
  try {
    const [top, real] = await Promise.all([system.fs.real(root), system.fs.real(`${root}/${file}`)])

    return real === `${top}/${file}` ? real : undefined
  } catch {
    return undefined
  }
}

export const readPlanning = async (system: System, root: string, file: string): Promise<string | undefined> => {
  const path = await planningPath(system, root, file)

  return path === undefined ? undefined : system.fs.read(path).catch(() => undefined)
}

export type DepState = 'archived' | 'pending' | 'done' | 'missing'

export const depState = (name: string, state: SpecProject): DepState => {
  const active = state.changes.find(change => change.name === name)

  if (active !== undefined) {
    return active.totalTasks > 0 && active.completedTasks === active.totalTasks ? 'done' : 'pending'
  }

  return state.archived.some(one => one.name === name || `${one.date}-${one.name}` === name) ? 'archived' : 'missing'
}

export const blockersOf = (change: SpecChange, state: SpecProject): string[] =>
  change.dependsOn.filter(dep => {
    const told = depState(dep, state)

    return told === 'pending' || told === 'missing'
  })

// Uma change arquivada não muda mais: o que ela liga é lido uma vez por pasta.
const archivedLinks = new Map<string, Pick<ArchivedChange, 'issues' | 'alerts'>>()

/** As changes arquivadas, das pastas `<data>-<nome>` do arquivo. */
export const readArchived = async (system: System, root: string): Promise<ArchivedChange[]> => {
  const top = `${root}/openspec/changes/archive`
  const folders = (await system.fs.list(top).catch(() => [])).filter(isPlainDir)

  return Promise.all(
    folders.map(async ({ name: folder }) => {
      const [, date = '', name = folder] = /^(\d{4}-\d{2}-\d{2})-(.+)$/.exec(folder) ?? []
      const path = `${top}/${folder}`
      let links = archivedLinks.get(path)

      if (links === undefined) {
        const intent = await readPlanning(system, path, 'INTENT.md')
        links = { issues: parseIssues(intent ?? '').issues, alerts: parseAlerts(intent ?? '').alerts }
        if (intent !== undefined) archivedLinks.set(path, links)
      }

      return { name, date, ...links }
    }),
  )
}

type Listed = { name?: string; completedTasks?: number; totalTasks?: number; lastModified?: string; status?: string }
type Status = {
  changeName?: string
  schemaName?: string
  changeRoot?: string
  isPlanningComplete?: boolean
  artifacts?: { id?: string; status?: string; requires?: string[] }[]
  artifactPaths?: Record<string, { existingOutputPaths?: string[] }>
}

export const readSpecProjectState = async (system: System, cwd: string): Promise<SpecProject> => {
  const { run } = system.process
  const ranList = await run(['openspec', 'list', '--json'], cwd)
  const listed = parseJson(ranList.stdout) as
    | { changes?: Listed[]; root?: { path?: string } | null; status?: { code?: string; message?: string }[] }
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
    // Sem raiz por outro motivo, como um store que esta máquina não conhece, não é falta de OpenSpec.
    const problem = listed.status?.find(one => one.code !== undefined && one.code !== 'no_openspec_root')
    if (problem !== undefined) {
      fresh.errorKind = 'failed'
      fresh.error = firstLine(problem.message ?? problem.code ?? '')
    }

    return fresh
  }

  fresh.isProject = true
  fresh.root = listed.root.path ?? cwd
  const [status, archived] = await Promise.all([run(['openspec', 'status', '--all', '--json'], fresh.root), readArchived(system, fresh.root)])
  const statuses = new Map(
    ((parseJson(status.stdout) as { changes?: Status[] } | undefined)?.changes ?? []).map(one => [
      one.changeName ?? '',
      one,
    ]),
  )
  fresh.archived = archived
  fresh.changes = await Promise.all(
    (listed.changes ?? []).map(async (one): Promise<SpecChange> => {
      const name = one.name ?? ''
      const told = statuses.get(name)
      const root = told?.changeRoot ?? `${fresh.root}/openspec/changes/${name}`
      const files = await listPlanningFiles(system, root)
      const read = async (file: string) => (files.includes(file) ? system.fs.read(`${root}/${file}`).catch(() => undefined) : undefined)
      const [intent, review, tasks] = await Promise.all([read('INTENT.md'), read('REVIEW.md'), read('tasks.md')])
      const linked = parseIssues(intent ?? '')
      const alerted = parseAlerts(intent ?? '')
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
        issues: linked.issues,
        badIssues: linked.bad,
        alerts: alerted.alerts,
        badAlerts: alerted.bad,
        review: parseReview(review),
        tasks: parseTasks(tasks),
        files,
      }
    }),
  )

  return fresh
}

export const validateChange = async (
  system: System,
  root: string,
  changeName: string,
): Promise<{ ok: boolean; message: string }> => {
  const ran = await system.process.run(['openspec', 'validate', changeName, '--json'], root)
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
