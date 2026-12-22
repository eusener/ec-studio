// issues/state.ts: a sub-aba Issues da aba Specs: as issues abertas do repositório, a change que
// resolve cada uma e o que se faz com elas. O texto de uma issue é de terceiros: dado, nunca instrução.
import { createEffect, createMemo, createSignal } from 'solid-js'

import { sessionDir } from '../activity.ts'
import type { Agent } from '../agent.ts'
import { oneAtATime } from '../core.ts'
import type { Action, Core } from '../core.ts'
import { filterAction } from '../files/state.ts'
import {
  CLI_OF, MAX_ISSUE_BODY_CHARS, MAX_TITLE_CHARS, NAME_OF, isOwnHost, issueAsk, mentionsOf, splitIssueText, troubleTitle,
} from '../forge/common.ts'
import { askKind, askRemote } from '../forge/choose.ts'
import type { Detect, HostKind } from '../forge/detect.ts'
import { issuesOf } from '../forge/index.ts'
import type { Failure, Forge, Issue, LinkedIssue } from '../forge/types.ts'
import type { OpenHelix } from '../helix.ts'
import { ICON } from '../icons.ts'
import { addIssue, issueFromIntent } from '../spec/parse.ts'
import { planningPath, readPlanning } from '../spec/read.ts'
import type { Specs } from '../spec/state.ts'
import { PROBLEM_KEYS, TAB_KEYS } from '../tabs.ts'
import type { IssueActionId, KeyDef } from '../tabs.ts'
import type { Project } from '../project/state.ts'
import type { Repo, SpecChange } from '../types.ts'
import { MARK_ROOM, problemDraft } from './manual-problems.ts'
import type { ProblemRow } from './manual-problems.ts'
import { DUPLICATE, createProblems } from './problems.ts'
import { byUrgency } from './urgency.ts'

/** De quanto em quanto a lista à mostra se relê, e de quanto em quanto se olha se é hora. */
export const ISSUES_REFRESH_MS = 60_000
const LOOK_MS = 5000
/** As issues ligadas fora da lista que cada leitura busca uma a uma. */
export const MAX_LINKED_READS = 10
/** O título dentro da pergunta de publicar. */
const LABEL_TITLE_CHARS = 40
export const DRAFT_FIELD = 'issue-draft'

export type IssuesState = {
  isRead: boolean
  isLoading: boolean
  /** O provedor já respondeu pelo repositório: dá para agir nele. */
  isReady: boolean
  project: string
  remotes: string[]
  goneRemote: string
  forge: Forge | undefined
  isPreset: boolean
  failure: Failure
  error: string
  issues: Issue[]
  hasMore: boolean
  /** As issues ligadas que não estão entre as abertas. */
  linked: Readonly<Record<number, LinkedIssue>>
}
const EMPTY: IssuesState = {
  isRead: false, isLoading: false, isReady: false, project: '', remotes: [], goneRemote: '', forge: undefined, isPreset: false,
  failure: '', error: '', issues: [], hasMore: false, linked: {},
}

/** As changes que citam uma issue; as arquivadas, com a data. */
export type IssueLink = { active: string[]; archived: { name: string; date: string }[] }
const NO_LINK: IssueLink = { active: [], archived: [] }

const closeComment = (change: string): string => `Resolvida pela change OpenSpec \`${change}\` (arquivada).`

