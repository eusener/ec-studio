// ci/actions.ts: as telas da sub-aba CI e o que cada tecla faz nelas. O que muda o CI pede dois toques
// e, feito, relê a lista; um run que começa por aqui é acompanhado até terminar.
import { batch, createEffect, createMemo, createSignal, on } from 'solid-js'

import type { Agent } from '../agent.ts'
import type { Action, Core } from '../core.ts'
import { LOG_LINES, folderName, isDone, tailOf } from '../forge/ci.ts'
import type { CiArtifact, CiCache, CiDone, CiGot, CiJob, CiOp, CiOps, CiRun, CiWorkflow } from '../forge/ci-types.ts'
import { askKind, askRemote } from '../forge/choose.ts'
import { NAME_OF, isOwnHost } from '../forge/common.ts'
import type { Detect } from '../forge/detect.ts'
import { PIPELINE, VARIABLE } from '../forge/gitlab-ci.ts'
import { ciOf } from '../forge/index.ts'
import type { Timer, Variant } from '../host.ts'
import { ICON } from '../icons.ts'
import { CI_KEYS } from '../tabs.ts'
import type { Repo } from '../types.ts'
import { logAsk } from './ask.ts'
import { readAtUpstream } from './commit.ts'
import { dispatchOf, freeFields, invalidValue } from './inputs.ts'
import type { DispatchInput } from './inputs.ts'
import { createCiReader, markOf } from './state.ts'

/** Um artefato maior que isto pede dois toques, com o tamanho. */
export const BIG_ARTIFACT = 500 * 1024 * 1024
/** Quanto o cursor descansa num run antes de o Workbench buscar os jobs dele. */
const REST_MS = 300
/** Além de qualquer texto: a tela corta no fim. */
const END = Number.MAX_SAFE_INTEGER

export const sizeOf = (bytes: number): string =>
  bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : bytes >= 1024 ** 2 ? `${(bytes / 1024 ** 2).toFixed(1)} MB` : bytes >= 1024 ? `${Math.round(bytes / 1024)} KB` : `${bytes} B`

/** Onde fica um artefato: cada parte é um nome de pasta só; undefined quando uma é recusada. */
export const artifactDir = (home: string, parts: readonly string[], name: string): string | undefined => {
  const safe = [...parts, name].map(folderName)

  return home === '' || safe.includes('') ? undefined : `${home.replace(/\/+$/, '')}/Downloads/ci-artifacts/${safe.join('/')}`
}

/** A lista e o que se abre a partir dela; o log fica por cima do detalhe. */
export type CiScreen = 'list' | 'detail' | 'log' | 'history' | 'dispatch' | 'workflows' | 'artifacts' | 'cache'
export type JobsRead = { mark: string; jobs: readonly CiJob[]; error: string; isLoading: boolean }
export type LogRead = { run: CiRun; job: CiJob; lines: readonly string[]; total: number; isCut: boolean; error: string; isLoading: boolean }
export type DispatchForm = {
  workflow: CiWorkflow
  ref: string
  fields: readonly DispatchInput[]
  values: readonly string[]
  /** `chave=valor`, um por linha, quando não há `fields`. */
  isFree: boolean
  free: string
  notes: readonly string[]
}

export type Ci = ReturnType<typeof createCi>

