// forge/gitea-ci.ts: o CI do Gitea e do Forgejo, todo por `tea api -i`, que só funciona dentro do clone.
// O Gitea imita a API do Actions. O Forgejo só tem a lista de jobs e o disparo: ele se revela num 404
// sem corpo na rota dos runs, e isso vale para o host até o fim da sessão.
import type { Ran } from '../exec.ts'
import { gitIn } from '../git/commands.ts'
import type { Host } from '../host.ts'
import { parseJson } from '../spec/parse.ts'
import { CI_MISSING, DOWNLOAD_MS, HISTORY_RUNS, LOG_MS, NO_API_CI, dateOf, failureOf, folderName, inCiOrder, isDone, logOf, statusOfActions, statusOfForgejo } from './ci.ts'
import { done, failed, ok, unsupported } from './ci-types.ts'
import type { CiDone, CiFailed, CiGot, CiOps, CiRun, CiStatus, CiWorkflow, Unsupported } from './ci-types.ts'
import { CALL_MS, cleanLine, statusOf } from './common.ts'
import { isMissingCommand } from './gitea.ts'
import { artifactOfApi, runOfApi } from './github-ci.ts'
import type { ApiArtifact, ApiRun } from './github-ci.ts'
import type { Forge } from './types.ts'

/** Os hosts em que já se sabe quem responde. */
const forgejos = new WeakMap<Host, Map<string, boolean>>()

/** Um job do Forgejo; `run_number` diz de que run ele é. */
type Task = {
  id?: number
  name?: string
  head_branch?: string
  head_sha?: string
  run_number?: number
  event?: string
  status?: string
  workflow_id?: string
  url?: string
  created_at?: string
  updated_at?: string
  run_started_at?: string
}
/** Com algum job em andamento, o run está em andamento; senão, vale o pior resultado. */
const WORST: readonly CiStatus[] = ['running', 'queued', 'failed', 'cancelled', 'passed', 'skipped']

const runOfTasks = (tasks: readonly Task[]): CiRun => {
  const [first = {}] = tasks
  const states = tasks.map(task => statusOfForgejo(task.status))
  const dates = (pick: (task: Task) => string | undefined) => tasks.map(task => dateOf(pick(task))).filter(Boolean).sort()

  return {
    id: String(first.run_number ?? ''),
    workflow: cleanLine((first.workflow_id ?? '').replace(/\.ya?ml$/, '')) || '?',
    status: WORST.find(one => states.includes(one)) ?? 'queued',
    event: first.event ?? '',
    branch: first.head_branch ?? '',
    sha: first.head_sha ?? '',
    actor: '',
    createdAt: dates(task => task.created_at)[0] ?? '',
    startedAt: dates(task => task.run_started_at)[0] ?? '',
    updatedAt: dates(task => task.updated_at).at(-1) ?? '',
    url: first.url ?? '',
    attempt: 1,
    earlier: 0,
  }
}
/** Os runs, do mais novo ao mais antigo. */
const runsOfTasks = (tasks: readonly Task[]): CiRun[] =>
  [...Map.groupBy(tasks, task => task.run_number ?? 0)].sort(([one], [other]) => other - one).map(([, group]) => runOfTasks(group))

type ApiJob = { id?: number; name?: string; status?: string; conclusion?: string | null; started_at?: string; completed_at?: string; html_url?: string }
type ApiWorkflow = { id?: string; name?: string; path?: string; state?: string }
type Answer = { isOk: true; ran: Ran; json: unknown } | { isOk: false; ran: Ran; isNoRoute: boolean }

