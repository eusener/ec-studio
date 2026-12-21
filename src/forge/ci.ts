// forge/ci.ts: o que o CI faz igual nos três provedores: os estados e a ordem deles, um run por
// workflow, datas, as linhas de um log, a causa de uma falha e o que falta em cada provedor.
import { MAX_OUTPUT, isMissing } from '../exec.ts'
import type { Ran } from '../exec.ts'
import { failed, ok } from './ci-types.ts'
import type { CiFailed, CiGot, CiLog, CiRun, CiStatus, Missing } from './ci-types.ts'
import { cleanText, errorOf, statusOf } from './common.ts'

/** A ordem da lista e dos jobs. */
export const CI_ORDER: readonly CiStatus[] = ['failed', 'running', 'queued', 'cancelled', 'skipped', 'passed']
export const LOG_LINES = 200
export const LOG_MS = 60_000
export const DOWNLOAD_MS = 600_000
export const HISTORY_RUNS = 20
export const LOG_LATE = `log não lido em ${LOG_MS / 1000} s`
export const LOG_CUT = `log cortado em ${MAX_OUTPUT / 1024 / 1024} MiB`

// ── O que falta em cada provedor ────────────────────────────────────────────

const ONLY_GITEA = (what: string): string => `o Forgejo não expõe ${what} pela API`
/** A tabela do README sai daqui: conferida com gh 2.x, glab 1.140, tea 0.16, Gitea 28.5 e Forgejo 11.0. */
export const CI_MISSING = {
  github: {},
  gitlab: { workflows: 'o GitLab não liga nem desliga workflows' },
  gitea: { cache: 'o Gitea não expõe o cache do CI pela API' },
  forgejo: {
    log: ONLY_GITEA('o log'),
    rerun: ONLY_GITEA('rodar de novo'),
    'rerun-failed': ONLY_GITEA('rodar de novo'),
    cancel: ONLY_GITEA('cancelar'),
    artifacts: ONLY_GITEA('os artefatos'),
    workflows: ONLY_GITEA('ligar e desligar workflows'),
    cache: ONLY_GITEA('o cache do CI'),
  },
} as const satisfies Record<string, Missing>
export const NO_API_CI = 'o tea desta versão não lê o CI: atualize o tea (0.16 ou mais novo)'

// ── Estados ─────────────────────────────────────────────────────────────────

const ENDS: Readonly<Record<string, CiStatus>> = {
  success: 'passed', neutral: 'passed', cancelled: 'cancelled', skipped: 'skipped', stale: 'skipped', failure: 'failed',
}
/** O estado e a conclusão do GitHub Actions, que o Gitea diz igual. Terminado sem uma conclusão conhecida, falhou. */
export const statusOfActions = (status = '', conclusion: string | null = ''): CiStatus => {
  const state = status.toLowerCase()
  if (state === 'in_progress' || state === 'running') return 'running'
  if (state === 'completed') return ENDS[(conclusion ?? '').toLowerCase()] ?? 'failed'

  return ENDS[state] ?? 'queued'
}
/** O estado de um job do Forgejo. */
export const statusOfForgejo = (status = ''): CiStatus => (status.toLowerCase() === 'running' ? 'running' : (ENDS[status.toLowerCase()] ?? 'queued'))

const GITLAB: Readonly<Record<string, CiStatus>> = {
  success: 'passed', failed: 'failed', running: 'running', canceled: 'cancelled', canceling: 'cancelled', skipped: 'skipped',
  // Um job manual espera uma pessoa: não é fila.
  manual: 'skipped',
}
export const statusOfGitlab = (status = ''): CiStatus => GITLAB[status.toLowerCase()] ?? 'queued'

export const isDone = (status: CiStatus): boolean => status !== 'running' && status !== 'queued'

/** Pelo estado, na ordem de CI_ORDER, e depois pelo nome. */
export const inCiOrder = <T extends { status: CiStatus }>(items: readonly T[], nameOf: (item: T) => string): T[] =>
  [...items].sort((one, other) => CI_ORDER.indexOf(one.status) - CI_ORDER.indexOf(other.status) || nameOf(one).localeCompare(nameOf(other)))

/** O run mais recente de cada workflow, com quantos vieram antes no mesmo commit, na ordem da lista. */
export const onePerWorkflow = (runs: readonly CiRun[]): CiRun[] => {
  const groups = Object.values(Object.groupBy(runs, run => run.workflow))
  const latest = groups.flatMap((group = []) => {
    const [first] = group.toSorted((one, other) => other.createdAt.localeCompare(one.createdAt) || Number(other.id) - Number(one.id))

    return first === undefined ? [] : [{ ...first, earlier: group.length - 1 }]
  })

  return inCiOrder(latest, run => run.workflow)
}