export const createCi = (core: Core, repo: Repo, agent: Agent, detect: Detect, isOpen: () => boolean) => {
  const { host, ui, busy, notify } = core
  const reader = createCiReader(core, repo, detect, isOpen)
  const { state, isSeen, place, warn } = reader

  const [screen, setScreen] = createSignal<CiScreen>('list')
  const [run, setRun] = createSignal<CiRun | undefined>()
  /** De onde se abriu o run: a lista do commit ou o histórico. */
  const [origin, setOrigin] = createSignal<'list' | 'history'>('list')
  const [jobs, setJobs] = createSignal<Readonly<Record<string, JobsRead>>>({})
  const [log, setLog] = createSignal<LogRead | undefined>()
  const [history, setHistory] = createSignal<{ workflow: CiWorkflow; runs: readonly CiRun[]; isLoading: boolean } | undefined>()
  const [form, setForm] = createSignal<DispatchForm | undefined>()
  const [workflows, setWorkflows] = createSignal<readonly CiWorkflow[]>([])
  const [artifacts, setArtifacts] = createSignal<readonly CiArtifact[]>([])
  const [caches, setCaches] = createSignal<readonly CiCache[] | null>([])
  /** O resultado da última ação, que fica na tela depois do aviso. */
  const [said, setSaid] = createSignal('')

  const say = (text: string, variant: Variant = 'success') => {
    setSaid(text)
    notify(text, variant)
  }
  const refuse = (text: string) => say(`${ICON.warn} ${text}`, 'warning')
  const whyOf = (got: Exclude<CiGot<unknown> | CiDone, { kind: 'ok' | 'done' }>): string =>
    got.kind === 'unsupported' ? `indisponível: ${got.why}` : got.failure === 'no-login' ? `sem login no provedor: ${got.error}` : got.error || 'o CLI do provedor não foi encontrado'
  const go = (to: CiScreen, cursor = '') =>
    batch(() => {
      setScreen(to)
      setSaid('')
      ui.setTop(0)
      ui.moveTo(cursor)
    })

  // ── Onde está o cursor ──
  const under = (prefix: string): string | undefined => (isSeen() && ui.cursor().startsWith(prefix) ? ui.cursor().slice(prefix.length) : undefined)
  const listed = (): readonly CiRun[] => (screen() === 'history' ? (history()?.runs ?? []) : state().runs)
  /** No Workbench o log fica ao lado: a esquerda continua nos jobs. */
  const isOnJobs = () => screen() === 'detail' || (screen() === 'log' && core.wide())
  const runHere = (): CiRun | undefined => (isOnJobs() || screen() === 'artifacts' ? run() : listed().find(one => one.id === under('run:')))
  const jobsOf = (id: string): JobsRead | undefined => jobs()[id]
  const jobHere = (): CiJob | undefined =>
    screen() === 'log' && !core.wide() ? log()?.job : isOnJobs() ? jobsOf(run()?.id ?? '')?.jobs.find(job => job.id === under('job:')) : undefined
  /** O log do job do cursor, ou o que ocupa a tela. */
  const logHere = (): LogRead | undefined => (screen() === 'log' && log()?.job.id === jobHere()?.id ? log() : undefined)

  // ── Jobs ──
  const loadJobs = async (one: CiRun) => {
    const at = place()
    const mark = markOf(one)
    const was = jobsOf(one.id)
    if (at === undefined || (was?.mark === mark && was.error === '')) return
    const put = (some: Omit<JobsRead, 'mark'>) => setJobs(all => ({ ...all, [one.id]: { mark, ...some } }))
    put({ jobs: was?.jobs ?? [], error: '', isLoading: true })
    const got = await ciOf(host, at.cwd, at.forge).jobs(one)
    if (jobsOf(one.id)?.mark !== mark) return
    put({ jobs: got.kind === 'ok' ? got.value : (was?.jobs ?? []), error: got.kind === 'ok' ? '' : whyOf(got), isLoading: false })
  }
  const open = (one: CiRun) => {
    if (screen() === 'list' || screen() === 'history') setOrigin(screen() === 'list' ? 'list' : 'history')
    setRun(one)
    go('detail')

    return loadJobs(one)
  }
  // No Workbench, a direita mostra o run do cursor: ele é lido quando o cursor para nele.
  const hovered = createMemo(() => (core.wide() && isSeen() && (screen() === 'list' || screen() === 'history') ? runHere() : undefined), undefined, {
    equals: (one, other) => one === other || (one !== undefined && other !== undefined && markOf(one) === markOf(other)),
  })
  let resting: Timer | undefined
  createEffect(on(hovered, one => {
    resting?.cancel()
    if (one !== undefined) resting = host.clock.after(REST_MS, () => void loadJobs(one))
  }))
  // A lista relida leva o run aberto junto; um que não está nela é lido sozinho enquanto anda.
  reader.onList(all => {
    const now = run()
    const at = place()
    if (now === undefined || at === undefined || !isSeen() || (!isOnJobs() && screen() !== 'log')) return
    const keep = (fresh: CiRun) => {
      if (run()?.id !== fresh.id) return
      setRun({ ...fresh, workflow: now.workflow, actor: fresh.actor || now.actor, earlier: now.earlier })
      void loadJobs(fresh)
    }
    const fresh = all.find(one => one.id === now.id)
    if (fresh !== undefined) keep(fresh)
    else if (!isDone(now.status)) void ciOf(host, at.cwd, at.forge).viewRun(now.id).then(got => got.kind === 'ok' && keep(got.value))
  })

  // ── Log ──
  const toEnd = () => (core.wide() ? ui.setDetailTop(END) : ui.setTop(END))
  const openLog = async () => {
    const job = jobHere()
    const of = run()
    const at = place()
    if (job === undefined || of === undefined || at === undefined || screen() === 'log' && !core.wide()) return
    const empty: LogRead = { run: of, job, lines: [], total: 0, isCut: false, error: '', isLoading: false }
    const show = (one: LogRead) =>
      batch(() => {
        setLog(one)
        setScreen('log')
        setSaid('')
        // A falha está no fim do log.
        toEnd()
      })
    if (!isDone(job.status)) return show({ ...empty, error: `${job.name} ainda não terminou` })
    const loading = { ...empty, isLoading: true }
    show(loading)
    const got = await ciOf(host, at.cwd, at.forge).log(job)
    if (log() !== loading) return undefined
    if (got.kind !== 'ok') return show({ ...empty, error: got.kind === 'unsupported' ? got.why : whyOf(got) })

    return show({ ...empty, ...tailOf(got.value.text, at.forge.kind === 'github', LOG_LINES), isCut: got.value.isCut })
  }
  const askKey = (one: LogRead) => `ci-ask:${one.job.id}`
  const sendLog = () => {
    const one = logHere()
    if (one === undefined || one.lines.length === 0) return undefined

    return agent.block(askKey(one), logAsk({ workflow: one.run.workflow, job: one.job.name, sha: one.run.sha, url: one.job.url || one.run.url }, one.lines))
  }

  // ── Escritas ──
  let isWriting = false
  /** Uma escrita por vez; no fim, a lista é relida. */
  const write = async (line: string, act: (ops: CiOps, at: NonNullable<ReturnType<typeof place>>) => Promise<unknown>, isListed = true) => {
    const at = place()
    if (at === undefined || isWriting) return
    isWriting = true
    await busy(line, async () => {
      try {
        await act(ciOf(host, at.cwd, at.forge), at)
      } finally {
        isWriting = false
      }
      if (isListed) await reader.read()
    })
  }
  const hasFailed = (one: CiRun) => one.status === 'failed' || jobsOf(one.id)?.jobs.some(job => job.status === 'failed') === true
  const rerunKey = (one: CiRun, onlyFailed: boolean) => `ci-rerun-${onlyFailed ? 's' : 'a'}:${one.id}`
  const rerun = (onlyFailed: boolean) => {
    const one = runHere()
    if (one === undefined || !isDone(one.status) || !ui.confirmed(rerunKey(one, onlyFailed))) return undefined

    return write(`pedindo ${one.workflow} de novo…`, async (ops, at) => {
      const told = await ops.rerun(one, onlyFailed)
      if (told.kind !== 'done') return refuse(whyOf(told))
      const isNew = told.runId !== '' && told.runId !== one.id
      say(`${ICON.refresh} ${one.workflow}: ${isNew ? `pipeline nova #${told.runId}` : told.said}`)

      return reader.follow({ id: told.runId || one.id, workflow: one.workflow }, at, isNew ? '' : `${one.attempt} ${one.updatedAt}`)
    })
  }
  const cancelKey = (one: CiRun) => `ci-cancel:${one.id}`
  const cancel = () => {
    const one = runHere()
    if (one === undefined || isDone(one.status) || !ui.confirmed(cancelKey(one))) return undefined

    return write(`cancelando ${one.workflow}…`, async ops => {
      const told = await ops.cancel(one)

      return told.kind === 'done' ? say(`${ICON.stop} ${one.workflow}: ${told.said}`) : refuse(whyOf(told))
    })
  }
  const browse = () => {
    const at = place()
    const page = at === undefined ? '' : `${at.forge.scheme}://${at.forge.host}/${at.forge.repo}/${at.forge.kind === 'gitlab' ? '-/pipelines' : 'actions'}`
    const url = (screen() === 'log' ? log()?.job.url : '') || runHere()?.url || page
    if (!/^https?:\/\//.test(url)) return warn('o provedor não deu o endereço')

    return void host.openUrl(url)
  }

  // ── Workflows ──
  /** Busca com a linha de trabalho à mostra; `then` só roda se a pessoa continua na mesma tela. */
  const fetching = async <T,>(line: string, ask: (ops: CiOps) => Promise<CiGot<T>>, then: (value: T) => unknown) => {
    const at = place()
    if (at === undefined) return
    const from = screen()
    await busy(line, async () => {
      const got = await ask(ciOf(host, at.cwd, at.forge))
      if (!isSeen() || screen() !== from || ui.field() !== undefined || ui.menu() !== undefined) return undefined

      return got.kind === 'ok' ? then(got.value) : refuse(whyOf(got))
    })
  }
  const pick = (title: string, prefix: string, all: readonly CiWorkflow[], choose: (one: CiWorkflow) => unknown) =>
    ui.openMenu({ at: ui.cursor(), title, items: all.map(one => ({ key: `${prefix}:${one.id}`, label: one.name, hint: one.path, run: () => choose(one) })) })

  const showHistory = async (workflow: CiWorkflow) => {
    const at = place()
    if (at === undefined) return
    const loading = { workflow, runs: [], isLoading: true }
    setHistory(loading)
    go('history')
    const got = await ciOf(host, at.cwd, at.forge).history(workflow)
    if (history() !== loading) return
    setHistory({ workflow, runs: got.kind === 'ok' ? got.value : [], isLoading: false })
    if (got.kind !== 'ok') refuse(whyOf(got))
  }
  const startHistory = () =>
    state().forge?.kind === 'gitlab'
      ? showHistory(PIPELINE)
      : fetching('lendo os workflows…', ops => ops.workflows(), all =>
          all.length === 0 ? refuse('o repositório não tem workflows') : pick('histórico de qual workflow?', 'hwf', all, showHistory),
        )

  const startWorkflows = () =>
    fetching('lendo os workflows…', ops => ops.workflows(), all => {
      setWorkflows(all)
      go('workflows', `wf:${all[0]?.id ?? ''}`)
    })
  const toggle = (one: CiWorkflow) => {
    if (!ui.confirmed(`ci-wf:${one.id}`)) return undefined

    return write(`${one.isEnabled ? 'desligando' : 'ligando'} ${one.name}…`, async ops => {
      const told = await ops.setWorkflow(one, !one.isEnabled)
      if (told.kind !== 'done') return refuse(whyOf(told))
      say(`${ICON.check} ${told.said}`)
      const all = await ops.workflows()

      return all.kind === 'ok' ? setWorkflows(all.value) : undefined
    })
  }

  // ── Disparo ──
  const startDispatch = () => {
    const { commit, forge } = state()
    if (commit?.kind !== 'ok' || forge === undefined) return undefined
    const { ref } = commit
    if (ref === '') return refuse('sem branch atual (HEAD solto): não há o que disparar')
    const blank = { ref, fields: [], values: [], free: '', notes: [] }
    if (forge.kind === 'gitlab') {
      setForm({ ...blank, workflow: PIPELINE, isFree: true, notes: ['as variáveis valem só para esta pipeline'] })

      return go('dispatch', 'din:free')
    }
    const git = reader.git()

    return fetching(
      'lendo os workflows…',
      async ops => {
        const all = await ops.workflows()
        if (all.kind !== 'ok') return all
        const read = await Promise.all(all.value.filter(one => one.isEnabled).map(async one => ({ one, file: await readAtUpstream(git, one.path) })))

        return { kind: 'ok', value: read.flatMap(({ one, file }) => (file === undefined || dispatchOf(file.text).kind === 'none' ? [] : [{ one, file }])) } as const
      },
      manual => {
        if (manual.length === 0) return refuse('nenhum workflow do repositório aceita disparo manual')

        return pick(`disparar qual workflow em ${ref}?`, 'dwf', manual.map(({ one }) => one), one => {
          const file = manual.find(other => other.one === one)?.file
          const told = dispatchOf(file?.text ?? '')
          const fields = told.kind === 'inputs' ? told.inputs : []
          setForm({
            ...blank, workflow: one, fields, values: fields.map(field => field.default), isFree: told.kind === 'free',
            notes: [
              ...(file?.isDifferent === true ? [`${one.path} daqui difere do remoto: os inputs são os do remoto`] : []),
              ...(told.kind === 'free' ? [`não deu para ler os inputs: ${told.why}`] : []),
            ],
          })
          go('dispatch', fields.length > 0 ? 'din:0' : told.kind === 'free' ? 'din:free' : 'ci-fire')
        })
      },
    )
  }
  /** Por que os campos livres não servem; vazio quando servem. */
  const badFree = (text: string): string => {
    const { pairs, bad } = freeFields(text)
    const name = state().forge?.kind === 'gitlab' ? pairs.find(([key]) => !VARIABLE.test(key))?.[0] : undefined

    return bad[0] !== undefined ? `linha sem chave=valor: ${bad[0]}` : name === undefined ? '' : `nome inválido: ${name} (letras, números e _, sem começar por número)`
  }
  const editField = (at: number) => {
    const now = form()
    const field = now?.fields[at]
    if (now === undefined || field === undefined) return
    ui.openField(
      {
        id: `ci-input:${now.workflow.id}:${field.name}`,
        at: `din:${at}`,
        label: field.description || field.name,
        placeholder: field.type === 'choice' ? field.options.join(' ou ') : field.type === 'boolean' ? 'true ou false' : `valor de ${field.name}`,
        submit: text => {
          const value = text.trim()
          const wrong = invalidValue(field, value)
          if (wrong !== '') {
            warn(wrong)

            return false
          }
          setForm(was => was && { ...was, values: was.values.with(at, value) })
          ui.moveTo(`din:${at}`)

          return true
        },
      },
      now.values[at] ?? '',
    )
  }
  const editFree = () => {
    const now = form()
    if (now === undefined) return
    ui.openField(
      {
        id: `ci-free:${now.workflow.id}`,
        at: 'din:free',
        label: 'uma por linha, em chave=valor',
        placeholder: 'chave=valor',
        rows: 4,
        submit: text => {
          const wrong = badFree(text)
          if (wrong !== '') {
            warn(wrong)

            return false
          }
          setForm(was => was && { ...was, free: text })
          ui.moveTo('din:free')

          return true
        },
      },
      now.free,
    )
  }
  const fireKey = 'ci-dispatch'
  const fire = () => {
    const now = form()
    if (now === undefined) return undefined
    const { workflow, ref, fields, values, free } = now
    const wrong = fields.map((field, at) => invalidValue(field, values[at] ?? '')).find(Boolean) ?? badFree(free)
    if (wrong !== '') return refuse(wrong)
    if (!ui.confirmed(fireKey)) return undefined
    const pairs = [...fields.map((field, at) => [field.name, values[at] ?? ''] as const), ...freeFields(free).pairs]

    return write(`disparando ${workflow.name}…`, async (ops, at) => {
      // O Gitea não diz o id do run novo: ele se acha por não estar entre os que já havia.
      const before = at.forge.kind === 'gitea' ? await ops.history(workflow) : undefined
      const told = await ops.dispatch(workflow, ref, pairs)
      if (told.kind !== 'done') return refuse(whyOf(told))
      go('list')
      say(`${ICON.play} ${told.said}${told.runId === '' ? '' : ` · #${told.runId}`}`)
      if (told.runId !== '') return reader.follow({ id: told.runId, workflow: workflow.name }, at)

      return reader.waitFor({ ...at, workflow, ref, known: new Set(before?.kind === 'ok' ? before.value.map(one => one.id) : []) })
    })
  }

  // ── Artefatos ──
  const startArtifacts = () => {
    const of = run()

    return of === undefined ? undefined : fetching(`lendo os artefatos de ${of.workflow}…`, ops => ops.artifacts(of), all => {
      setArtifacts(all)
      go('artifacts', `art:${all[0]?.id ?? ''}`)
    })
  }
  const download = async (one: CiArtifact) => {
    const of = run()
    const at = place()
    if (of === undefined || at === undefined || isWriting) return
    if (one.isExpired) return refuse(`${one.name} expirou no provedor`)
    const final = artifactDir(host.env('HOME') ?? '', [at.forge.host, at.forge.repo, of.id], one.name)
    if (final === undefined) return refuse(`nome de artefato recusado: ${one.name}`)
    if (one.size > BIG_ARTIFACT && !ui.confirmed(`ci-art:${one.id}`)) return
    if (await host.fs.exists(final)) return refuse(`${one.name} já está em ${final}`)

    await write(`baixando ${one.name}…`, async ops => {
      const partial = `${final}.parcial`
      // O que um download interrompido deixou.
      await host.fs.remove(partial)
      await host.fs.makeDir(partial)
      const told = await ops.download(of, one, partial)
      if (told.kind !== 'done') return refuse(whyOf(told))
      await host.fs.rename(partial, final)

      return say(`${ICON.check} ${one.name} em ${final}`)
    }, false)
  }

  // ── Cache ──
  const startCache = () =>
    fetching('lendo o cache…', ops => ops.caches(), all => {
      setCaches(all)
      go('cache', all === null || all.length === 0 ? 'cache-all' : `cache:${all[0]?.id}`)
    })
  const clearCache = (id: string) => {
    if (!ui.confirmed(`ci-cache:${id}`)) return undefined

    return write('apagando o cache…', async ops => {
      const told = await ops.deleteCache(id)
      if (told.kind !== 'done') return refuse(whyOf(told))
      say(`${ICON.trash} ${told.said}`)
      const all = await ops.caches()

      return all.kind === 'ok' ? setCaches(all.value) : undefined
    }, false)
  }

  // ── Voltar ──
  const back = (): (() => unknown) | undefined => {
    const to = run()?.id ?? ''

    switch (screen()) {
      case 'list': return undefined
      case 'log':
        return core.wide() ? () => go(origin(), `run:${to}`) : () => {
          const job = log()?.job.id ?? ''
          setLog(undefined)
          go('detail', `job:${job}`)
        }
      case 'detail': return () => go(origin(), `run:${to}`)
      case 'artifacts': return () => go('detail')
      default: return () => go('list')
    }
  }

  // ── Teclas ──
  const isReady = () => isSeen() && place() !== undefined && ui.menu() === undefined
  const lacks = (op: CiOp): string | undefined => state().missing[op]
  const wordOf = (id: string): string => CI_KEYS.find(def => def.id === id)?.label ?? ''
  /** Uma tecla do CI: a que o provedor não tem diz isso no rótulo, e o motivo ao ser tocada. */
  const keyed = (op: CiOp, when: () => boolean, act: () => unknown, label: () => string = () => wordOf(op)): Action => ({
    when: () => isReady() && when(),
    run: () => (lacks(op) === undefined ? act() : refuse(`${wordOf(op)} indisponível: ${lacks(op)}`)),
    label: () => (lacks(op) === undefined ? label() : `${wordOf(op)}: indisponível`),
  })
  const asked = (key: (one: CiRun) => string, op: CiOp) => () => {
    const one = runHere()

    return one === undefined ? wordOf(op) : ui.ask(key(one), wordOf(op), op === 'cancel' ? 'cancelar' : wordOf(op))
  }
  const actions = {
    log: keyed('log', () => jobHere() !== undefined && (screen() !== 'log' || core.wide()), openLog),
    agent: {
      when: () => isReady() && (logHere()?.lines.length ?? 0) > 0,
      run: sendLog,
      label: () => {
        const one = logHere()

        return one === undefined ? 'agente' : ui.ask(askKey(one), 'agente', 'substituir rascunho')
      },
    },
    rerun: keyed('rerun', () => isDone(runHere()?.status ?? 'queued'), () => rerun(false), asked(one => rerunKey(one, false), 'rerun')),
    'rerun-failed': keyed(
      'rerun-failed', () => { const one = runHere(); return one !== undefined && isDone(one.status) && hasFailed(one) }, () => rerun(true), asked(one => rerunKey(one, true), 'rerun-failed'),
    ),
    cancel: keyed('cancel', () => !isDone(runHere()?.status ?? 'passed'), cancel, asked(cancelKey, 'cancel')),
    dispatch: keyed('dispatch', () => true, () => (screen() === 'dispatch' ? fire() : startDispatch()), () =>
      screen() === 'dispatch' ? ui.ask(fireKey, 'disparar', `disparar ${form()?.workflow.name} em ${form()?.ref}`) : 'disparar',
    ),
    history: {
      // Sem um remoto escolhido, o texto da falha manda tocar `t` para escolher.
      when: () => isReady() || (isSeen() && state().failure === 'no-repo' && state().remotes.length > 1),
      run: () => (isReady() ? startHistory() : askRemote(ui, 'vem o CI', state().remotes, state().forge, name => detect.setRemote(state().project, name))),
      label: () => (isReady() ? 'histórico' : 'remoto'),
    },
    artifacts: keyed('artifacts', () => isOnJobs() && isDone(run()?.status ?? 'queued'), startArtifacts),
    workflows: keyed('workflows', () => true, startWorkflows),
    cache: keyed('cache', () => true, startCache),
    browse: { when: isReady, run: browse },
    'host-kind': {
      when: () => isSeen() && isOwnHost(state().forge) && state().failure !== '',
      run: () => askKind(ui, state().forge?.host ?? '', state().forge, kind => setKind(state().forge?.host ?? '', kind)),
    },
  } satisfies Record<string, Action>
  const setKind = (name: string, kind: 'gitlab' | 'gitea') => detect.setHost(state().project, name, kind)

  return {
    ...reader,
    ui,
    screen,
    run,
    jobsOf,
    log: logHere,
    history,
    form,
    workflowList: workflows,
    artifactList: artifacts,
    cacheList: caches,
    said,
    provider: () => NAME_OF[state().forge?.kind ?? 'github'],
    runHere,
    jobHere,
    lacks,
    actions,
    open,
    openLog,
    editField,
    editFree,
    fire,
    fireKey,
    toggle,
    download,
    clearCache,
    setKind,
    back,
    /** O log ocupa a coluna do painel: `j` e `k` rolam. */
    reading: () => screen() === 'log' && !core.wide(),
    restart: () => {
      reader.restart()
      batch(() => {
        setScreen('list')
        setRun(undefined)
        setJobs({})
        setLog(undefined)
        setHistory(undefined)
        setForm(undefined)
        setSaid('')
      })
    },
  }
}
