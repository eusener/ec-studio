// forge/github-ci.ts: o CI do GitHub Actions, pelo `gh`. Os runs de um commit vêm do `gh api`, porque
// o `gh run list` não diz quem os disparou; os artefatos também, porque nenhum comando os lista.
import type { Host } from '../host.ts'
import { CI_MISSING, DOWNLOAD_MS, HISTORY_RUNS, LOG_MS, dateOf, failureOf, inCiOrder, logOf, statusOfActions } from './ci.ts'
import { done, failed, ok } from './ci-types.ts'
import type { CiDone, CiGot, CiJob, CiOps, CiRun, CiWorkflow } from './ci-types.ts'
import { CALL_MS, cleanLine, listIn, objectIn } from './common.ts'
import type { Forge } from './types.ts'

type Person = { login?: string } | null
export type ApiRun = {
  id?: number
  name?: string | null
  path?: string
  status?: string
  conclusion?: string | null
  event?: string
  head_branch?: string | null
  head_sha?: string
  triggering_actor?: Person
  trigger_actor?: Person
  actor?: Person
  created_at?: string
  run_started_at?: string
  started_at?: string
  updated_at?: string
  completed_at?: string
  html_url?: string
  run_attempt?: number
}

/** Um run da API do Actions. O Gitea a imita, mas sem o nome: ele vem de `names`, pelo arquivo. */
export const runOfApi = (one: ApiRun, names: Readonly<Record<string, string>> = {}): CiRun => {
  const file = (one.path ?? '').replace(/@.*$/, '').split('/').at(-1) ?? ''

  return {
    id: String(one.id ?? ''),
    workflow: cleanLine(one.name || names[file] || file.replace(/\.ya?ml$/, '')) || '?',
    status: statusOfActions(one.status, one.conclusion),
    event: one.event ?? '',
    branch: one.head_branch ?? '',
    sha: one.head_sha ?? '',
    actor: one.triggering_actor?.login ?? one.trigger_actor?.login ?? one.actor?.login ?? '',
    createdAt: dateOf(one.created_at),
    startedAt: dateOf(one.run_started_at ?? one.started_at),
    updatedAt: dateOf(one.completed_at) || dateOf(one.updated_at),
    url: one.html_url ?? '',
    attempt: one.run_attempt ?? 1,
    earlier: 0,
  }
}

type ViewJob = { databaseId?: number; name?: string; status?: string; conclusion?: string; startedAt?: string; completedAt?: string; url?: string }
type ViewRun = {
  attempt?: number
  conclusion?: string
  createdAt?: string
  databaseId?: number
  event?: string
  headBranch?: string
  headSha?: string
  jobs?: ViewJob[]
  startedAt?: string
  status?: string
  updatedAt?: string
  url?: string
  workflowName?: string
  name?: string
}
const runOfView = (one: ViewRun): CiRun => ({
  id: String(one.databaseId ?? ''),
  workflow: cleanLine(one.workflowName || one.name || '') || '?',
  status: statusOfActions(one.status, one.conclusion),
  event: one.event ?? '',
  branch: one.headBranch ?? '',
  sha: one.headSha ?? '',
  actor: '',
  createdAt: dateOf(one.createdAt),
  startedAt: dateOf(one.startedAt),
  updatedAt: dateOf(one.updatedAt),
  url: one.url ?? '',
  attempt: one.attempt ?? 1,
  earlier: 0,
})
const jobOfView = (one: ViewJob): CiJob => ({
  id: String(one.databaseId ?? ''),
  name: cleanLine(one.name ?? '') || '?',
  status: statusOfActions(one.status, one.conclusion),
  startedAt: dateOf(one.startedAt),
  completedAt: dateOf(one.completedAt),
  url: one.url ?? '',
})

const VIEW = 'attempt,conclusion,createdAt,databaseId,event,headBranch,headSha,jobs,name,startedAt,status,updatedAt,url,workflowName'
const LIST = VIEW.replace('jobs,', '')

export type ApiArtifact = { id?: number; name?: string; size_in_bytes?: number; expired?: boolean }
export const artifactOfApi = (one: ApiArtifact) => ({ id: String(one.id ?? ''), name: one.name ?? '?', size: one.size_in_bytes ?? 0, isExpired: one.expired === true })

