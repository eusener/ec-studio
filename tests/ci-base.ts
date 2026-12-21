// tests/ci-base.ts: um repositório com upstream num provedor de mentira, e o painel na sub-aba CI.
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'

import { securityArgv } from '../src/forge/github-security.ts'
import { KINDS } from '../src/security/group.ts'
import { docked, later, workbench } from './base.ts'
import type { Given } from './base.ts'
import { answerOf, clis, json, recorded } from './forge-base.ts'
import type { Clis, Rule } from './forge-base.ts'
import { git, put } from './harness.tsx'
import { sandbox } from './git-repo.ts'

export type RunGiven = { id?: number; name: string; status?: string; conclusion?: string | null; at?: string }
const at = (minute: number) => `2026-12-20T22:${String(minute).padStart(2, '0')}:00Z`

/** Um run como a API do Actions o devolve. */
export const apiRun = (sha: string, { id = 100, name, status = 'completed', conclusion = 'success', at: made = at(30) }: RunGiven) => ({
  id, name, path: `.github/workflows/${name}.yml`, status, conclusion, event: 'push', head_branch: 'main', head_sha: sha,
  triggering_actor: { login: 'pessoa' }, created_at: made, run_started_at: made, updated_at: at(31), html_url: `https://github.com/acme/app/actions/runs/${id}`, run_attempt: 1,
})
export const passed = (name: string, id: number): RunGiven => ({ id, name })
export const failed = (name: string, id: number): RunGiven => ({ id, name, conclusion: 'failure' })
export const running = (name: string, id: number): RunGiven => ({ id, name, status: 'in_progress', conclusion: null })

export const runsRule = (sha: string, runs: readonly RunGiven[]): Rule => [
  `gh api repos/acme/app/actions/runs?head_sha=${sha}&per_page=100`, json({ total_count: runs.length, workflow_runs: runs.map(run => apiRun(sha, run)) }),
]
const VIEW = 'attempt,conclusion,createdAt,databaseId,event,headBranch,headSha,jobs,name,startedAt,status,updatedAt,url,workflowName'
const LIST = VIEW.replace('jobs,', '')
type JobGiven = { id: number; name: string; status?: string; conclusion?: string }
export const viewRule = (sha: string, run: RunGiven, jobs: readonly JobGiven[] = []): Rule => [
  `gh run view ${run.id} -R acme/app --json ${VIEW}`,
  json({
    attempt: 1, conclusion: run.conclusion ?? (run.status === undefined ? 'success' : ''), createdAt: at(30), databaseId: run.id, event: 'push', headBranch: 'main', headSha: sha, name: run.name, workflowName: run.name,
    startedAt: at(30), updatedAt: at(31), status: run.status ?? 'completed', url: `https://github.com/acme/app/actions/runs/${run.id}`,
    jobs: jobs.map(job => ({
      databaseId: job.id, name: job.name, status: job.status ?? 'completed', conclusion: job.conclusion ?? 'success', startedAt: at(30), completedAt: at(31), url: `https://github.com/acme/app/actions/runs/${run.id}/job/${job.id}`,
    })),
  }),
]
export const E2E = { id: 108, name: 'e2e', conclusion: 'failure' }
export const UNIT = { id: 109, name: 'unit' }
export const logRule = (job: number, lines: readonly string[], more: object = {}): Rule => [
  `gh run view --job ${job} -R acme/app --log`, { stdout: lines.map(line => `e2e\te2e\t2026-12-20T22:35:47.0000000Z ${line}\n`).join(''), ...more },
]
export const FLOWS = [['105', 'deploy'], ['118', 'lint'], ['123', 'nightly'], ['106', 'test']] as const
export const flowsRule = (off: readonly string[] = [], more: object = {}): Rule => [
  'gh workflow list -R acme/app --all --json id,name,path,state',
  { ...json(FLOWS.map(([id, name]) => ({ id: Number(id), name, path: `.github/workflows/${name}.yml`, state: off.includes(name) ? 'disabled_manually' : 'active' }))), ...more },
]
export const historyRule = (id: string, sha: string, count: number): Rule => [
  `gh run list -R acme/app -w ${id} -L 20 --json ${LIST}`,
  json(Array.from({ length: count }, (_, index) => ({
    attempt: 1, conclusion: index === 0 ? 'failure' : 'success', createdAt: at(59 - index), databaseId: 900 - index, event: 'push', headBranch: `b${index}`, headSha: sha, name: 'test', workflowName: 'test', startedAt: at(20), status: 'completed', updatedAt: at(21), url: '',
  }))),
]
/** Os alertas de segurança, que a aba Git lê ao abrir: aqui, nenhum. */
const NO_ALERTS: readonly Rule[] = KINDS.map(kind => [securityArgv('acme/app', kind), {}])
const isAlerts = (argv: readonly string[]): boolean => argv.some(word => word.includes('/alerts?'))
const SET_DEFAULT: Rule = ['gh repo set-default --view', { stderr: 'X No default remote repository has been set.\n' }]

