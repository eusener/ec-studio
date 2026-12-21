// forge/ci-types.ts: o CI como os três provedores o respondem. O que um não tem, ou o CLI dele não
// alcança, volta como `unsupported`, com o motivo que a tecla mostra.
import type { Failure } from './types.ts'

export type CiStatus = 'failed' | 'running' | 'queued' | 'cancelled' | 'skipped' | 'passed'

/** Um run de um workflow; no GitLab, uma pipeline. */
export type CiRun = {
  /** Como o provedor o chama; no Forgejo, o número do run. */
  id: string
  workflow: string
  status: CiStatus
  event: string
  branch: string
  sha: string
  actor: string
  createdAt: string
  startedAt: string
  /** Quando terminou, ou a última novidade enquanto roda. */
  updatedAt: string
  url: string
  attempt: number
  /** Os runs do mesmo workflow no mesmo commit antes deste. */
  earlier: number
}
export type CiJob = { id: string; name: string; status: CiStatus; startedAt: string; completedAt: string; url: string }
/** `id` é o que o CLI recebe: um número no GitHub, o nome do arquivo no Gitea. */
export type CiWorkflow = { id: string; name: string; path: string; isEnabled: boolean }
export type CiArtifact = { id: string; name: string; size: number; isExpired: boolean }
export type CiCache = { id: string; key: string; size: number; lastUsed: string }
export type CiLog = {
  text: string
  /** Passou do teto: o texto é só o começo. */
  isCut: boolean
}

/** Por que o CI não pode ser lido. */
export type CiFailure = Exclude<Failure, 'disabled'> | 'no-ci' | 'no-api'

/** O que uma tecla faz e um provedor pode não ter. */
export type CiOp = 'log' | 'rerun' | 'rerun-failed' | 'cancel' | 'dispatch' | 'history' | 'artifacts' | 'workflows' | 'cache'
export type Missing = Readonly<Partial<Record<CiOp, string>>>

export type Unsupported = { kind: 'unsupported'; why: string }
export type CiFailed = { kind: 'failed'; failure: CiFailure; error: string }
export type CiGot<T> = { kind: 'ok'; value: T } | CiFailed | Unsupported
/** Uma escrita que deu certo: o que dizer, e o id do run novo, quando há. */
export type CiDone = { kind: 'done'; said: string; runId: string } | CiFailed | Unsupported

export type CiOps = {
  /** Os runs de um commit, e se o repositório tem algum CI. */
  listRuns: (sha: string) => Promise<CiGot<{ runs: CiRun[]; hasCi: boolean }>>
  viewRun: (id: string) => Promise<CiGot<CiRun>>
  jobs: (run: CiRun) => Promise<CiGot<CiJob[]>>
  log: (job: CiJob) => Promise<CiGot<CiLog>>
  rerun: (run: CiRun, onlyFailed: boolean) => Promise<CiDone>
  cancel: (run: CiRun) => Promise<CiDone>
  workflows: () => Promise<CiGot<CiWorkflow[]>>
  dispatch: (workflow: CiWorkflow, ref: string, inputs: readonly (readonly [string, string])[]) => Promise<CiDone>
  history: (workflow: CiWorkflow) => Promise<CiGot<CiRun[]>>
  artifacts: (run: CiRun) => Promise<CiGot<CiArtifact[]>>
  /** Baixa para `dest`, uma pasta vazia que já existe. */
  download: (run: CiRun, artifact: CiArtifact, dest: string) => Promise<CiDone>
  setWorkflow: (workflow: CiWorkflow, isOn: boolean) => Promise<CiDone>
  /** As entradas; `null` quando o provedor só apaga todas de uma vez. */
  caches: () => Promise<CiGot<CiCache[] | null>>
  deleteCache: (id: string | 'all') => Promise<CiDone>
  /** O que falta neste provedor; no Gitea, vale depois de uma leitura. */
  missing: () => Missing
}

export const ok = <T>(value: T): CiGot<T> => ({ kind: 'ok', value })
export const failed = (error: string, failure: CiFailure = 'failed'): CiFailed => ({ kind: 'failed', failure, error })
export const unsupported = (why: string): Unsupported => ({ kind: 'unsupported', why })
export const done = (said: string, runId = ''): CiDone => ({ kind: 'done', said, runId })
