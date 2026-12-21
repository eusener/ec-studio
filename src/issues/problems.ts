// issues/problems.ts: a lista dos problemas do Manual Técnico dentro das Issues: as issues que já
// existem, a criação de uma e a de um lote. Nada é criado sem antes conferir as que já existem.
import { createEffect, createMemo, createSignal, on } from 'solid-js'

import { oneAtATime } from '../core.ts'
import type { Action, Core } from '../core.ts'
import { filterAction } from '../files/state.ts'
import { CLI_OF, MAX_ISSUE_BODY_CHARS, MAX_LABELLED, NAME_OF, isLimitText, isTimeoutText, splitIssueText } from '../forge/common.ts'
import { issuesOf } from '../forge/index.ts'
import type { Forge, IssueOps } from '../forge/types.ts'
import type { Timer } from '../host.ts'
import { ICON } from '../icons.ts'
import type { Project } from '../project/state.ts'
import type { Repo } from '../types.ts'
import { MANUAL_LABEL, MARK_ROOM, labelsOf, linksOf, markOf, matchesProblem, problemDraft, problemsOf } from './manual-problems.ts'
import type { ProblemLink, ProblemRow } from './manual-problems.ts'
import type { IssuesState } from './state.ts'

/** Entre um problema do lote e o seguinte. */
export const GAP_MS = 2000
/** A espera depois de um limite do provedor, e quantas vezes o mesmo problema é refeito. */
export const LIMIT_WAIT_MS = 60_000
export const LIMIT_RETRIES = 3
/** O começo da chave armada por quem quer outra issue para um problema que já tem uma. */
export const DUPLICATE = 'problem-dup:'

const CHECKING = 'conferindo as issues já criadas…'
const UNCHECKED = 'não consegui conferir as issues já criadas: r tenta de novo'
export const TOO_MANY = `mais de ${MAX_LABELLED} issues com o rótulo ${MANUAL_LABEL.name}: não dá para conferir duplicadas aqui`

type Links = {
  isRead: boolean
  isLoading: boolean
  error: string
  hasMore: boolean
  /** O repositório de onde elas vieram. */
  from: string
  byId: Readonly<Record<string, ProblemLink>>
}
const UNREAD: Links = { isRead: false, isLoading: false, error: '', hasMore: false, from: '', byId: {} }

type Batch = {
  rows: readonly ProblemRow[]
  forge: Forge
  ops: IssueOps
  /** O problema da vez, desde 0. */
  index: number
  retries: number
  /** A última tentativa não respondeu a tempo, e pode ter criado a issue: conferir antes de repetir. */
  isDoubtful: boolean
}

const addressOf = (forge: Forge | undefined): string => (forge === undefined ? '' : `${forge.host}/${forge.repo}`)

export type Problems = ReturnType<typeof createProblems>

type Around = { state: () => IssuesState; isHere: () => boolean; isSeen: () => boolean; isCreating: () => boolean; read: () => Promise<void> }

