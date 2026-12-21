// ci/state.ts: o CI do commit lido: quando se lê a lista, os runs acompanhados até terminarem e o
// resumo do cabeçalho. Tudo passa por uma fila só: duas leituras nunca rodam ao mesmo tempo.
import { createEffect, createMemo, createSignal, on } from 'solid-js'

import { oneAtATime } from '../core.ts'
import type { Core } from '../core.ts'
import { gitIn } from '../git/commands.ts'
import { isDone, onePerWorkflow } from '../forge/ci.ts'
import type { CiFailure, CiRun, CiWorkflow, Missing } from '../forge/ci-types.ts'
import type { Detect } from '../forge/detect.ts'
import { ciOf } from '../forge/index.ts'
import type { Forge } from '../forge/types.ts'
import { ICON } from '../icons.ts'
import type { Repo } from '../types.ts'
import type { ToneName } from '../ui-kit.ts'
import { readCommitRead, shaOf } from './commit.ts'
import type { CommitRead } from './commit.ts'

/** O relógio: os runs acompanhados a cada batida, e a lista à mostra, se algo roda nela. */
export const CI_TICK_MS = 30_000
/** Com tudo parado, a lista à mostra se relê a cada tantas batidas. */
export const IDLE_TICKS = 4
export const MAX_FOLLOWED = 5
export const FOLLOW_MS = 6 * 3600_000
/** Leituras seguidas com erro que soltam um run. */
export const FOLLOW_ERRORS = 3
/** Um run mandado rodar de novo pode ainda aparecer terminado, como antes, por este tempo. */
const STALE_MS = 2 * 60_000
/** Quanto se espera pelo run de um disparo que não disse o id. */
const WAIT_MS = 5 * 60_000

export type CiState = {
  isRead: boolean
  isLoading: boolean
  commit: CommitRead | undefined
  project: string
  remotes: string[]
  forge: Forge | undefined
  failure: CiFailure
  error: string
  /** Um por workflow, na ordem da lista. */
  runs: CiRun[]
  missing: Missing
}
const EMPTY: CiState = { isRead: false, isLoading: false, commit: undefined, project: '', remotes: [], forge: undefined, failure: '', error: '', runs: [], missing: {} }

type Place = { forge: Forge; cwd: string }
export type Followed = Place & {
  id: string
  workflow: string
  since: number
  errors: number
  /** Como ele estava ao ser mandado rodar de novo: terminado igual, ainda não começou. */
  was: string
}
type Waiting = Place & { workflow: CiWorkflow; ref: string; known: ReadonlySet<string>; since: number }

/** Muda quando há novidade no run. */
export const markOf = (run: CiRun): string => `${run.id} ${run.attempt} ${run.status} ${run.updatedAt}`

export type Summary = { text: string; tone: ToneName }
/** Uma falha vale mais que um run em andamento; cancelados e pulados não contam. */
export const summaryOf = (runs: readonly CiRun[]): Summary | undefined => {
  const counted = runs.filter(run => run.status !== 'cancelled' && run.status !== 'skipped')
  const failed = counted.filter(run => run.status === 'failed').length
  if (failed > 0) return { text: `CI ✗ ${failed}/${counted.length}`, tone: 'bad' }
  if (counted.some(run => !isDone(run.status))) return { text: 'CI ⟳', tone: 'warn' }
  if (counted.length > 0) return { text: `CI ✓ ${counted.length}`, tone: 'ok' }

  return runs.length > 0 ? { text: 'CI –', tone: 'dim' } : undefined
}

const ENDED: Readonly<Record<string, string>> = { passed: 'passou', failed: 'falhou · aba Git › CI', cancelled: 'cancelado', skipped: 'pulado' }

export type CiReader = ReturnType<typeof createCiReader>