/** Todas arquivadas, e a issue sem novidade depois da última: a data da pasta pode ser a local ou a UTC. */
export const isResolved = (issue: Pick<Issue, 'updatedAt'>, link: IssueLink): boolean => {
  const latest = link.archived.map(one => one.date).sort().at(-1) ?? ''
  if (link.active.length > 0 || latest === '') return false
  const at = new Date(issue.updatedAt)
  const local = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`

  return issue.updatedAt.slice(0, 10) <= latest || local <= latest
}

/** O rascunho da issue nova: de uma change, de um problema do manual, ou da sub-aba (`origin` vazio). */
type Draft = {
  origin: string
  root: string
  text: string
  problem?: ProblemRow
  /** A issue que o problema já tinha quando a pessoa aceitou criar outra. */
  known?: number
}
const NO_DRAFT: Draft = { origin: '', root: '', text: '' }
/** Uma issue criada cujo número não entrou no INTENT.md, que tinha `before`. */
type Todo = { number: number; before: number[] }

export type Issues = ReturnType<typeof createIssues>

export const createIssues = (core: Core, git: Repo, specs: Specs, project: Project, agent: Agent, helix: OpenHelix, detect: Detect, isOpen: () => boolean) => {
  const { host, ui, busy, notify } = core
  const [state, setState] = createSignal<IssuesState>(EMPTY)
  const patch = (some: Partial<IssuesState>) => setState(was => ({ ...was, ...some }))
  const [closeErrors, setCloseErrors] = createSignal<Readonly<Record<number, string>>>({})
  const [comments, setComments] = createSignal<Readonly<Record<number, string>>>({})
  const [draft, setDraft] = createSignal<Draft>(NO_DRAFT)
  const [isCreating, setCreating] = createSignal(false)
  const [todos, setTodos] = createSignal<Readonly<Record<string, readonly Todo[]>>>({})
  /** As issues prontas para fechar que o aviso mostra. */
  const [notice, setNotice] = createSignal<readonly number[]>([])

  const isHere = () => ui.state.tab === 'spec' && ui.state.specSub === 'issues'
  const isSeen = () => isHere() && isOpen()
  const cli = () => CLI_OF[state().forge?.kind ?? 'github']
  const provider = () => NAME_OF[state().forge?.kind ?? 'github']
  const repo = () => state().forge?.repo ?? ''
  const ops = (forge: Forge) => issuesOf(host, host.session.cwd(), forge)
  const warn = (text: string) => notify(`${ICON.warn} ${text}`, 'warning')

  // ── Vínculos ──
  const links = createMemo(() => {
    const all = new Map<number, IssueLink>()
    const at = (number: number): IssueLink => {
      const link = all.get(number) ?? { active: [], archived: [] }
      all.set(number, link)

      return link
    }
    for (const change of specs.project.changes) for (const number of change.issues) at(number).active.push(change.name)
    for (const { name, date, issues } of specs.project.archived) for (const number of issues) at(number).archived.push({ name, date })
    for (const link of all.values()) link.active.sort()

    return all
  })
  const linkOf = (number: number): IssueLink => links().get(number) ?? NO_LINK
  const canClose = (issue: Issue): boolean => {
    const link = linkOf(issue.number)

    // Uma que já falhou continua oferecida: o comentário dela mudou a data da issue.
    return isResolved(issue, link) || (closeErrors()[issue.number] !== undefined && link.active.length === 0 && link.archived.length > 0)
  }

  /** As issues que changes ativas citam e que não estão entre as abertas. */
  const outside = (open: readonly Issue[]): number[] => {
    const numbers = new Set(open.map(one => one.number))

    return [...links()].filter(([number, link]) => link.active.length > 0 && !numbers.has(number)).map(([number]) => number).slice(0, MAX_LINKED_READS)
  }

  // ── Lista ──
  const ordered = createMemo(() => byUrgency(state().issues))
  const shown = createMemo(() => {
    const text = isHere() ? ui.state.filter.trim().toLowerCase().replace(/^#/, '') : ''

    return text === '' ? ordered() : ordered().filter(one => one.title.toLowerCase().includes(text) || String(one.number) === text)
  })
  const current = (): Issue | undefined => {
    const number = isHere() ? Number(/^issue:(\d+)$/.exec(ui.cursor())?.[1] ?? 0) : 0

    return number === 0 ? undefined : shown().find(one => one.number === number)
  }

  // ── Leitura ──
  let readAt = 0
  let isFreshCheck = false
  const readNow = async (cwd: string): Promise<Partial<IssuesState>> => {
    const found = await detect.find(cwd)
    const { project, remotes, goneRemote } = found
    const around = { project, remotes, goneRemote, isReady: false, isPreset: false, error: '', issues: [], hasMore: false, linked: {} }
    if (found.kind === 'no-repo') return { ...around, forge: undefined, failure: 'no-repo', error: found.error }
    if (found.kind === 'unknown-host') return { ...around, forge: undefined, failure: 'unknown-host', error: found.host }
    const { forge, isPreset } = found
    const was = state()
    /** Uma falha de rede não apaga o que já se via do mesmo repositório. */
    const failed = (error: string): Partial<IssuesState> =>
      was.isReady && was.forge?.host === forge.host && was.forge.remote === forge.remote
        ? { project, remotes, goneRemote, failure: 'failed', error }
        : { ...around, forge, failure: 'failed', error }

    const told = await ops(forge).repo().catch((error: unknown) => ({ failure: 'failed' as const, error: String(error), repo: '' }))
    if (told.failure === 'failed') return failed(told.error)
    const real = { ...forge, repo: told.repo || forge.repo }
    if (told.failure !== '') return { ...around, forge: real, failure: told.failure }
    const listed = await ops(real).list()
    if ('error' in listed) return failed(listed.error)
    const linked = Object.fromEntries(await Promise.all(outside(listed.issues).map(async number => [number, await ops(real).view(number)] as const)))

    return { ...around, forge: real, isPreset, isReady: true, failure: '', issues: listed.issues, hasMore: listed.hasMore, linked }
  }
  const read = oneAtATime(async () => {
    const cwd = host.session.cwd()
    if (isFreshCheck) detect.forget()
    isFreshCheck = false
    readAt = host.clock.now()
    patch({ isLoading: true })
    const fresh = await readNow(cwd).catch((error: unknown): Partial<IssuesState> => ({ failure: 'failed', error: String(error) }))
    // A pasta mudou no meio: `restart` já limpou tudo, e outra leitura virá.
    if (cwd !== host.session.cwd()) return
    patch({ ...fresh, isRead: true, isLoading: false })
    if (fresh.failure !== '') return
    const open = new Set(state().issues.map(one => one.number))
    setCloseErrors(was => Object.fromEntries(Object.entries(was).filter(([number]) => open.has(Number(number)))))
  })
  /** Pergunta de novo também se há CLI e login. */
  const readAfresh = () => {
    isFreshCheck = true

    return read()
  }
  createEffect(() => {
    if (isSeen() && !state().isRead && !state().isLoading) void read()
  })
  // Com a sub-aba à mostra, a própria linha da issue oferece o fechamento.
  createEffect(() => {
    if (isSeen() && notice().length > 0) setNotice([])
  })
  const timer = host.clock.every(LOOK_MS, () => {
    if (isSeen() && !state().isLoading && host.clock.now() - readAt >= ISSUES_REFRESH_MS) void read()
  })

  // ── Aviso de issues prontas ──
  /** As issues que só changes arquivadas citam, na última leitura do OpenSpec. */
  let resolved: Set<number> | undefined
  const noteArchived = async () => {
    if (!specs.project.isProject) return
    const before = resolved
    resolved = new Set([...links()].filter(([, link]) => link.active.length === 0).map(([number]) => number))
    const fresh = before === undefined ? [] : [...resolved].filter(number => !before.has(number)).slice(0, MAX_LINKED_READS)
    if (fresh.length === 0) return
    const cwd = host.session.cwd()
    let forge = state().isReady ? state().forge : undefined

    if (forge === undefined) {
      const found = await detect.find(cwd)
      if (found.kind !== 'forge') return
      forge = found.forge
    }
    const from = ops(forge)
    const told = await Promise.all(fresh.map(from.view))
    if (cwd !== host.session.cwd()) return
    setNotice(was => [...new Set([...was, ...told.filter(one => one.state === 'open').map(one => one.number)])])
  }
  specs.onRead(() => {
    void noteArchived()
    // As changes podem chegar depois das issues, ou passar a citar outra: falta saber dessas.
    const { isReady, issues, linked } = state()
    if (isSeen() && isReady && outside(issues).some(number => linked[number] === undefined)) void read()
  })

  // ── Problemas do manual ──
  const problems = createProblems(core, git, project, { state, isHere, isSeen, isCreating, read })

  // ── Perguntas: o tipo do host e o remoto ──
  const settle = async (save: Promise<unknown>) => {
    await save
    setState({ ...EMPTY, isLoading: true })
    await readAfresh()
  }
  const setKind = (name: string, kind: HostKind) => settle(detect.setHost(state().project, name, kind))
  // A escolha feita no CI: a lista daqui volta a ser lida quando for aberta.
  detect.onChange(() => {
    if (!isSeen()) setState(EMPTY)
  })

  // ── Ações da issue do cursor ──
  const toChange = (number: number) => {
    const name = linkOf(number).active[0]

    return name === undefined ? warn(`nenhuma change ativa cita a #${number}`) : specs.openChange(name)
  }
  const browse = (number?: number) => {
    const { forge } = state()
    if (forge === undefined) return
    // Sem esperar: o CLI pode ficar preso ao navegador que ele abre.
    void ops(forge).browse(number).then(ran => ran.isLate !== true && core.fail(cli(), ran))
  }
  const reading = new Set<number>()
  /** `e`: a issue e os comentários dela num arquivo da sessão, fora do repositório. */
  const toHelix = async () => {
    const issue = current()
    const { forge } = state()
    if (issue === undefined || forge === undefined || reading.has(issue.number)) return
    const { number } = issue
    reading.add(number)
    await busy(`lendo #${number}…`, async () => {
      try {
        const told = await ops(forge).read(number)
        if ('error' in told) return warn(`${cli()}: ${told.error}`)
        const dir = `${sessionDir(host, host.session.id())}/issues`
        await host.fs.write(`${dir}/issue-${number}.md`, told.text)

        return await helix(dir, `issue-${number}.md`)
      } finally {
        reading.delete(number)
      }
    })
  }
  const fetching = new Set<number>()
  const newChange = async () => {
    const issue = current()
    const { forge } = state()
    if (issue === undefined || forge === undefined || fetching.has(issue.number)) return
    const key = `new-issue-change:${issue.number}`
    const isLinked = linkOf(issue.number).active.length > 0
    const typed = host.prompt.read()?.trim() ?? ''

    if ((isLinked || typed !== '') && !ui.confirmed(key)) {
      warn(isLinked ? `${changesOf(issue.number)}: ${ui.ask(key, '', 'nova change')}` : ui.ask(key, '', 'substituir rascunho'))

      return
    }
    fetching.add(issue.number)
    const told = await ops(forge).body(issue.number).finally(() => fetching.delete(issue.number))
    if ('error' in told) return warn(`${cli()}: ${told.error}`)
    if ((host.prompt.read()?.trim() ?? '') !== typed) return warn('o prompt mudou enquanto a issue era lida: tecle n de novo')
    await agent.replace(issueAsk(issue, told.text, NAME_OF[forge.kind]))
    notify(`${ICON.bolt} pedido da #${issue.number} no prompt: revise e envie`)
  }
  const changesOf = (number: number): string => `#${number} já tem ${linkOf(number).active.join(', ')}`

  let isPosting = false
  const commentField = (number: number) => `issue-comment:${number}`
  const setComment = (number: number, text: string) => setComments(was => ({ ...was, [number]: text }))
  const comment = () => {
    const issue = current()
    const { forge } = state()
    if (issue === undefined || forge === undefined || isPosting) return undefined
    const { number } = issue
    const key = `comment:${number}`
    if (ui.state.armed === key && ui.confirmed(key)) return publishComment(forge, number)
    const id = commentField(number)

    return ui.openField(
      {
        id,
        at: `issue:${number}`,
        label: `comentário em #${number}`,
        placeholder: 'o que dizer na issue?',
        rows: 3,
        submit: text => {
          setComment(number, text)
          ui.moveTo(`issue:${number}`)
          if (text.trim() !== '') ui.arm(key, 'c')
        },
      },
      // O que ficou digitado num campo abandonado vale mais que o guardado.
      ui.drafts.get(id) ?? comments()[number] ?? '',
    )
  }
  const publishComment = async (forge: Forge, number: number) => {
    isPosting = true
    await busy(`comentando em #${number}…`, async () => {
      try {
        const error = await ops(forge).comment(number, comments()[number] ?? '')
        if (error !== '') return warn(`${cli()}: ${error}`)
        setComment(number, '')
        notify(`${ICON.check} comentário publicado em #${number}`, 'success')
      } finally {
        isPosting = false
      }

      return read()
    })
  }

  /** O que já recebeu o comentário de fechamento: tentar de novo não comenta outra vez. */
  const commented = new Set<string>()
  const closing = new Set<number>()
  const close = async () => {
    const issue = current()
    const { forge } = state()
    if (issue === undefined || forge === undefined || !canClose(issue) || closing.has(issue.number)) return
    const { number } = issue
    if (!ui.confirmed(`close:${number}`)) return
    const change = [...linkOf(number).archived].sort((one, other) => one.date.localeCompare(other.date)).at(-1)?.name ?? ''
    const mark = `${forge.host}/${forge.repo}#${number} ${change}`
    closing.add(number)

    await busy(`fechando #${number}…`, async () => {
      try {
        const on = ops(forge)
        const isClosed = (await on.view(number)).state === 'closed'
        let error = isClosed || commented.has(mark) ? '' : await on.comment(number, closeComment(change))
        if (error === '' && !isClosed) {
          commented.add(mark)
          error = await on.close(number)
        }
        setCloseErrors(({ [number]: _, ...others }) => (error === '' ? others : { ...others, [number]: error }))
        if (error !== '') warn(`#${number}: ${error}`)
        else {
          patch({ issues: state().issues.filter(one => one.number !== number) })
          notify(`${ICON.check} #${number} ${isClosed ? 'já estava fechada' : 'fechada'}`, 'success')
        }
      } finally {
        closing.delete(number)
      }

      return read()
    })
  }

  // ── Issue nova ──
  /** O texto do rascunho, com o que ficou digitado num campo abandonado. */
  const drafted = (): string => ui.drafts.get(DRAFT_FIELD) ?? draft().text
  const armKey = (origin: string) => `issue-new:${origin}`
  const replaceKey = (origin: string) => `issue-replace:${origin}`
  /** Por que não se pode criar uma issue agora; vazio quando se pode. */
  const blocked = (): string => {
    const now = state()

    return now.isReady ? '' : now.failure === '' ? 'as issues ainda não foram lidas' : troubleTitle(now)
  }
  const publishAsk = (): string => {
    const { origin, text, problem } = draft()
    const { title, body } = splitIssueText(text)
    const short = title.length > LABEL_TITLE_CHARS ? `${title.slice(0, LABEL_TITLE_CHARS)}…` : title
    // O texto do manual vai em blocos de código, em que o provedor não lê menções.
    const people = mentionsOf(problem === undefined ? `${title}\n${body}` : body.replace(/^(`{3,})[^`\n]*\n[^]*?\n\1$/gm, ''))

    return `publicar issue "${short}" em ${repo()}${origin === '' || problem !== undefined ? '' : ` e ligar a ${origin}`}? a de novo${people.length === 0 ? '' : ` · menciona ${people.join(', ')}`}`
  }
  const keep = (kept: Draft) => {
    const { origin, text, problem } = kept
    const limit = MAX_ISSUE_BODY_CHARS - (problem === undefined ? 0 : MARK_ROOM)
    setDraft(kept)
    ui.moveTo(problem === undefined ? 'new-issue' : `prob:${problem.id}`)
    const { title, body } = splitIssueText(text)
    if (title === '') return warn('falta o título')
    if (title.length > MAX_TITLE_CHARS) return warn(`o título passa de ${MAX_TITLE_CHARS} caracteres (${title.length})`)
    if (body.length > limit) return warn(`o corpo passa de ${limit} caracteres (${body.length})`)
    ui.arm(armKey(origin), 'a')

    return warn(publishAsk())
  }
  const openDraft = async (change: SpecChange | undefined) => {
    const origin = change?.name ?? ''
    const root = change?.root ?? ''
    const { tab, specSub } = ui.state
    if (blocked() !== '') await readAfresh()
    // Quem já foi a outro lugar não perde o teclado para o campo.
    if (ui.state.tab !== tab || ui.state.specSub !== specSub || ui.field() !== undefined || ui.menu() !== undefined) return
    if (blocked() !== '') return warn(blocked())
    const old = drafted()
    const isSame = draft().origin === origin && old.trim() !== ''
    const text = isSame || change === undefined ? (isSame ? old : '') : issueFromIntent(origin, await readPlanning(host, root, 'INTENT.md'))
    openText({ origin, root, text: isSame ? old : '' }, text, 'new-issue', origin === '' ? `issue nova em ${repo()}` : `issue nova de ${origin}`)
  }
  const openText = (one: Draft, text: string, at: string, label: string) => {
    setDraft(one)
    ui.openField(
      { id: DRAFT_FIELD, at, label, placeholder: 'título na primeira linha, depois o corpo', rows: 10, submit: typed => void keep({ ...one, text: typed }) },
      text,
    )
  }
  /** `a` num problema do manual: nada antes de conferir as issues que já existem. */
  const problemIssue = (row: ProblemRow) => {
    const origin = `manual:${row.id}`
    const why = blocked() || problems.block() || (problems.progress() === '' ? '' : 'um lote está criando as issues: espere ele terminar')
    if (isCreating()) return undefined
    if (why !== '') return warn(why)
    if (ui.state.armed === armKey(origin) && ui.confirmed(armKey(origin))) return publish()
    const linked = problems.linkOf(row.id)
    const isOther = draft().origin !== origin && drafted().trim() !== ''

    // Quem está trocando o rascunho já disse que quer outra issue.
    if (linked !== undefined && ui.state.armed !== replaceKey(origin) && !ui.confirmed(`${DUPLICATE}${row.id}`)) return warn(problems.duplicateAsk(row.id))
    if (isOther && !ui.confirmed(replaceKey(origin))) return warn(ui.ask(replaceKey(origin), '', 'substituir rascunho'))
    const isSame = !isOther && drafted().trim() !== ''

    return openText(
      { origin, root: '', text: isSame ? drafted() : '', problem: row, known: linked?.number ?? 0 },
      isSame ? drafted() : problemDraft(row),
      `prob:${row.id}`,
      `issue do problema em ${repo()}`,
    )
  }
  const newIssue = () => {
    if (problems.isListed()) return problems.current() === undefined ? undefined : problemIssue(problems.current()!)
    const change = isHere() ? undefined : specs.current()
    const origin = change?.name ?? ''
    if (isCreating() || (!isHere() && change === undefined)) return undefined
    if (ui.state.armed === armKey(origin) && ui.confirmed(armKey(origin))) return publish()

    if (draft().origin !== origin && drafted().trim() !== '' && !ui.confirmed(replaceKey(origin))) {
      return warn(ui.ask(replaceKey(origin), '', 'substituir rascunho'))
    }

    return openDraft(change)
  }
  /** Grava o número no INTENT.md, relido agora; falso quando ele não entrou. */
  const link = async (origin: string, root: string, number: number): Promise<boolean> => {
    const editing = specs.edit()
    if (number <= 0 || (editing?.change === origin && editing.file === 'INTENT.md')) return false
    try {
      const path = await planningPath(host, root, 'INTENT.md')
      if (path === undefined) return false
      const text = await host.fs.read(path)
      const next = addIssue(text, number)
      if (next === undefined) return false
      if (next !== text) await host.fs.write(path, next)

      return true
    } catch {
      return false
    }
  }
  const publishProblem = async (forge: Forge, { text, known }: Draft, row: ProblemRow) => {
    setCreating(true)
    await busy(`criando a issue em ${forge.repo}…`, async () => {
      try {
        await problems.readLinks()
        const why = problems.block()
        if (why !== '') return warn(why)
        const linked = problems.linkOf(row.id)
        if (linked !== undefined && linked.number !== known) return warn(`já tem #${linked.number}`)
        const { title, body } = splitIssueText(text)
        const made = await problems.create(ops(forge), forge, row, title, body)
        if ('error' in made) return warn(`${CLI_OF[forge.kind]}: ${made.error}`)
        setDraft(NO_DRAFT)
        ui.drafts.delete(DRAFT_FIELD)
        notify(`${ICON.check} ${made.number > 0 ? `issue #${made.number} criada` : `issue criada, mas o ${CLI_OF[forge.kind]} não disse o número`}`, 'success')
      } finally {
        setCreating(false)
      }
      await Promise.all([read(), problems.readLinks()])
    })
  }
  const publish = async () => {
    const { origin, root, text, problem } = draft()
    const { forge } = state()
    if (forge === undefined) return
    if (problem !== undefined) return publishProblem(forge, draft(), problem)
    const { title, body } = splitIssueText(text)
    setCreating(true)

    await busy(`criando a issue em ${forge.repo}…`, async () => {
      let number = 0
      try {
        const made = await ops(forge).create(title, body)
        if ('error' in made) return warn(`${cli()}: ${made.error}`)
        number = made.number
        setDraft(NO_DRAFT)
        ui.drafts.delete(DRAFT_FIELD)
        const isLinked = origin === '' || (await link(origin, root, number))
        const told = number > 0 ? `issue #${number} criada` : `issue criada, mas o ${cli()} não disse o número`

        if (isLinked) notify(`${ICON.check} ${told}`, 'success')
        else {
          const before = specs.project.changes.find(one => one.name === origin)?.issues ?? []
          setTodos(was => ({ ...was, [origin]: [...(was[origin] ?? []), { number, before: [...before] }] }))
          warn(`${told}: ${number > 0 ? `#${number} precisa` : 'o número precisa'} entrar em issues do INTENT.md de ${origin} à mão`)
        }
      } finally {
        setCreating(false)
      }
      await read()
      if (origin !== '' || number === 0 || !isHere() || ui.field() !== undefined || ui.menu() !== undefined) return
      ui.set({ filter: '' })
      ui.moveTo(`issue:${number}`)
    })
  }
  /** O que falta pôr à mão no INTENT.md de uma change, até a leitura dele trazer o número. */
  const todoOf = (change: SpecChange): string[] =>
    (todos()[change.name] ?? [])
      .filter(({ number, before }) => (number > 0 ? !change.issues.includes(number) : change.issues.every(one => before.includes(one))))
      .map(({ number }) => (number > 0 ? `#${number} criada: acrescente ${number} em issues do INTENT.md` : 'issue criada sem número: acrescente-o em issues do INTENT.md'))

  const isFree = () => ui.field() === undefined && ui.menu() === undefined
  const newIssueLabel = () =>
    ui.state.armed.startsWith('issue-new:') ? 'publicar? a de novo'
    : ui.state.armed.startsWith('issue-replace:') ? 'substituir rascunho? a de novo'
    : ui.state.armed.startsWith(DUPLICATE) ? 'nova issue? a de novo'
    : 'nova issue'
  const onIssue = () => isFree() && current() !== undefined
  const asked = (kind: string, label: string, action?: string) => () => ui.ask(`${kind}:${current()?.number}`, label, action)

  return {
    state,
    provider,
    notice,
    dismiss: () => setNotice([]),
    linkOf,
    canClose,
    closeErrors,
    comments,
    shown,
    current,
    toChange,
    setKind,
    blocked,
    todoOf,
    problems,
    /** As teclas da lista de problemas; nas Issues, as da aba, com `m` só quando ele vale. */
    keys: (): readonly KeyDef[] | undefined =>
      problems.isListed() ? PROBLEM_KEYS : isHere() && problems.total() > 0 ? undefined : TAB_KEYS.spec.filter(one => one.id !== 'problems'),
    stop: () => {
      timer.cancel()
      problems.stop()
    },
    /** O `r`, só com a sub-aba à mostra: na lista de problemas, o manual e as issues ligadas. */
    reload: () => (!isSeen() ? undefined : problems.isListed() ? problems.reload() : readAfresh()),
    restart: () => {
      detect.forget()
      resolved = undefined
      commented.clear()
      setNotice([])
      setComments({})
      setCloseErrors({})
      setTodos({})
      setDraft(NO_DRAFT)
      problems.restart()
      for (const id of [...ui.drafts.keys()]) if (id === DRAFT_FIELD || id.startsWith('issue-comment:')) ui.drafts.delete(id)
      setState(EMPTY)
    },
    /** O estado de uma issue ligada a uma change; undefined enquanto ninguém o leu. */
    known: (number: number): Pick<LinkedIssue, 'title' | 'state'> | undefined => {
      const open = state().issues.find(one => one.number === number)

      return open === undefined ? state().linked[number] : { title: open.title, state: 'open' }
    },
    /** Do Detalhe: a fechada abre no navegador; as outras, na sub-aba. */
    openLinked: (number: number) => {
      const known = state().linked[number]
      if (known?.state === 'closed') return browse(number)
      if (known?.state === 'missing') return warn(`#${number} não existe em ${repo()}`)
      problems.hide()

      return specs.setSub('issues', `issue:${number}`)
    },
    openNotice: () => {
      problems.hide()

      return specs.setSub('issues', `issue:${notice()[0]}`)
    },
    /** O rascunho desta origem, para a tela: a pergunta armada, ou o título guardado. */
    draftOf: (origin: string): { text: string; isArmed: boolean } | undefined => {
      if (ui.state.armed === replaceKey(origin)) return { text: ui.ask(replaceKey(origin), '', 'substituir rascunho'), isArmed: true }
      if (draft().origin !== origin || ui.field()?.id === DRAFT_FIELD) return undefined
      if (ui.state.armed === armKey(origin)) return { text: publishAsk(), isArmed: true }
      const { title } = splitIssueText(draft().text)

      return title === '' ? undefined : { text: `rascunho guardado: ${title}`, isArmed: false }
    },
    problemActions: {
      ...problems.actions,
      'new-issue': { when: () => isFree() && problems.current() !== undefined, run: newIssue, label: newIssueLabel },
    } satisfies Record<string, Action>,
    actions: {
      problems: { when: () => isFree() && isHere() && problems.total() > 0, run: problems.open },
      'new-issue': {
        when: () => isFree() && (isHere() || ((ui.state.specSub === 'changes' || ui.state.specSub === 'detail') && specs.project.isProject && specs.current() !== undefined && specs.edit() === undefined)),
        run: newIssue,
        label: newIssueLabel,
      },
      new: {
        when: onIssue,
        run: newChange,
        label: () => asked('new-issue-change', 'nova change', linkOf(current()?.number ?? 0).active.length > 0 ? 'nova change' : 'substituir rascunho')(),
      },
      helix: { when: onIssue, run: toHelix },
      browse: { when: () => isFree() && state().isReady, run: () => browse(current()?.number) },
      comment: { when: onIssue, run: comment, label: asked('comment', 'comentar', 'publicar') },
      apply: { when: () => onIssue() && canClose(current()!), run: close, label: asked('close', 'fechar') },
      filter: { ...filterAction(core, () => 'filter-top', 'filtrar por título ou número'), when: () => isFree() && state().issues.length > 0 },
      remote: { when: () => isFree() && state().remotes.length > 1, run: () => askRemote(ui, 'vêm as issues', state().remotes, state().forge, name => settle(detect.setRemote(state().project, name))) },
      'host-kind': { when: () => isFree() && isOwnHost(state().forge), run: () => askKind(ui, state().forge?.host ?? '', state().forge, kind => setKind(state().forge?.host ?? '', kind)) },
    } satisfies Record<IssueActionId, Action>,
  }
}