export const createProblems = (core: Core, git: Repo, project: Project, { state, isHere, isSeen, isCreating, read }: Around) => {
  const { host, ui, notify } = core
  const warn = (text: string) => notify(`${ICON.warn} ${text}`, 'warning')
  const [isOpened, setOpened] = createSignal(false)
  const [stored, setStored] = createSignal<Links>(UNREAD)
  /** As criadas aqui, por repositório e problema: a lista do provedor pode demorar a trazê-las. */
  const [made, setMade] = createSignal<Readonly<Record<string, number>>>({})
  const [progress, setProgress] = createSignal('')

  // ── Os problemas ──
  const [isSameRoot, setSameRoot] = createSignal(false)
  const manualRoot = createMemo(() => project.panel()?.raiz ?? '')
  createEffect(
    on([manualRoot, () => git.root], async ([manual, root]) => {
      const real = await Promise.all([manual, root].map(path => (path === '' ? '' : host.fs.real(path).catch(() => ''))))
      if (manual === manualRoot() && root === git.root) setSameRoot(real[0] !== '' && real[0] === real[1])
    }),
  )
  const all = createMemo((): ProblemRow[] => {
    const panel = project.panel()

    return panel === undefined || !isSameRoot() ? [] : problemsOf(panel)
  })
  /** Quantos o botão mostra; 0 quando ele não vale. */
  const total = () => (state().isReady ? all().length : 0)
  const isListed = () => isOpened() && isHere()
  const shown = createMemo(() => (isListed() && total() > 0 ? all().filter(row => matchesProblem(row, ui.state.filter)) : []))
  const current = (): ProblemRow | undefined => {
    const at = ui.cursor()

    return shown().find(row => `prob:${row.id}` === at)
  }

  createEffect(() => {
    if (isSeen()) project.ensureManual()
  })
  // Sair da sub-aba volta à lista de issues.
  createEffect(() => {
    if (!isHere()) setOpened(false)
  })
  // Sem um cursor, ou com o problema dele fora da lista, vale o primeiro.
  createEffect(() => {
    const [first] = shown()
    const at = ui.state.cursor
    if (first !== undefined && (at === '' || (at.startsWith('prob:') && !shown().some(row => `prob:${row.id}` === at)))) ui.moveTo(`prob:${first.id}`)
  })

  // ── As issues que já existem ──
  const links = (): Links => {
    const now = stored()

    return now.from === addressOf(state().forge) ? now : { ...UNREAD, isLoading: now.isLoading }
  }
  const linkOf = (id: string): ProblemLink | undefined => {
    const number = made()[`${addressOf(state().forge)} ${id}`]

    return links().byId[id] ?? (number === undefined ? undefined : { number, isOpen: true })
  }
  const readLinks = oneAtATime(async () => {
    const { forge, isReady } = state()
    const cwd = host.session.cwd()
    const from = addressOf(forge)
    setStored(was => ({ ...(was.from === from ? was : UNREAD), from, isLoading: true }))
    const told = forge === undefined || !isReady
      ? { error: 'as issues ainda não foram lidas' }
      : await issuesOf(host, cwd, forge).labelled(MANUAL_LABEL.name).catch((error: unknown) => ({ error: String(error) }))
    if (cwd !== host.session.cwd()) return
    setStored(was =>
      'error' in told
        ? { ...was, isRead: true, isLoading: false, error: told.error }
        : { isRead: true, isLoading: false, error: '', hasMore: told.hasMore, from, byId: linksOf(told.issues) },
    )
  })
  /** Por que não se pode criar agora; vazio quando se sabe quais problemas já têm issue. */
  const block = (): string => {
    const { isRead, isLoading, error, hasMore } = links()

    return isLoading || !isRead ? CHECKING : error !== '' ? UNCHECKED : hasMore ? TOO_MANY : ''
  }

  // ── Criar uma ──
  /** Os rótulos já conferidos, por repositório. */
  const labelled = new Set<string>()
  const create = async (ops: IssueOps, forge: Forge, row: ProblemRow, title: string, body: string): Promise<{ number: number } | { error: string; isCreate: boolean }> => {
    const labels = labelsOf(row.urgency)
    const keyOf = (name: string) => `${addressOf(forge)} ${name}`

    for (const label of labels) {
      if (labelled.has(keyOf(label.name))) continue
      const error = await ops.ensureLabel(label)
      if (error !== '') return { error, isCreate: false }
      labelled.add(keyOf(label.name))
    }
    const told = await ops.create(title, `${body}\n\n${markOf(row.id)}`, labels.map(label => label.name))
    if ('error' in told) {
      // Um rótulo pode ter sumido nesse meio-tempo.
      for (const label of labels) labelled.delete(keyOf(label.name))

      return { error: told.error, isCreate: true }
    }
    setMade(was => ({ ...was, [`${addressOf(forge)} ${row.id}`]: told.number }))

    return told
  }

  // ── Criar em lote ──
  let batch: Batch | undefined
  let waiting: Timer | undefined
  const missing = () => shown().filter(row => linkOf(row.id) === undefined)
  const canBatch = () => missing().length > 0 && block() === '' && progress() === '' && !isCreating()
  const batchKey = () => `problems-bulk:${missing().length}`

  const finish = async (hasMade: boolean) => {
    batch = undefined
    setProgress('')
    if (hasMade) await Promise.all([read(), readLinks()])
  }
  const halt = (of: Batch, why: string) => {
    warn(`parou em ${of.index + 1} de ${of.rows.length}: ${why}`)

    return finish(of.index > 0)
  }
  /** O próximo passo, no seu relógio; um lote que já acabou não dá passo nenhum. */
  const later = (of: Batch, ms: number) => {
    waiting = host.clock.after(ms, () => {
      if (batch !== of) return
      void step(of).catch((error: unknown) => (batch === of ? halt(of, String(error)) : undefined))
    })
  }
  const done = (of: Batch) => {
    of.index++
    of.retries = 0
    of.isDoubtful = false
    if (of.index < of.rows.length) {
      setProgress(`criando ${of.index + 1} de ${of.rows.length}…`)

      return later(of, GAP_MS)
    }
    notify(`${ICON.check} ${of.index} ${of.index === 1 ? 'issue criada' : 'issues criadas'}`, 'success')

    return finish(true)
  }
  const limited = (of: Batch) => {
    const provider = NAME_OF[of.forge.kind]
    if (of.retries >= LIMIT_RETRIES) return halt(of, `o ${provider} limitou a criação; i de novo em alguns minutos continua de onde parou`)
    of.retries++
    setProgress(
      `o ${provider} limitou a criação: tento ${of.index + 1} de ${of.rows.length} de novo em ${LIMIT_WAIT_MS / 1000} s (repetição ${of.retries} de ${LIMIT_RETRIES})`,
    )

    return later(of, LIMIT_WAIT_MS)
  }
  const step = async (of: Batch): Promise<unknown> => {
    const row = of.rows[of.index]
    if (row === undefined) return finish(of.index > 0)

    if (of.isDoubtful) {
      await readLinks()
      if (batch !== of) return undefined
      if (linkOf(row.id) !== undefined) return done(of)
      if (isLimitText(links().error)) return limited(of)
      if (block() !== '') return halt(of, block())
      of.isDoubtful = false
    }
    setProgress(`criando ${of.index + 1} de ${of.rows.length}…`)
    const { title, body } = splitIssueText(problemDraft(row))
    const limit = MAX_ISSUE_BODY_CHARS - MARK_ROOM
    if (body.length > limit) return halt(of, `o corpo passa de ${limit} caracteres`)
    const told = await create(of.ops, of.forge, row, title, body)
    if (batch !== of) return undefined
    if ('number' in told) return done(of)
    if (!isLimitText(told.error)) return halt(of, `${CLI_OF[of.forge.kind]}: ${told.error}`)
    of.isDoubtful = told.isCreate && isTimeoutText(told.error)

    return limited(of)
  }
  const createShown = async () => {
    const { forge } = state()
    if (!canBatch() || forge === undefined || !ui.confirmed(batchKey())) return
    const now: Batch = { rows: [], forge, ops: issuesOf(host, host.session.cwd(), forge), index: 0, retries: 0, isDoubtful: false }
    batch = now
    setProgress(CHECKING)
    const wanted = new Set(missing().map(row => row.id))
    await readLinks()
    if (batch !== now) return
    const why = block()
    // O filtro pode ter mudado durante a conferência: vale o que a pessoa confirmou.
    now.rows = all().filter(row => wanted.has(row.id) && linkOf(row.id) === undefined)
    if (why !== '') warn(why)
    if (why !== '' || now.rows.length === 0) return void (await finish(false))
    later(now, 0)
  }

  // ── Entrar e sair ──
  /** Onde a pessoa estava em cada lista. */
  let was = { cursor: '', filter: '' }
  let last = ''
  const reload = () => Promise.all([project.readManual(), readLinks()])
  const open = () => {
    was = { cursor: ui.cursor() === 'problems' ? '' : ui.cursor(), filter: ui.state.filter }
    ui.reset({ cursor: last })
    setOpened(true)
    void reload()
  }
  const leave = () => {
    last = ui.state.cursor
    setOpened(false)
    ui.reset({ cursor: was.cursor })
    ui.set({ filter: was.filter })
  }
  const isFree = () => ui.field() === undefined && ui.menu() === undefined
  const drop = () => {
    waiting?.cancel()
    batch = undefined
    setProgress('')
  }

  return {
    isListed,
    all,
    shown,
    current,
    total,
    links,
    linkOf,
    readLinks,
    block,
    progress,
    create,
    open,
    leave,
    /** Volta às issues sem mexer no cursor. */
    hide: () => setOpened(false),
    reload,
    duplicateAsk: (id: string): string => `já tem #${linkOf(id)?.number}: nova issue? a de novo`,
    /** O botão do lote; undefined quando ele não vale. */
    batchLabel: (): { text: string; isArmed: boolean } | undefined => {
      if (!canBatch()) return undefined
      const count = missing().length
      const isArmed = ui.state.armed === batchKey()
      const some = ui.state.filter.trim() === '' ? '' : ' do filtro'

      return {
        isArmed,
        text: isArmed
          ? `criar ${count} ${count === 1 ? 'issue' : 'issues'} em ${state().forge?.repo}? ${ui.state.armedBy} de novo`
          : count === 1 ? `criar a issue do problema sem issue${some}` : `criar as issues dos ${count} problemas sem issue${some}`,
      }
    },
    createShown,
    restart: () => {
      drop()
      last = ''
      labelled.clear()
      setOpened(false)
      setStored(UNREAD)
    },
    stop: drop,
    actions: {
      problems: { when: isFree, run: leave },
      bulk: { when: () => isFree() && canBatch(), run: createShown, label: () => (ui.state.armed === batchKey() ? `criar ${missing().length}? i de novo` : 'criar em lote') },
      browse: {
        when: () => isFree() && current() !== undefined,
        run: () => project.openPage({ dir: 'modulos', name: current()?.file ?? '' }),
      },
      filter: { ...filterAction(core, () => 'filter-top', 'filtrar por texto, evidência, módulo ou urgência'), when: () => isFree() && total() > 0 },
    } satisfies Record<string, Action>,
  }
}
