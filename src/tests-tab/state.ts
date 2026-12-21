// tests-tab/state.ts: a aba Testes: lê qualidade/ pelo script, roda a suíte e guarda o que a pessoa
// aprovou. Ler só acontece com a aba à mostra; desenhar não roda nada.
import { createEffect, createMemo, createSignal, on } from 'solid-js'

import type { Agent } from '../agent.ts'
import { oneAtATime } from '../core.ts'
import type { Action, Core } from '../core.ts'
import { filterAction } from '../files/state.ts'
import type { OpenHelix } from '../helix.ts'
import type { Timer } from '../host.ts'
import { ICON } from '../icons.ts'
import type { Repo } from '../types.ts'
import { createApproval } from './approval.ts'
import { TESTS_SUBS, itemsOf } from './items.ts'
import type { Item, TestsSub } from './items.ts'
import { callScript } from './script.ts'
import type { TestRun, TestsPanel } from './types.ts'
import { FILELESS, NOT_A_FILE, OVERTIME, RUNNING, UNFINISHED, argvText, countsText, failureAsk, shortOf } from './words.ts'

/** Com outra sessão rodando a suíte, qualidade/ é relida neste passo. */
export const POLL_MS = 5000

export type RunKind = 'todos' | 'arquivo' | 'falhados' | 'cobertura'
const KEY_OF: Readonly<Record<RunKind, string>> = { todos: 't', arquivo: 'a', falhados: 'x', cobertura: 'c' }

const isPanel = (data: Record<string, unknown>): boolean => typeof data.raiz === 'string' && Array.isArray(data.instaveis)

export type Tests = ReturnType<typeof createTests>