export const giteaCi = (host: Host, cwd: string, forge: Forge): CiOps => {
  const known = forgejos.get(host) ?? new Map<string, boolean>()
  forgejos.set(host, known)
  const base = `repos/${forge.repo}/actions`
  const call = async (path: string, on: { method?: string; body?: unknown; out?: string; timeoutMs?: number } = {}): Promise<Answer> => {
    const ran = await host.process.run(
      [
        'tea', 'api', '-l', forge.login, '-i',
        ...(on.method === undefined ? [] : ['-X', on.method]),
        ...(on.out === undefined ? [] : ['-o', on.out]),
        `${base}${path}`,
        ...(on.body === undefined ? [] : ['-d', JSON.stringify(on.body)]),
      ],
      cwd, on.timeoutMs ?? CALL_MS,
    )
    const status = statusOf(ran)
    if (ran.exitCode === 0 && status >= 200 && status <= 299) return { isOk: true, ran, json: parseJson(ran.stdout) }

    return { isOk: false, ran, isNoRoute: status === 404 && ran.stdout.trim().startsWith('404 page not found') }
  }
  const fail = ({ ran }: { ran: Ran }): CiFailed => (isMissingCommand(ran) ? failed(NO_API_CI, 'no-api') : failureOf(ran, 'tea'))
  const read = async <T>(path: string): Promise<CiGot<T>> => {
    const got = await call(path)
    if (!got.isOk) return fail(got)

    return typeof got.json === 'object' && got.json !== null ? ok(got.json as T) : failed('tea api: resposta inesperada')
  }
  const isForgejo = async (): Promise<boolean> => {
    const told = known.get(forge.host)
    if (told !== undefined) return told
    const got = await call('/runs?limit=1')
    if (got.isOk || got.isNoRoute) known.set(forge.host, !got.isOk)

    return !got.isOk && got.isNoRoute
  }
  const tasks = async (): Promise<CiGot<Task[]>> => {
    const got = await read<{ workflow_runs?: Task[] | null }>('/tasks?limit=50')

    return got.kind === 'ok' ? ok(got.value.workflow_runs ?? []) : got
  }
  const listed = async (): Promise<CiGot<ApiWorkflow[]>> => {
    const got = await read<{ workflows?: ApiWorkflow[] | null }>('/workflows')

    return got.kind === 'ok' ? ok(got.value.workflows ?? []) : got
  }
  const names = async (): Promise<Record<string, string>> => {
    const got = await listed()

    return got.kind === 'ok' ? Object.fromEntries(got.value.map(one => [one.id ?? '', one.name ?? ''])) : {}
  }
  /** No Forgejo, os arquivos da primeira das pastas dele que o upstream tem. */
  const workflowFiles = async (): Promise<CiWorkflow[]> => {
    for (const dir of ['.forgejo/workflows', '.gitea/workflows', '.github/workflows']) {
      const ran = await gitIn(host, cwd)(['ls-tree', '--full-tree', '--name-only', '@{upstream}', `${dir}/`])
      const files = ran.exitCode === 0 ? ran.stdout.split('\n').filter(one => /\.ya?ml$/.test(one)) : []
      if (files.length === 0) continue

      return files.map(path => {
        const id = path.split('/').at(-1) ?? path

        return { id, name: id.replace(/\.ya?ml$/, ''), path, isEnabled: true }
      })
    }

    return []
  }
  /** Uma escrita que só o Gitea tem. */
  const write = async (why: string, path: string, method: string, said: string, runId = ''): Promise<CiDone> => {
    if (await isForgejo()) return unsupported(why)
    const got = await call(path, { method })

    return got.isOk ? done(said, runId) : fail(got)
  }
  const lacks = CI_MISSING.forgejo
  const noCache = async (): Promise<Unsupported> => unsupported((await isForgejo()) ? lacks.cache : CI_MISSING.gitea.cache)

  return {
    missing: () => (known.get(forge.host) === true ? lacks : CI_MISSING.gitea),
    listRuns: async sha => {
      const got = known.get(forge.host) === true ? undefined : await call(`/runs?head_sha=${sha}&limit=50`)
      if (got !== undefined && (got.isOk || got.isNoRoute)) known.set(forge.host, !got.isOk)
      if (got === undefined || (!got.isOk && got.isNoRoute)) {
        const all = await tasks()
        if (all.kind !== 'ok') return all

        return ok({ runs: runsOfTasks(all.value.filter(task => task.head_sha === sha)), hasCi: all.value.length > 0 || (await workflowFiles()).length > 0 })
      }
      if (!got.isOk) return fail(got)
      const runs = (got.json as { workflow_runs?: ApiRun[] | null } | undefined)?.workflow_runs
      if (runs === undefined) return failed('tea api: resposta inesperada')
      const named = await names()

      return ok({ runs: (runs ?? []).map(one => runOfApi(one, named)), hasCi: (runs ?? []).length > 0 || Object.keys(named).length > 0 })
    },
    viewRun: async id => {
      if (await isForgejo()) {
        const all = await tasks()
        const mine = all.kind === 'ok' ? all.value.filter(task => String(task.run_number) === id) : []

        // A lista só traz os últimos 50 jobs: um run fora dela não quer dizer que ele sumiu.
        return all.kind !== 'ok' ? all : mine.length === 0 ? failed(`o run ${id} não está entre os últimos jobs`) : ok(runOfTasks(mine))
      }
      const got = await read<ApiRun>(`/runs/${id}`)

      return got.kind === 'ok' ? ok(runOfApi(got.value, await names())) : got
    },
    jobs: async run => {
      if (await isForgejo()) {
        const all = await tasks()
        if (all.kind !== 'ok') return all

        return ok(inCiOrder(
          all.value.filter(task => String(task.run_number) === run.id).map(task => {
            const status = statusOfForgejo(task.status)

            return { id: String(task.id ?? ''), name: cleanLine(task.name ?? '') || '?', status, startedAt: dateOf(task.run_started_at), completedAt: isDone(status) ? dateOf(task.updated_at) : '', url: task.url ?? '' }
          }),
          job => job.name,
        ))
      }
      const got = await read<{ jobs?: ApiJob[] | null }>(`/runs/${run.id}/jobs`)
      if (got.kind !== 'ok') return got

      return ok(inCiOrder(
        (got.value.jobs ?? []).map(job => ({
          id: String(job.id ?? ''), name: cleanLine(job.name ?? '') || '?', status: statusOfActions(job.status, job.conclusion), startedAt: dateOf(job.started_at), completedAt: dateOf(job.completed_at), url: job.html_url ?? '',
        })),
        job => job.name,
      ))
    },
    log: async job => {
      if (await isForgejo()) return unsupported(lacks.log)
      const got = await call(`/jobs/${job.id}/logs`, { timeoutMs: LOG_MS })

      return logOf(got.ran, got.isOk, 'tea')
    },
    rerun: (run, onlyFailed) =>
      write(lacks.rerun, `/runs/${run.id}/${onlyFailed ? 'rerun-failed-jobs' : 'rerun'}`, 'POST', onlyFailed ? 'os jobs que falharam rodam de novo' : 'o run roda de novo', run.id),
    cancel: run => write(lacks.cancel, `/runs/${run.id}/cancel`, 'POST', 'cancelamento pedido', run.id),
    workflows: async () => {
      if (await isForgejo()) return ok(await workflowFiles())
      const got = await listed()

      return got.kind === 'ok' ? ok(got.value.map(one => ({ id: one.id ?? '', name: cleanLine(one.name ?? '') || '?', path: one.path ?? '', isEnabled: one.state === 'active' }))) : got
    },
    // O Forgejo devolve o número do run quando se pede; o Gitea responde 204, sem ele.
    dispatch: async (workflow, ref, inputs) => {
      const body = { ref, inputs: Object.fromEntries(inputs), ...((await isForgejo()) ? { return_run_info: true } : {}) }
      const got = await call(`/workflows/${encodeURIComponent(workflow.id)}/dispatches`, { method: 'POST', body })

      return got.isOk ? done(`${workflow.name} disparado em ${ref}`, String((got.json as { run_number?: number } | undefined)?.run_number ?? '')) : fail(got)
    },
    history: async workflow => {
      if (await isForgejo()) {
        const all = await tasks()

        return all.kind === 'ok' ? ok(runsOfTasks(all.value.filter(task => task.workflow_id === workflow.id)).slice(0, HISTORY_RUNS)) : all
      }
      const got = await read<{ workflow_runs?: ApiRun[] | null }>(`/workflows/${encodeURIComponent(workflow.id)}/runs?limit=${HISTORY_RUNS}`)

      return got.kind === 'ok' ? ok((got.value.workflow_runs ?? []).map(one => runOfApi(one, { [workflow.id]: workflow.name }))) : got
    },
    artifacts: async run => {
      if (await isForgejo()) return unsupported(lacks.artifacts)
      const got = await read<{ artifacts?: ApiArtifact[] | null }>(`/runs/${run.id}/artifacts`)

      return got.kind === 'ok' ? ok((got.value.artifacts ?? []).map(artifactOfApi)) : got
    },
    // O zip vai como veio.
    download: async (_, artifact, dest) => {
      if (await isForgejo()) return unsupported(lacks.artifacts)
      const got = await call(`/artifacts/${artifact.id}/zip`, { out: `${dest}/${folderName(artifact.name) || 'artefato'}.zip`, timeoutMs: DOWNLOAD_MS })

      return got.isOk ? done(dest) : fail(got)
    },
    setWorkflow: (workflow, isOn) =>
      write(lacks.workflows, `/workflows/${encodeURIComponent(workflow.id)}/${isOn ? 'enable' : 'disable'}`, 'PUT', `${workflow.name} ${isOn ? 'ligado' : 'desligado'}`),
    caches: noCache,
    deleteCache: noCache,
  }
}