const WORKFLOWS = {
  '.github/workflows/deploy.yml': [
    'name: deploy', 'on:', '  workflow_dispatch:', '    inputs:', '      ambiente:', '        description: onde publicar', '        type: choice', '        options: [staging, prod]', '        default: staging',
    '      confirmar:', '        type: boolean', '        default: false', 'jobs: {}', '',
  ].join('\n'),
  '.github/workflows/nightly.yml': 'on:\n  workflow_dispatch: &x\n    inputs:\n      a: *y\njobs: {}\n',
  '.github/workflows/test.yml': 'on: [push]\njobs: {}\n',
  '.github/workflows/lint.yml': 'on: [push]\njobs: {}\n',
}

/** Liga `main` a um upstream no provedor, sem rede: o push vai para um repositório local. */
export const upstream = (dir: string, url = 'https://github.com/acme/app.git'): void => {
  const bare = join(mkdtempSync(join(sandbox, 'remoto-')), 'app.git')
  git(dir, 'init', '-q', '--bare', bare)
  git(dir, 'remote', 'add', 'origin', url)
  git(dir, 'remote', 'set-url', '--push', 'origin', bare)
  git(dir, 'push', '-q', '-u', 'origin', 'main')
}
export const headOf = (dir: string): string => String(git(dir, 'rev-parse', 'HEAD')).trim()

type Opened = Omit<Partial<Given>, 'prepare'> & {
  rules?: (sha: string) => readonly Rule[]
  url?: string
  missing?: readonly string[]
  workflows?: Readonly<Record<string, string>>
  /** Antes e depois de ligar o upstream. */
  before?: (dir: string) => void
  after?: (dir: string) => void
  isWide?: boolean
  hasUpstream?: boolean
  /** Sem ela, fica na sub-aba Status. */
  ready?: RegExp | undefined
}
/** Abre a aba Git, e nela a sub-aba CI quando há `ready`. */
export const onCi = async (given: Opened = {}) => {
  const { rules = () => [], url, missing, workflows = WORKFLOWS, before, after, isWide = false, hasUpstream = true, ready = 'ready' in given ? given.ready : /commit [0-9a-f]{7}/, ...more } = given
  const all = clis([], missing)
  /** As chamadas do CI: as dos alertas ficam de fora. */
  const calls = () => all.calls().filter(({ argv }) => !isAlerts(argv))
  const cli: Clis = { answer: all.answer, calls, count: start => calls().filter(({ argv }) => argv.join(' ').startsWith(start)).length }
  let sha = ''
  const answer = (now: readonly Rule[]) => all.answer([SET_DEFAULT, ...NO_ALERTS, ...now])
  const { s, dir } = await (isWide ? workbench : docked)({
    height: 60,
    ...more,
    prepare: made => {
      put(made, workflows)
      git(made, 'add', '-A')
      git(made, 'commit', '-qm', 'workflows')
      before?.(made)
      if (hasUpstream) upstream(made, url)
      sha = headOf(made)
      after?.(made)
      answer(rules(sha))
    },
  })
  await s.key('3')
  await s.until(/Em stage/)
  if (ready !== undefined) {
    await s.key(']')
    await s.until(ready)
  }

  return { s, dir, cli, sha, answer }
}
/** Um run `test` que falhou, com os jobs dele, e `lint`, que passou. */
export const FAILED = (sha: string): Rule[] => [runsRule(sha, [passed('lint', 117), failed('test', 100)]), viewRule(sha, failed('test', 100), [UNIT, E2E]), viewRule(sha, passed('lint', 117), [{ id: 200, name: 'lint' }])]

export { answerOf, later, recorded }
