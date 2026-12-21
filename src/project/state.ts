// project/state.ts: a aba Projeto: o Resumo e o Manual Técnico. O manual só se lê com a sub-aba à mostra,
// ou quando as Issues querem os problemas dele, e o script roda uma chamada por vez.
import { createEffect, createSignal } from 'solid-js'

import type { Agent } from '../agent.ts'
import { oneAtATime } from '../core.ts'
import type { Action, Core } from '../core.ts'
import { ICON } from '../icons.ts'
import type { Overview } from '../types.ts'
import { OVERVIEW_MS, collectOverview, gitRootOf } from './collect.ts'
import { INDEX_MS, MANUAL_MS, NO_PYTHON, cleanField, costOf, hasChange, itemOf, manualAsk, manualCaller, pageOf, pagePath, readOf, scriptError, updateOf } from './manual.ts'
import type { Item, ManualPanel, ManualRead, Page } from './manual.ts'

export type ProjectSub = 'summary' | 'manual'
const SUBS: readonly { readonly sub: ProjectSub; readonly label: string }[] = [
  { sub: 'summary', label: 'Resumo' },
  { sub: 'manual', label: 'Manual' },
]

export type ManualState = {
  isRead: boolean
  isLoading: boolean
  /** A última leitura não terminou: o que se vê é o de antes. */
  isStale: boolean
  result: ManualRead | undefined
}
const UNREAD: ManualState = { isRead: false, isLoading: false, isStale: false, result: undefined }

export type Project = ReturnType<typeof createProject>