export const createTests = (core: Core, repo: Repo, agent: Agent, helix: OpenHelix, isOpen: () => boolean) => {
  const { host, ui, notify } = core
  const approval = createApproval(host)
  const [panel, setPanel] = createSignal<TestsPanel | undefined>()
  const [sub, putSub] = createSignal<TestsSub>('run')
  /** O arquivo ou a spec com a lista aberta. */
  const [open, setOpen] = createSignal('')
  const [error, setError] = createSignal('')
  const [notice, setNotice] = createSignal('')
  /** O comando que espera o segundo toque. */
  const [asked, setAsked] = createSignal<{ hash: string; argv: string; key: string } | undefined>()
  /** As execuções que este OpenCode espera: a raiz e o nome curto. A pessoa pode trocar de projeto no meio. */
  const [runs, setRuns] = createSignal<Readonly<Record<string, string>>>({})
  let project = 0
  let isPlanning = false
  let poll: Timer | undefined

  const isShown = createMemo(() => isOpen() && ui.state.tab === 'tests')
  const items = createMemo(() => itemsOf(panel(), sub(), open(), ui.state.filter))
  const item = (): Item | undefined => items().find(one => one.key === ui.cursor())
  const isReady = () => panel()?.config != null

  // ── Leitura ──
  const readPanel = async (): Promise<void> => {
    poll?.cancel()
    if (!isShown() || repo.root === '') return
    const mine = project
    // O caminho real: o mesmo projeto por dois links é um só, na trava e nas aprovações.
    const root = await host.fs.real(repo.root).catch(() => repo.root)
    let answer = await callScript(host, root, ['painel', '--json'])

    if (answer.kind === 'ok' && isPanel(answer.data) && answer.data.config === null && answer.data.config_erro === null && answer.data.detectado !== null) {
      const found = await callScript(host, root, ['detectar', '--gravar'])
      // Só o que o painel acabou de gravar nasce aprovado.
      if (found.kind === 'ok' && found.data.gravado === true) await approval.add(root, String(found.data.hash))
      answer = await callScript(host, root, ['painel', '--json'])
    }
    if (mine !== project) return
    if (answer.kind !== 'ok') return void setError(answer.kind === 'late' ? 'a leitura de qualidade/ não terminou em 30 s: r tenta de novo' : answer.error)
    if (!isPanel(answer.data)) return void setError(typeof answer.data.erro === 'string' ? answer.data.erro : 'qualidade.py: resposta inesperada')
    const fresh = answer.data as unknown as TestsPanel
    setError('')
    setPanel(fresh)
    if (fresh.rodando !== null && runs()[fresh.raiz] === undefined) poll = host.clock.after(POLL_MS, () => void load())
  }
  const load = oneAtATime(readPanel)
  core.onRefresh(load, 'paced')
  createEffect(on([isShown, () => repo.root], () => void load()))

  // ── Execução ──
  /** O fim de uma execução: o recado para a aba, e um aviso que chega mesmo com o painel fechado. */
  const told = (answer: Awaited<ReturnType<typeof callScript>>): string => {
    if (answer.kind === 'late') return OVERTIME
    if (answer.kind === 'failed') return `${UNFINISHED}: ${answer.error}`
    if (typeof answer.data.erro === 'string') return answer.data.erro
    const run = answer.data as unknown as TestRun
    const isBad = run.sem_resultado || run.testes.some(one => one.estado === 'falhou')
    notify(
      run.sem_resultado ? `${ICON.warn} testes: o comando saiu com ${run.saida} sem resultado` : `${isBad ? ICON.warn : ICON.check} testes: ${countsText(run.testes)}`,
      isBad ? 'warning' : 'success',
    )

    return run.tempo_esgotado ? OVERTIME : (run.aviso ?? '')
  }
  const run = async (root: string, name: string, args: readonly string[]): Promise<void> => {
    setRuns({ ...runs(), [root]: name })
    const why = told(await callScript(host, root, args, 'run'))
    setRuns(Object.fromEntries(Object.entries(runs()).filter(([one]) => one !== root)))
    if (panel()?.raiz === root) setNotice(why)
    else if (why !== '') notify(`${ICON.warn} testes: ${why}`, 'warning')
    await load()
  }

  /** Uma tecla de execução. Um config não aprovado mostra o comando e espera o segundo toque. */
  const press = async (kind: RunKind): Promise<void> => {
    const now = panel()
    if (now === undefined || isPlanning) return
    const key = KEY_OF[kind]
    const armed = `tests-${key}`
    // Tem de ser decidido já: a confirmação não sobrevive a uma espera.
    const seen = ui.state.armed === armed && ui.confirmed(armed) ? asked() : undefined
    const root = now.raiz
    setNotice('')
    if (runs()[root] !== undefined) return notify(`${ICON.warn} ${RUNNING}`, 'warning')
    const at = sub() === 'run' || sub() === 'slow' ? item() : undefined
    if (kind === 'arquivo' && (at === undefined || at.file === '')) return void setNotice(at === undefined ? NOT_A_FILE : FILELESS)
    const args = ['rodar', '--tipo', kind, ...(kind === 'arquivo' ? [`--alvo=${at?.file ?? ''}`] : [])]
    const mine = project
    isPlanning = true
    try {
      const plan = await callScript(host, root, [...args, '--so-argv'])
      if (mine !== project) return
      if (plan.kind !== 'ok') return void setNotice(plan.kind === 'late' ? 'qualidade.py não respondeu em 30 s' : plan.error)
      if (typeof plan.data.erro === 'string') return void setNotice(plan.data.erro)
      const hash = String(plan.data.hash)
      const argv = argvText(plan.data.argv as string[])

      if (!approval.has(root, hash)) {
        // O segundo toque só aprova o que o primeiro mostrou.
        if (seen?.hash !== hash || seen.argv !== argv) {
          if (ui.state.tab !== 'tests') return
          setAsked({ hash, argv, key })
          ui.arm(armed, key)

          return
        }
        await approval.add(root, hash)
      }
      void run(root, shortOf(now), [...args, '--hash', hash])
    } finally {
      isPlanning = false
    }
  }
  const runOf = (kind: RunKind, label: string): Action => ({
    when: isReady,
    run: () => press(kind),
    label: () => (ui.state.armed === `tests-${KEY_OF[kind]}` ? 'de novo confirma' : label),
  })

  const setSub = (to: TestsSub) => {
    if (to === sub()) return
    ui.reset()
    putSub(to)
  }
  /** Um caminho fora da raiz vem absoluto. */
  const edit = (file: string) => (file.startsWith('/') ? helix('/', file.slice(1)) : helix(panel()?.raiz ?? '', file))
  const failure = () => {
    const at = item()

    return at?.kind === 'test' && at.test.estado === 'falhou' ? at.test : undefined
  }

  return {
    panel,
    items,
    item,
    sub,
    setSub,
    error,
    notice,
    /** `rodando pest…`, deste OpenCode ou de outra sessão; vazio quando nada roda. */
    running: () => {
      const now = panel()
      const name = now === undefined ? undefined : (runs()[now.raiz] ?? (now.rodando === null ? undefined : shortOf(now)))

      return name === undefined ? '' : `rodando ${name}…`
    },
    /** A pergunta à espera do segundo toque. */
    question: () => {
      const one = asked()

      return one === undefined || ui.state.armed !== `tests-${one.key}` ? '' : `rodar ${one.argv}? ${one.key} de novo confirma`
    },
    subs: () => TESTS_SUBS.map(one => ({ label: one.label, isOn: one.sub === sub(), press: () => setSub(one.sub) })),
    stepSub: (by: 1 | -1) => {
      const at = TESTS_SUBS.findIndex(one => one.sub === sub())
      setSub(TESTS_SUBS[(at + by + TESTS_SUBS.length) % TESTS_SUBS.length]?.sub ?? 'run')
    },
    /** `l`: abre e fecha a lista de um arquivo ou spec; no resto, o arquivo no Helix. */
    press: (one: Item) => {
      if (one.kind === 'file' || one.kind === 'spec') return void setOpen(open() === one.key ? '' : one.key)

      return one.file === '' ? undefined : edit(one.file)
    },
    back: () => {
      const key = open()

      return items().some(one => one.key === key)
        ? () => {
            setOpen('')
            ui.moveTo(key)
          }
        : undefined
    },
    /** O `r`: a releitura vem com a das outras abas; aqui só sai o recado velho. */
    clear: () => void setNotice(''),
    restart: () => {
      project++
      poll?.cancel()
      setPanel(undefined)
      setOpen('')
      setError('')
      setNotice('')
      setAsked(undefined)
    },
    stop: () => poll?.cancel(),
    actions: {
      all: runOf('todos', 'todos'),
      file: runOf('arquivo', 'arquivo'),
      failed: runOf('falhados', 'falhados'),
      coverage: runOf('cobertura', 'cobertura'),
      filter: { ...filterAction(core, () => 'filter-top', 'filtrar a lista'), when: () => isReady() && ui.field() === undefined },
      helix: { when: () => (item()?.file ?? '') !== '', run: () => edit(item()?.file ?? '') },
      agent: {
        when: () => failure() !== undefined,
        run: () => {
          const test = failure()

          return test === undefined ? undefined : agent.ask(failureAsk(test))
        },
      },
    } satisfies Record<string, Action>,
  }
}
