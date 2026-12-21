// forge/gitlab-ci.ts: o CI do GitLab, pelo `glab` e o `api` dele. Aqui um run é uma pipeline, e um
// projeto só tem uma: não há workflows para escolher, ligar ou desligar.
import type { Host } from '../host.ts'
import { CI_MISSING, DOWNLOAD_MS, HISTORY_RUNS, LOG_MS, dateOf, failureOf, folderName, inCiOrder, logOf, statusOfGitlab } from './ci.ts'
import { done, failed, ok, unsupported } from './ci-types.ts'
import type { CiGot, CiOps, CiRun, CiWorkflow } from './ci-types.ts'
import { CALL_MS, cleanLine, listIn, objectIn } from './common.ts'
import type { Forge } from './types.ts'

type Job = {
  id?: number
  name?: string
  status?: string
  started_at?: string | null
  finished_at?: string | null
  web_url?: string
  artifacts_file?: { filename?: string; size?: number } | null
}
type Pipeline = {
  id?: number
  name?: string | null
  status?: string
  source?: string
  ref?: string
  sha?: string
  user?: { username?: string } | null
  created_at?: string
  started_at?: string | null
  updated_at?: string
  finished_at?: string | null
  web_url?: string
  jobs?: Job[]
}

/** O único "workflow" de um projeto do GitLab. */
export const PIPELINE: CiWorkflow = { id: 'pipeline', name: 'pipeline', path: '.gitlab-ci.yml', isEnabled: true }

const runOf = (one: Pipeline): CiRun => ({
  id: String(one.id ?? ''),
  workflow: cleanLine(one.name ?? '') || PIPELINE.name,
  status: statusOfGitlab(one.status),
  event: one.source ?? '',
  branch: one.ref ?? '',
  sha: one.sha ?? '',
  actor: one.user?.username ?? '',
  createdAt: dateOf(one.created_at),
  startedAt: dateOf(one.started_at),
  updatedAt: dateOf(one.finished_at) || dateOf(one.updated_at),
  url: one.web_url ?? '',
  attempt: 1,
  earlier: 0,
})

/** O nome de uma variável como o GitLab o aceita. */
export const VARIABLE = /^[A-Za-z_][A-Za-z0-9_]*$/