export const createCiReader = (core: Core, repo: Repo, detect: Detect, isOpen: () => boolean) => {
  const { host, ui, notify } = core
  const [state, setState] = createSignal<CiState>(EMPTY)
  const patch = (some: Partial<CiState>) => setState(was => ({ ...was, ...some }))
  const [followed, setFollowed] = createSignal<readonly Followed[]>([])
  const listeners: ((runs: readonly CiRun[]) => void)[] = []
  // Um sinal: quem diz isso só existe depois daqui, e a conta de `isSeen` já foi feita.
  const [isCurrent, setIsCurrent] = createSignal<() => boolean>(() => false)

  const isGitSeen = createMemo(() => ui.state.tab === 'git' && repo.isRepo && isOpen())
  const isSeen = createMemo(() => isGitSeen() && isCurrent()())
  const git = () => gitIn(host, repo.root)
  const warn = (text: string) => notify(`${ICON.warn} ${text}`, 'warning')

  // ── Lista ──
  let isAfresh = false
  /** O commit da última tentativa: uma que falhou não se repete sozinha. */
  let tried = ''
  let idle = 0
  /** Lê a lista; devolve todos os runs do commit, ou nada quando não deu. */
  const readList = async (): Promise<CiRun[] | undefined> => {
    const cwd = host.session.cwd()
    const isGone = () => cwd !== host.session.cwd()
    const end = (some: Partial<CiState>) => patch({ isRead: true, isLoading: false, ...some })
    if (isAfresh) detect.forget()
    isAfresh = false
    idle = 0
    patch({ isLoading: true })
    const commit = await readCommitRead(git())
    if (isGone()) return undefined
    tried = shaOf(commit)
    const isSame = shaOf(state().commit) === shaOf(commit)
    patch({ commit, ...(isSame ? {} : { runs: [], failure: '', error: '' }) })
    if (commit.kind !== 'ok') return void end({ runs: [], failure: '', error: '' })

    const found = await detect.find(cwd)
    if (isGone()) return undefined
    const { project, remotes } = found
    patch({ project, remotes })
    if (found.kind === 'no-repo') return void end({ forge: undefined, runs: [], failure: 'no-repo', error: found.error })
    if (found.kind === 'unknown-host') return void end({ forge: undefined, runs: [], failure: 'unknown-host', error: found.host })
    const { forge } = found
    if (forge.kind === 'gitea' && forge.login === '') {
      // Sem login no host não há a quem perguntar: só se vê se o tea existe.
      const { exitCode } = await host.process.run(['tea', '--version'], cwd)

      return void end({ forge, runs: [], failure: exitCode === -1 || exitCode === 127 ? 'no-cli' : 'no-login', error: '' })
    }
    const ops = ciOf(host, cwd, forge)
    const listed = await ops.listRuns(commit.sha)
    if (isGone()) return undefined
    if (listed.kind !== 'ok') {
      const failure = listed.kind === 'failed' ? listed.failure : 'no-api'
      const error = listed.kind === 'failed' ? listed.error : listed.why

      // Uma falha de rede não apaga o que já se via do mesmo commit.
      return void end({ forge, failure, error, ...(failure === 'failed' ? {} : { runs: [] }) })
    }
    const runs = onePerWorkflow(listed.value.runs)
    end({ forge, runs, failure: listed.value.hasCi ? '' : 'no-ci', error: '', missing: ops.missing() })
    // Só as leituras da sub-aba põem runs para acompanhar.
    if (isSeen()) for (const run of runs) if (!isDone(run.status) && followed().length < MAX_FOLLOWED) follow(run, { forge, cwd })
    for (const told of listeners) told(listed.value.runs)

    return listed.value.runs
  }

  // ── Acompanhamento ──
  const isIt = (one: Followed, id: string, { host: name, repo: path }: Forge) => one.id === id && one.forge.host === name && one.forge.repo === path
  const swap = (one: Followed, next: Partial<Followed> | undefined) =>
    setFollowed(all => all.flatMap(other => (!isIt(other, one.id, one.forge) ? [other] : next === undefined ? [] : [{ ...other, ...next }])))
  /** Passa a acompanhar o run; falso, com o aviso, quando já há MAX_FOLLOWED. */
  const follow = (run: Pick<CiRun, 'id' | 'workflow'>, place: Place, was = ''): boolean => {
    const now = host.clock.now()
    const old = followed().find(one => isIt(one, run.id, place.forge))
    if (old !== undefined) {
      if (was !== '') swap(old, { was, since: now, errors: 0 })

      return true
    }
    if (followed().length >= MAX_FOLLOWED) {
      warn(`${run.workflow} não será acompanhado: o limite de ${MAX_FOLLOWED} runs foi atingido`)

      return false
    }
    setFollowed(all => [...all, { ...place, id: run.id, workflow: run.workflow, since: now, errors: 0, was }])

    return true
  }

  let waiting: Waiting[] = []
  /** Os disparos que ainda não têm run: o primeiro run novo do workflow é o deles. */
  const readWaiting = async () => {
    for (const one of waiting) {
      const got = await ciOf(host, one.cwd, one.forge).history(one.workflow)
      const fresh = got.kind === 'ok' ? got.value.find(run => !one.known.has(run.id) && run.event === 'workflow_dispatch' && run.branch === one.ref) : undefined
      const isLate = host.clock.now() - one.since > WAIT_MS
      if (fresh === undefined && !isLate) continue
      waiting = waiting.filter(other => other !== one)
      if (fresh === undefined) warn(`o run de ${one.workflow.name} não apareceu: ele não será acompanhado`)
      else follow(fresh, one)
    }
  }
  /** Lê os acompanhados que não vieram em `listed`; verdadeiro quando terminou um do commit lido. */
  const readFollowed = async (listed: readonly CiRun[]): Promise<boolean> => {
    let isStale = false
    const from = state().forge
    const drop = (one: Followed, why: string) => {
      swap(one, undefined)
      warn(`parei de acompanhar ${one.workflow}: ${why}`)
    }

    for (const one of followed()) {
      const age = host.clock.now() - one.since
      if (age > FOLLOW_MS) {
        drop(one, `passou de ${FOLLOW_MS / 3600_000} h`)
        continue
      }
      const seen = from !== undefined && isIt(one, one.id, from) ? listed.find(run => run.id === one.id) : undefined
      const got = seen === undefined ? await ciOf(host, one.cwd, one.forge).viewRun(one.id) : ({ kind: 'ok', value: seen } as const)

      if (got.kind !== 'ok') {
        const why = got.kind === 'failed' ? got.error || 'o CLI do provedor sumiu' : got.why
        if (/\b404\b|not found|does not exist/i.test(why)) drop(one, 'o run sumiu do provedor')
        else if (one.errors + 1 >= FOLLOW_ERRORS) drop(one, why)
        else swap(one, { errors: one.errors + 1 })
        continue
      }
      const run = got.value
      if (!isDone(run.status) || (age < STALE_MS && one.was === `${run.attempt} ${run.updatedAt}`)) {
        swap(one, { errors: 0 })
        continue
      }
      swap(one, undefined)
      const isGood = run.status === 'passed'
      notify(`${isGood ? ICON.check : run.status === 'failed' ? ICON.cross : ICON.warn} ${one.workflow} ${ENDED[run.status]}`, isGood ? 'success' : run.status === 'failed' ? 'error' : 'warning')
      isStale ||= seen === undefined && run.sha === shaOf(state().commit)
    }

    return isStale
  }

  // ── A fila ──
  let wants = { list: false, follow: false }
  let isBusy = false
  /** O repositório mudou no meio de uma leitura: o commit lido é conferido depois dela. */
  let isMoved = false
  const round = oneAtATime(async () => {
    const { list, follow: isFollowing } = wants
    wants = { list: false, follow: false }
    isBusy = true
    try {
      const listed = list ? await readList() : undefined
      if (!isFollowing) return
      await readWaiting()
      if ((await readFollowed(listed ?? [])) && !list) await readList()
    } catch (error) {
      patch({ isRead: true, isLoading: false, failure: 'failed', error: String(error) })
    } finally {
      isBusy = false
    }
  })
  const request = async (what: Partial<typeof wants>): Promise<void> => {
    wants = { ...wants, ...what }
    await round()
    if (isMoved) {
      isMoved = false
      await look()
    }
    ensure()
  }
  /** Com a aba Git à mostra, cada commit lido é lido uma vez, em qualquer sub-aba. */
  const ensure = () => {
    const sha = shaOf(state().commit)
    if (isGitSeen() && !isBusy && sha !== '' && sha !== tried) void request({ list: true })
  }

  /** O que faz o commit lido mudar: commit, push, fetch, troca de branch. */
  const place = createMemo(() => (repo.isRepo ? [repo.root, repo.branch, repo.head, repo.upstream, repo.ahead, repo.behind].join('\n') : ''))
  /** Confere o commit lido no git local; outro commit apaga o que se sabia do anterior. */
  const look = oneAtATime(async () => {
    const at = place()
    if (at === '') return
    const commit = await readCommitRead(git())
    if (at !== place()) return
    if (isBusy) {
      isMoved = true

      return
    }
    patch({ commit, ...(shaOf(commit) === shaOf(state().commit) ? {} : { runs: [], failure: '', error: '', isRead: false }) })
  })
  createEffect(on([place, isGitSeen], ([at, isHere]) => {
    if (at !== '' && (isHere || state().commit !== undefined)) void look().then(ensure)
  }))
  createEffect(on(isSeen, isHere => {
    if (isHere) void request({ list: true })
  }))
  const timer = host.clock.every(CI_TICK_MS, () => {
    idle += 1
    if (isBusy) return
    const list = isSeen() && (idle >= IDLE_TICKS || state().runs.some(run => !isDone(run.status)))
    if (list || followed().length > 0 || waiting.length > 0) void request({ list, follow: true })
  })

  /** Esquece o que leu; o que está sendo acompanhado continua. */
  const restart = () => {
    tried = ''
    setState(EMPTY)
  }
  // Outro remoto, ou outro tipo de host, escolhido aqui ou nas Issues.
  detect.onChange(() => {
    restart()
    if (isGitSeen()) void request({ list: true })
  })

  return {
    core,
    repo,
    detect,
    git,
    state,
    followed,
    isSeen,
    warn,
    follow,
    restart,
    /** O provedor já respondeu: dá para agir nele. */
    place: (): Place | undefined => {
      const { forge, failure, commit } = state()

      return forge === undefined || commit?.kind !== 'ok' || (failure !== '' && failure !== 'failed') ? undefined : { forge, cwd: host.session.cwd() }
    },
    summary: createMemo(() => (state().failure === '' ? summaryOf(state().runs) : undefined)),
    /** Diz qual sub-aba está à mostra. */
    bindCurrent: (read: () => boolean) => void setIsCurrent(() => read),
    onList: (told: (runs: readonly CiRun[]) => void) => void listeners.push(told),
    read: () => request({ list: true }),
    /** O `r`: só com a sub-aba à mostra, perguntando de novo também se há login. */
    reload: async () => {
      if (!isSeen()) return
      isAfresh = true
      await request({ list: true })
    },
    /** Espera pelo run de um disparo que não disse o id dele. */
    waitFor: (one: Omit<Waiting, 'since'>) => {
      waiting.push({ ...one, since: host.clock.now() })
      void request({ follow: true })
    },
    stop: () => timer.cancel(),
  }
}