export const githubCi = (host: Host, cwd: string, { repo }: Forge): CiOps => {
  const gh = (args: readonly string[], timeoutMs = CALL_MS) => host.process.run(['gh', ...args], cwd, timeoutMs)
  const at = ['-R', repo]
  const list = async <T>(args: readonly string[]): Promise<CiGot<T[]>> => {
    const ran = await gh(args)
    // Sem nenhum workflow, o gh não escreve nada, nem `[]`.
    const listed = ran.exitCode === 0 && ran.stdout.trim() === '' ? [] : listIn<T>(ran)

    return listed !== undefined ? ok(listed) : ran.exitCode === 0 ? failed(`gh ${args[0]} ${args[1]}: resposta inesperada`) : failureOf(ran, 'gh')
  }
  const read = async <T>(args: readonly string[]): Promise<CiGot<T>> => {
    const ran = await gh(args)
    const told = objectIn<T>(ran)

    return told !== undefined ? ok(told) : ran.exitCode === 0 ? failed(`gh ${args[0]}: resposta inesperada`) : failureOf(ran, 'gh')
  }
  const view = (id: string) => read<ViewRun>(['run', 'view', id, ...at, '--json', VIEW])
  const write = async (args: readonly string[], said: string, runId = '', timeoutMs = CALL_MS): Promise<CiDone> => {
    const ran = await gh(args, timeoutMs)

    return ran.exitCode === 0 ? done(said, runId) : failureOf(ran, 'gh')
  }
  const workflows = async (): Promise<CiGot<CiWorkflow[]>> => {
    const got = await list<{ id?: number; name?: string; path?: string; state?: string }>(['workflow', 'list', ...at, '--all', '--json', 'id,name,path,state'])

    return got.kind !== 'ok'
      ? got
      : ok(got.value.map(one => ({ id: String(one.id ?? ''), name: cleanLine(one.name ?? '') || '?', path: one.path ?? '', isEnabled: one.state === 'active' })))
  }

  return {
    missing: () => CI_MISSING.github,
    listRuns: async sha => {
      const got = await read<{ workflow_runs?: ApiRun[] }>(['api', `repos/${repo}/actions/runs?head_sha=${sha}&per_page=100`])
      if (got.kind !== 'ok') return got
      const runs = (got.value.workflow_runs ?? []).map(one => runOfApi(one))
      if (runs.length > 0) return ok({ runs, hasCi: true })
      const all = await workflows()

      return all.kind === 'ok' ? ok({ runs, hasCi: all.value.length > 0 }) : all
    },
    viewRun: async id => {
      const got = await view(id)

      return got.kind === 'ok' ? ok(runOfView(got.value)) : got
    },
    jobs: async run => {
      const got = await view(run.id)

      return got.kind === 'ok' ? ok(inCiOrder((got.value.jobs ?? []).map(jobOfView), job => job.name)) : got
    },
    log: async job => {
      const ran = await gh(['run', 'view', '--job', job.id, ...at, '--log'], LOG_MS)

      return logOf(ran, ran.exitCode === 0, 'gh')
    },
    rerun: (run, onlyFailed) =>
      write(['run', 'rerun', run.id, ...at, ...(onlyFailed ? ['--failed'] : [])], onlyFailed ? 'os jobs que falharam rodam de novo' : 'o run roda de novo', run.id),
    cancel: run => write(['run', 'cancel', run.id, ...at], 'cancelamento pedido', run.id),
    workflows,
    dispatch: async (workflow, ref, inputs) => {
      const ran = await gh(['workflow', 'run', workflow.id, ...at, '--ref', ref, ...inputs.flatMap(([name, value]) => ['-f', `${name}=${value}`])])

      // O gh escreve o endereço do run novo.
      return ran.exitCode === 0 ? done(`${workflow.name} disparado em ${ref}`, /\/actions\/runs\/(\d+)\s*$/.exec(ran.stdout.trim())?.[1] ?? '') : failureOf(ran, 'gh')
    },
    history: async workflow => {
      const got = await list<ViewRun>(['run', 'list', ...at, '-w', workflow.id, '-L', String(HISTORY_RUNS), '--json', LIST])

      return got.kind === 'ok' ? ok(got.value.map(runOfView)) : got
    },
    artifacts: async run => {
      const got = await read<{ artifacts?: ApiArtifact[] }>(['api', `repos/${repo}/actions/runs/${run.id}/artifacts?per_page=100`])

      return got.kind === 'ok' ? ok((got.value.artifacts ?? []).map(artifactOfApi)) : got
    },
    download: (run, artifact, dest) => write(['run', 'download', run.id, ...at, '-n', artifact.name, '-D', dest], dest, '', DOWNLOAD_MS),
    setWorkflow: (workflow, isOn) => write(['workflow', isOn ? 'enable' : 'disable', workflow.id, ...at], `${workflow.name} ${isOn ? 'ligado' : 'desligado'}`),
    caches: async () => {
      const got = await list<{ id?: number; key?: string; sizeInBytes?: number; lastAccessedAt?: string }>([
        'cache', 'list', ...at, '--json', 'id,key,sizeInBytes,lastAccessedAt,ref', '--limit', '100',
      ])

      return got.kind === 'ok'
        ? ok(got.value.map(one => ({ id: String(one.id ?? ''), key: cleanLine(one.key ?? '') || '?', size: one.sizeInBytes ?? 0, lastUsed: dateOf(one.lastAccessedAt) })))
        : got
    },
    deleteCache: id => (id === 'all' ? write(['cache', 'delete', '--all', ...at], 'cache apagado') : write(['cache', 'delete', id, ...at], 'entrada apagada')),
  }
}