export const gitlabCi = (host: Host, cwd: string, forge: Forge): CiOps => {
  const at = ['-R', `${forge.host}/${forge.repo}`]
  const project = `projects/${encodeURIComponent(forge.repo)}`
  const glab = (args: readonly string[], timeoutMs = CALL_MS) => host.process.run(['glab', ...args], cwd, timeoutMs)
  const api = (args: readonly string[], timeoutMs = CALL_MS) => glab(['api', '--hostname', forge.host, ...args], timeoutMs)
  const read = async <T>(ran: Awaited<ReturnType<typeof glab>>): Promise<CiGot<T>> => {
    const told = objectIn<T>(ran)

    return told !== undefined ? ok(told) : ran.exitCode === 0 ? failed('glab: resposta inesperada') : failureOf(ran, 'glab')
  }
  const view = async (id: string) => read<Pipeline>(await glab(['ci', 'get', ...at, '-p', id, '-F', 'json']))
  const list = async (args: readonly string[]): Promise<CiGot<CiRun[]>> => {
    const ran = await glab(['ci', 'list', ...at, ...args, '-F', 'json'])
    const listed = listIn<Pipeline>(ran)

    return listed !== undefined ? ok(listed.map(runOf)) : ran.exitCode === 0 ? failed('glab ci list: resposta inesperada') : failureOf(ran, 'glab')
  }
  /** Se o projeto tem o arquivo de CI no branch padrão. */
  const hasCi = async (): Promise<CiGot<boolean>> => {
    const told = await read<{ ci_config_path?: string | null; default_branch?: string }>(await api([project]))
    if (told.kind !== 'ok') return told
    const path = told.value.ci_config_path || PIPELINE.path
    // Uma configuração de outro projeto, ou numa URL, não é conferida: vale como presente.
    if (path.includes('@') || /^https?:/.test(path)) return ok(true)
    const file = await api([`${project}/repository/files/${encodeURIComponent(path)}?ref=${encodeURIComponent(told.value.default_branch ?? 'main')}`])

    return file.exitCode === 0 ? ok(true) : /\b404\b/.test(`${file.stderr}\n${file.stdout}`) ? ok(false) : failureOf(file, 'glab')
  }

  return {
    missing: () => CI_MISSING.gitlab,
    listRuns: async sha => {
      const listed = await list(['--sha', sha, '-P', '100'])
      if (listed.kind !== 'ok') return listed
      const newest = listed.value.toSorted((one, other) => other.createdAt.localeCompare(one.createdAt) || Number(other.id) - Number(one.id))[0]
      if (newest === undefined) {
        const has = await hasCi()

        return has.kind === 'ok' ? ok({ runs: [], hasCi: has.value }) : has
      }
      // A lista não diz quem a criou nem quando começou: a mais nova, lida inteira, diz.
      const whole = await view(newest.id)

      return ok({ runs: listed.value.map(one => (one.id === newest.id && whole.kind === 'ok' ? runOf(whole.value) : one)), hasCi: true })
    },
    viewRun: async id => {
      const got = await view(id)

      return got.kind === 'ok' ? ok(runOf(got.value)) : got
    },
    jobs: async run => {
      const got = await view(run.id)
      if (got.kind !== 'ok') return got

      return ok(inCiOrder(
        (got.value.jobs ?? []).map(job => ({
          id: String(job.id ?? ''), name: cleanLine(job.name ?? '') || '?', status: statusOfGitlab(job.status), startedAt: dateOf(job.started_at), completedAt: dateOf(job.finished_at), url: job.web_url ?? '',
        })),
        job => job.name,
      ))
    },
    log: async job => {
      const ran = await api([`${project}/jobs/${job.id}/trace`], LOG_MS)

      return logOf(ran, ran.exitCode === 0, 'glab')
    },
    rerun: async (run, onlyFailed) => {
      if (onlyFailed) {
        const ran = await api(['-X', 'POST', `${project}/pipelines/${run.id}/retry`])

        return ran.exitCode === 0 ? done('os jobs que falharam rodam de novo', run.id) : failureOf(ran, 'glab')
      }
      // Uma pipeline nova sai de um branch, não de um commit: só serve enquanto ele ainda está nesse commit.
      const head = await read<{ commit?: { id?: string } }>(await api([`${project}/repository/branches/${encodeURIComponent(run.branch)}`]))
      if (head.kind !== 'ok') return head
      const now = head.value.commit?.id ?? ''
      if (now !== run.sha) return failed(`${run.branch} já está em ${now.slice(0, 7)}: a pipeline nova não seria do commit ${run.sha.slice(0, 7)}`)
      const ran = await glab(['ci', 'run', ...at, '-b', run.branch])

      return ran.exitCode === 0 ? done('pipeline nova', /\bid:\s*(\d+)/.exec(ran.stdout)?.[1] ?? '') : failureOf(ran, 'glab')
    },
    cancel: async run => {
      const ran = await glab(['ci', 'cancel', 'pipeline', run.id, ...at])

      return ran.exitCode === 0 ? done('cancelamento pedido', run.id) : failureOf(ran, 'glab')
    },
    workflows: async () => ok([PIPELINE]),
    dispatch: async (_, ref, inputs) => {
      const wrong = inputs.find(([name]) => !VARIABLE.test(name))
      if (wrong !== undefined) return failed(`nome inválido: ${wrong[0]} (letras, números e _, sem começar por número)`)
      // O `glab ci run --variables` corta o valor nas vírgulas: pela API elas vão num JSON, num argumento só.
      const given = inputs.map(([key, value]) => ({ key, value }))
      const told = await read<{ id?: number }>(await api(['-X', 'POST', `${project}/pipeline`, '-f', `ref=${ref}`, ...(given.length > 0 ? ['-F', `variables=${JSON.stringify(given)}`] : [])]))

      return told.kind === 'ok' ? done(`pipeline disparada em ${ref}`, String(told.value.id ?? '')) : told
    },
    history: () => list(['-P', String(HISTORY_RUNS)]),
    // Cada job que guardou arquivos é um artefato, com o id do job.
    artifacts: async run => {
      const got = await view(run.id)

      return got.kind !== 'ok'
        ? got
        : ok((got.value.jobs ?? []).filter(job => (job.artifacts_file?.filename ?? '') !== '').map(job => ({
            id: String(job.id ?? ''), name: job.name ?? '?', size: job.artifacts_file?.size ?? 0, isExpired: false,
          })))
    },
    // O `glab api` escreve o arquivo na saída: o shell só a leva ao disco, com cada valor como argumento.
    download: async (_, artifact, dest) => {
      const ran = await host.process.run(
        ['sh', '-c', 'exec glab api --hostname "$1" "$2" > "$3"', 'sh', forge.host, `${project}/jobs/${artifact.id}/artifacts`, `${dest}/${folderName(artifact.name) || 'artefato'}.zip`],
        cwd, DOWNLOAD_MS,
      )

      return ran.exitCode === 0 ? done(dest) : failureOf(ran, 'glab')
    },
    setWorkflow: async () => unsupported(CI_MISSING.gitlab.workflows),
    caches: async () => ok(null),
    deleteCache: async id => {
      if (id !== 'all') return unsupported('o GitLab só limpa todo o cache de runners do projeto')
      const about = await read<{ id?: number }>(await api([project]))
      if (about.kind !== 'ok') return about
      const told = await read<{ data?: { runnerCacheClear?: { errors?: string[] } } }>(
        await api(['graphql', '-f', `query=mutation { runnerCacheClear(input: {projectId: "gid://gitlab/Project/${about.value.id}"}) { errors } }`]),
      )
      if (told.kind !== 'ok') return told
      const errors = told.value.data?.runnerCacheClear?.errors
      if (errors === undefined) return failed('glab api graphql: resposta inesperada')

      return errors.length > 0 ? failed(errors[0] ?? '') : done('cache de runners do projeto limpo; o GitLab não lista as entradas')
    },
  }
}