// ── Datas ───────────────────────────────────────────────────────────────────

/** Vazio para uma data que ainda não há: ausente, ou o zero do Go e o do Unix. */
export const dateOf = (value?: string | null): string => (value === undefined || value === null || /^(0001|1970)-01-01/.test(value) ? '' : value)

/** `42s`, `1m 05s`, `2h 03m`; vazio sem começo. Sem fim, conta até `now`. */
export const durationOf = (from: string, to: string, now: number): string => {
  const seconds = Math.max(0, Math.round(((to === '' ? now : Date.parse(to)) - Date.parse(from)) / 1000))
  if (from === '' || !Number.isFinite(seconds)) return ''
  const two = (value: number) => String(value).padStart(2, '0')
  const [hours, minutes] = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60)]

  return hours > 0 ? `${hours}h ${two(minutes)}m` : minutes > 0 ? `${minutes}m ${two(seconds % 60)}s` : `${seconds}s`
}

// ── Log ─────────────────────────────────────────────────────────────────────

/** A dobra de seções do GitLab, com a hora na frente quando há, e o que sobra dela numa linha própria. */
const FOLDS = /(?:^\d{4}-\d\d-\d\dT\S+ \d\d[OE]\+? ?)?section_(?:start|end):\d+:[^\r\n]*\r(?:\u001b\[0K)?\n?/gm
const FOLD = /^(?:\d{4}-\d\d-\d\dT\S+ \d\d[OE]\+? ?)?section_(?:start|end):\d+:\S*$|^\u001b\[0K$/
/** A hora que o runner põe; no GitLab, seguida do canal (`00O `, `01E+`). */
const STAMP = /^\ufeff?\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z ?(?:\d\d[OE]\+? ?)?/
/** As cores como o `gh run view --log` as escreve: com `^[` no lugar do escape. */
const CARET = /\^\[\[[\d;]*[mK]/g

/**
 * As últimas linhas de um log, limpas, e quantas ele tem. O `gh` põe as colunas do job e do passo na
 * frente de cada uma: saem com `hasColumns`.
 */
export const tailOf = (text: string, hasColumns: boolean, max = LOG_LINES): { lines: string[]; total: number } => {
  const clean = (line: string): string =>
    cleanText((hasColumns ? line.replace(/^[^\t]*\t[^\t]*\t/, '') : line).replace(STAMP, '').replace(CARET, ''))
  const all = text
    .replace(FOLDS, '')
    .split(/\r\n?|\n/)
    .filter(line => !FOLD.test(line))
  while (all.length > 0 && clean(all.at(-1) ?? '') === '') all.pop()

  return { lines: all.slice(-max).map(clean), total: all.length }
}

// ── Falhas ──────────────────────────────────────────────────────────────────

const NO_LOGIN = {
  gh: /gh auth login/i,
  glab: /glab auth login|\b401\b|unauthorized|not authenticated|no token/i,
  tea: /login name '[^']*' does not exist|no available login|no gitea login|invalid username, password or token/i,
} as const

/** Por que uma chamada falhou: sem CLI, sem login, ou a linha que o CLI disse. */
export const failureOf = (ran: Ran, cli: keyof typeof NO_LOGIN): CiFailed => {
  if (isMissing(ran)) return failed('', 'no-cli')
  const isOut = NO_LOGIN[cli].test(`${ran.stderr}\n${ran.stdout}`) || (cli === 'tea' && statusOf(ran) === 401)

  return failed(errorOf(ran, cli), isOut && ran.isLate !== true ? 'no-login' : 'failed')
}

/** O log lido, mesmo cortado no teto, ou por que não. */
export const logOf = (ran: Ran, isGood: boolean, cli: keyof typeof NO_LOGIN): CiGot<CiLog> =>
  isGood || ran.isCut === true ? ok({ text: ran.stdout, isCut: ran.isCut === true }) : ran.isLate === true ? failed(LOG_LATE) : failureOf(ran, cli)

/** O nome de uma pasta que o painel cria: um só, sem separador; vazio para um feito só de pontos. */
export const folderName = (name: string): string => {
  const safe = name.replace(/[^A-Za-z0-9._-]/g, '_')

  return /^\.*$/.test(safe) ? '' : safe
}