export const createProject = (core: Core, agent: Agent, isOpen: () => boolean) => {
  const { host, ui, busy, notify } = core
  const [overview, setOverview] = createSignal<Overview | undefined>()
  const [hasFailed, setFailed] = createSignal(false)
  const [sub, putSub] = createSignal<ProjectSub>('summary')
  const [manual, setManual] = createSignal<ManualState>(UNREAD)
  const patch = (some: Partial<ManualState>) => setManual(was => ({ ...was, ...some }))
  const warn = (text: string) => notify(`${ICON.warn} ${text}`, 'warning')

  // ── Resumo ──
  let readAt = 0
  const collect = oneAtATime(async () => {
    const cwd = host.session.cwd()
    readAt = host.clock.now()
    const fresh = await collectOverview(host, cwd, readAt).catch(() => undefined)
    if (cwd !== host.session.cwd()) return
    setOverview(fresh)
    setFailed(fresh === undefined)
  })
  /** Quem pede durante uma leitura espera a que vem depois dela. */
  const readOverview = async (): Promise<Overview | undefined> => {
    await collect()

    return overview()
  }

  // ── Manual ──
  const callManual = manualCaller(host)
  const isManualShown = () => isOpen() && ui.state.tab === 'project' && sub() === 'manual'
  const panel = (): ManualPanel | undefined => {
    const { result } = manual()

    return result?.kind === 'ok' ? result.data : undefined
  }
  const item = (): Item | undefined => {
    const data = panel()

    return data === undefined || !isManualShown() ? undefined : itemOf(data, ui.cursor())
  }
  const rootOf = async (cwd: string): Promise<string> => (await gitRootOf(host, cwd)) || cwd

  let tail: Promise<unknown> = Promise.resolve()
  const queue = <T>(job: () => Promise<T>): Promise<T> => {
    const next = tail.then(job)
    tail = next.catch(() => undefined)

    return next
  }
  /** Uma leitura à espera da vez: quem pedir enquanto isso fica com ela. */
  let waiting: Promise<void> | undefined
  const readManual = (): Promise<void> =>
    (waiting ??= queue(async () => {
      waiting = undefined
      const cwd = host.session.cwd()
      patch({ isLoading: true })
      const called = await callManual(await rootOf(cwd), ['painel', '--json'], MANUAL_MS)
      if (cwd !== host.session.cwd()) return
      if (called === 'late') return void patch({ isRead: true, isLoading: false, isStale: true })
      setManual({ isRead: true, isLoading: false, isStale: false, result: called === 'no-python' ? { kind: 'no-python' } : readOf(called) })
    }))
  /** A primeira leitura da sessão; depois dela, vale o que se leu. */
  const ensureManual = () => {
    if (!manual().isRead && !manual().isLoading) void readManual()
  }
  createEffect(() => {
    if (isManualShown()) ensureManual()
  })
  const rebuildIndex = () =>
    busy('regenerando o índice do manual…', async () => {
      const called = await queue(async () => callManual(await rootOf(host.session.cwd()), ['indice'], INDEX_MS))
      const why = called === 'late' ? `sem resposta em ${INDEX_MS / 1000} s` : called === 'no-python' ? NO_PYTHON : called.exitCode === 0 ? '' : scriptError(called)
      if (why === '') notify(`${ICON.check} índice regenerado`, 'success')
      else warn(`índice: ${why}`)
      await readManual()
    })

  const openPage = async (page: Page) => {
    const data = panel()
    if (data === undefined) return
    const told = await pagePath(host, data.raiz, page)
    if ('error' in told) warn(told.error)
    // Sem esperar: o xdg-open pode ficar preso ao navegador que ele abre.
    else void host.openUrl(told.path)
  }

  const update = (at: Item | undefined) => {
    const data = panel()
    if (data === undefined) return undefined
    const { mode, modules } = updateOf(data, at)

    return modules.length === 0 ? notify(`${ICON.check} nada desatualizado`) : agent.ask(manualAsk(mode))
  }
  /** Um texto vazio só fecha o campo. */
  const typed = (submit: (text: string) => unknown) => (text: string) => (cleanField(text) === '' ? undefined : submit(cleanField(text)))
  const askModule = () =>
    ui.openField({
      id: 'manual-module', at: 'manual-top', label: `módulo novo ${costOf(1)}`, placeholder: 'ex.: Notificações',
      submit: typed(name => agent.ask(manualAsk(`novo-modulo ${name}`))),
    })
  const askBenchmark = () => {
    let isUnknown = false

    ui.openField({
      id: 'manual-benchmark',
      at: 'manual-top',
      /** Lido de novo quando o campo reabre. */
      get label() {
        return isUnknown ? `${ICON.warn} change não encontrada` : 'change do benchmark, ativa ou arquivada'
      },
      placeholder: 'nome-da-change',
      submit: typed(async name => {
        isUnknown = !(await hasChange(host, [await rootOf(host.session.cwd()), panel()?.raiz ?? ''], name))

        return isUnknown ? false : agent.ask(manualAsk(`benchmark ${name}`))
      }),
    })
  }

  const isFree = () => sub() === 'manual' && ui.field() === undefined
  const hasManual = () => isFree() && panel() !== undefined
  const setSub = (to: ProjectSub) => {
    if (to === sub()) return
    ui.reset()
    putSub(to)
  }

  return {
    overview,
    hasFailed,
    readOverview,
    /** A releitura do relógio. */
    tick: () => (host.clock.now() - readAt > OVERVIEW_MS ? void collect() : undefined),
    sub,
    setSub,
    subs: () => SUBS.map(one => ({ label: one.label, isOn: one.sub === sub(), press: () => setSub(one.sub) })),
    stepSub: () => setSub(sub() === 'manual' ? 'summary' : 'manual'),
    manual,
    panel,
    item,
    ensureManual,
    readManual,
    /** No `r` e no fim de um turno: só com o manual à vista. */
    reloadManual: () => (isManualShown() ? readManual() : undefined),
    openPage,
    /** Do botão: sempre os desatualizados, seja qual for a linha do cursor. */
    updateOutdated: () => update(undefined),
    restart: () => {
      setOverview(undefined)
      setFailed(false)
      setManual(UNREAD)
    },
    actions: {
      update: { when: hasManual, run: () => update(item()), label: () => (panel() === undefined ? 'atualizar' : updateOf(panel()!, item()).label) },
      'new-module': { when: hasManual, run: askModule, label: () => `novo módulo ${costOf(1)}` },
      benchmark: { when: hasManual, run: askBenchmark },
      create: { when: () => isFree() && manual().result?.kind === 'none', run: () => agent.ask(manualAsk('criar')), label: () => `criar manual · cada módulo ${costOf(1)}` },
      index: {
        when: hasManual,
        run: () => (ui.confirmed('manual-index') ? rebuildIndex() : undefined),
        label: () => (ui.state.armed === 'manual-index' ? `${ui.state.armedBy} de novo regenera o índice` : 'índice'),
      },
      browse: { when: hasManual, run: () => (panel() === undefined ? undefined : openPage(pageOf(panel()!, item()))) },
    } satisfies Record<string, Action>,
  }
}
