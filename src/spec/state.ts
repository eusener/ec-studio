// spec/state.ts: a aba Specs: as changes do OpenSpec, a escolhida, o documento aberto e as ações dela.
import { createEffect, createMemo, createSignal, on } from 'solid-js'
import { createStore, reconcile } from 'solid-js/store'

import { activityFilePath } from '../activity.ts'
import type { Agent } from '../agent.ts'
import { oneAtATime } from '../core.ts'
import type { Action, Core } from '../core.ts'
import { filterAction, matches } from '../files/state.ts'
import type { Branches } from '../git/branches.ts'
import type { OpenHelix } from '../helix.ts'
import { ICON } from '../icons.ts'
import { SPEC_SUBS } from '../tabs.ts'
import type { Activity, Repo, SpecChange, SpecProject, SpecSubTab } from '../types.ts'
import { changeOfBranch, fileLabel, forField, isRunning, resolveSpecFile, toSave } from './parse.ts'
import { EMPTY_ACTIVITY, EMPTY_SPEC_PROJECT, blockersOf, planningPath, readGoal, readPlanning, readSpecProjectState, validateChange } from './read.ts'

/** Acima disto, o documento aparece cortado e só se edita no Helix. */
export const MAX_DOC_CHARS = 90_000
/** De quanto em quanto se olha a atividade do agente, e se relê o OpenSpec, com a aba à mostra. */
export const ACTIVITY_MS = 2000
export const SPEC_REFRESH_MS = 8000
/** Com ela fora da vista, só o resumo e a linha de status dependem da atividade. */
const HIDDEN_MS = 6000

const ARTIFACT_FILES: Readonly<Record<string, string>> = {
  intent: 'INTENT.md', proposal: 'proposal.md', design: 'design.md', tasks: 'tasks.md', review: 'REVIEW.md',
}

export const filesOfArtifact = (change: SpecChange, id: string): string[] =>
  change.files.filter(file => (id === 'specs' ? file.startsWith('specs/') : file === ARTIFACT_FILES[id]))

/** A change em execução primeiro; depois, as mexidas por último. */
export const sortChanges = (changes: readonly SpecChange[], running: string): SpecChange[] => {
  const first = (one: SpecChange) => Number(one.name === running)

  return [...changes].sort((one, other) => first(other) - first(one) || other.lastModified.localeCompare(one.lastModified) || one.name.localeCompare(other.name))
}

export type Doc = { path: string; file: string; text: string | undefined }
/** A edição rápida aberta: o texto que o arquivo tinha ao começar, e se o disco mudou desde então. */
type Edit = { change: string; root: string; file: string; base: string; clash: boolean }
export type Specs = ReturnType<typeof createSpecs>

/** `isShown` diz se o painel está à mostra em algum lugar. */
export const createSpecs = (core: Core, repo: Repo, agent: Agent, helix: OpenHelix, isShown: () => boolean) => {
  const { host, ui, busy, notify } = core
  const [project, setProject] = createStore<SpecProject>(structuredClone(EMPTY_SPEC_PROJECT))
  const [activity, setActivity] = createSignal<Activity>(EMPTY_ACTIVITY)
  /** A change em execução agora; a atividade antiga deixa de contar sem ninguém mexer nela. */
  const [live, setLive] = createSignal('')
  const [selected, setSelected] = createSignal('')
  /** O documento aberto fora do Workbench. */
  const [open, setOpen] = createSignal<{ change: string; file: string } | undefined>()
  const [doc, setDoc] = createSignal<Doc | undefined>()
  const [edit, setEdit] = createSignal<Edit | undefined>()
  /** Os arquivos editados pelo painel e ainda não reconciliados, por change. */
  const [edited, setEdited] = createSignal<Readonly<Record<string, readonly string[]>>>({})
  let branches: Branches | undefined
  /** Quem quer saber de cada leitura do OpenSpec. */
  const readers: (() => unknown)[] = []

  const isHere = () => ui.state.tab === 'spec'
  const isSub = (sub: SpecSubTab) => isHere() && ui.state.specSub === sub
  const all = createMemo(() => sortChanges(project.changes, live()))
  const shown = createMemo(() => all().filter(one => matches(isSub('changes') ? ui.state.filter : '', one.name)))
  const current = createMemo(() => shown().find(one => one.name === selected()) ?? shown()[0])
  const file = () => (open()?.change === current()?.name ? (open()?.file ?? '') : '')
  const under = (prefix: string): string | undefined =>
    isHere() && ui.cursor().startsWith(prefix) ? ui.cursor().slice(prefix.length) : undefined

  // Na lista, a change escolhida é a do cursor.
  createEffect(() => {
    const name = under('change:')
    if (name === undefined) return
    // A lista se reordena sozinha: o cursor fica na change vista, não na primeira linha.
    if (ui.state.cursor === '') ui.set({ cursor: `change:${name}` })
    if (name !== selected()) {
      setSelected(name)
      setOpen(undefined)
    }
  })

  /** O arquivo que o painel mostra: o aberto, ou o do cursor no Workbench. */
  const target = createMemo(() => {
    const change = current()
    if (change === undefined || !isHere()) return undefined
    const artifact = under('artifact:')
    const name = isSub('docs')
      ? core.wide() ? under('doc:') : file()
      : isSub('detail') && artifact !== undefined ? filesOfArtifact(change, artifact)[0] : undefined
    const path = resolveSpecFile(change, name ?? '')

    return name === undefined || path === undefined ? undefined : { path, file: name }
  }, undefined, { equals: (one, other) => one?.path === other?.path })
  const show = async () => {
    const wanted = target()
    const change = current()
    const text = wanted === undefined || change === undefined ? undefined : await readPlanning(host, change.root, wanted.file)
    if (wanted?.path === target()?.path) setDoc(wanted === undefined ? undefined : { ...wanted, text })
  }
  createEffect(() => {
    target()
    void show()
  })

  /** Volta à lista de documentos porque o aberto não existe mais. */
  const gone = (name: string) => {
    setOpen(undefined)
    notify(`${ICON.warn} ${fileLabel(name)} não existe mais`, 'warning')
  }

  // ── Leitura ──
  let lookedAt = 0
  let loadedAt = Number.NEGATIVE_INFINITY
  /** Olha o que o agente está fazendo nesta sessão; verdadeiro quando mudou. */
  const look = async (): Promise<boolean> => {
    const session = host.session.id()
    lookedAt = host.clock.now()
    const told = session === undefined ? undefined : await host.fs.read(activityFilePath(host, session)).catch(() => undefined)
    if (session !== host.session.id()) return false
    let fresh = activity()
    try {
      fresh = { ...EMPTY_ACTIVITY, ...(JSON.parse(told ?? '{}') as Partial<Activity>) }
    } catch {
      // Um arquivo estragado: vale o que já se sabia.
    }
    const was = activity()
    const hasChanged = fresh.at !== was.at || fresh.change !== was.change || fresh.what !== was.what
    if (hasChanged) setActivity(fresh)
    setLive(isRunning(fresh, host.clock.now()) ? fresh.change : '')

    return hasChanged
  }
  const load = oneAtATime(async () => {
    const cwd = host.session.cwd()
    loadedAt = host.clock.now()
    const [fresh] = await Promise.all([readSpecProjectState(host, cwd), look()])
    if (cwd !== host.session.cwd()) return
    setProject(reconcile(fresh, { key: 'name' }))
    const names = new Set(fresh.changes.map(one => one.name))
    if (Object.keys(edited()).some(name => !names.has(name))) {
      setEdited(Object.fromEntries(Object.entries(edited()).filter(([name]) => names.has(name))))
    }
    const reading = open()
    if (reading !== undefined && edit() === undefined && fresh.changes.find(one => one.name === reading.change)?.files.includes(reading.file) !== true) {
      gone(reading.file)
    }
    for (const reader of readers) reader()
    await show()
  })
  core.onRefresh(load, 'paced')
  createEffect(on(host.session.id, () => void look(), { defer: true }))
  const timer = host.clock.every(ACTIVITY_MS, () => {
    const now = host.clock.now()
    const isSeen = isShown() && (isHere() || core.wide())
    if (!isSeen && now - lookedAt < HIDDEN_MS) return
    void look().then(hasChanged => {
      // Meio passo de folga: o relógio nunca bate exatamente nos 8 segundos.
      if (hasChanged || (isSeen && now - loadedAt >= SPEC_REFRESH_MS - ACTIVITY_MS / 2)) void load()
    })
  })

  const locked = () => (edit() === undefined ? '' : 'grave ou cancele a edição antes')
  const guard = (run: () => unknown) => () => {
    if (locked() === '') return run()
    notify(`${ICON.warn} ${locked()}`, 'warning')

    return undefined
  }
  /** Sem OpenSpec no projeto, só as issues têm o que mostrar. */
  const subs = () => SPEC_SUBS.filter(one => project.isProject || one.sub === 'issues')
  const setSub = (sub: SpecSubTab, cursor = '') =>
    guard(() => {
      if (project.isProject || sub === 'issues') ui.reset({ tab: 'spec', specSub: sub, cursor })
    })()
  const openFile = (name: string) =>
    guard(() => {
      const change = current()
      ui.reset({ specSub: 'docs', cursor: `doc:${name}` })
      setOpen(change === undefined || core.wide() ? undefined : { change: change.name, file: name })
    })()
  const mark = (change: string, name: string) =>
    setEdited(was => ({ ...was, [change]: [...new Set([...(was[change] ?? []), name])] }))

  const openChange = (name: string) =>
    guard(() => {
      setSelected(name)
      ui.reset({ specSub: 'detail' })
    })()
  const openArtifact = (id: string) => {
    const files = current() === undefined ? [] : filesOfArtifact(current()!, id)
    if (files.length === 1) return openFile(files[0] ?? '')
    setOpen(undefined)

    return ui.reset({ specSub: 'docs', cursor: `doc:${files[0]}` })
  }

  const send = (ask: (name: string) => string, told: (name: string) => string) => () => {
    const change = current()

    return change === undefined ? undefined : agent.send(ask(change.name), told(change.name))
  }
  const run = send(name => `Use a skill openspec-apply-change para implementar a change "${name}".`, name => `executando ${name}`)
  const apply = () => {
    const change = current()
    if (change === undefined) return undefined
    const blockers = blockersOf(change, project)
    if (blockers.length === 0 || ui.confirmed(`apply:${change.name}`)) return run()

    return notify(`${ICON.lock} ${change.name} depende de ${blockers.join(', ')}`, 'warning')
  }
  const review = send(
    name => `Use a skill ec-studio-review para fazer a revisão elephant-goldfish da change "${name}".`,
    name => `revisão de ${name} pedida`,
  )
  const store = send(name => `Use a skill openspec-archive-change para arquivar a change "${name}".`, name => `arquivando ${name}`)
  const archive = () => (current() !== undefined && ui.confirmed(`archive:${current()!.name}`) ? store() : undefined)
  const validate = () => {
    const change = current()

    return change === undefined
      ? undefined
      : busy(`validando ${change.name}…`, async () => {
          const told = await validateChange(host, project.root, change.name)
          notify(told.message, told.ok ? 'success' : 'warning')
        })
  }
  const pending = (): readonly string[] => edited()[current()?.name ?? ''] ?? []
  const reconcileEdits = () => {
    const change = current()
    const files = pending()
    if (change === undefined || files.length === 0) return undefined
    setEdited(was => Object.fromEntries(Object.entries(was).filter(([name]) => name !== change.name)))

    return agent.send(
      `Use a skill openspec-update-change na change "${change.name}": editei à mão ${files.join(', ')}. Reconcilie os outros artefatos e o INTENT.md.`,
      `reconciliação de ${change.name} pedida`,
    )
  }
  const create = () =>
    ui.openField({
      id: 'new-change',
      at: 'new-change',
      label: 'nova change',
      placeholder: 'o que você quer construir?',
      rows: 3,
      submit: text =>
        text.trim() === '' ? undefined : agent.send(`Use a skill openspec-propose para propor uma nova change: ${text.trim()}`, 'proposta enviada'),
    })
  const branch = async () => {
    const change = current()
    if (change === undefined || branches === undefined) return
    const name = `feat/${change.name}`

    if (repo.branch === name) notify(`${ICON.branch} você já está em ${name}`)
    else if (repo.branches.includes(name)) await branches.switchTo(name)
    else await branches.make(name)
  }

  const toHelix = async () => {
    const change = current()
    const wanted = target()
    if (change === undefined || wanted === undefined) return
    const { name, root } = change
    const { file: opened } = wanted
    const before = await readPlanning(host, root, opened)
    if (before === undefined) return gone(opened)

    await helix(root, opened, async () => {
      const after = await readPlanning(host, root, opened)
      if (after !== undefined && after !== before) mark(name, opened)
    })
  }

  // ── Edição rápida ──
  const typed = () => ui.drafts.get('edit-file') ?? ''
  const leaveEdit = () => {
    const now = edit()
    ui.closeField()
    setEdit(undefined)
    if (now !== undefined) ui.set({ cursor: `doc:${now.file}` })
  }
  const editField = (text: string, isPaused = false) =>
    ui.openField({ id: 'edit-file', at: 'edit', label: 'edição rápida', placeholder: '', rows: 14, submit: one => save(one, false), cancel: leaveEdit }, text, isPaused)
  /** O arquivo sumiu com a edição aberta: não há onde gravar, e o texto digitado não se perde. */
  const lose = async (now: Edit, text: string) => {
    leaveEdit()
    gone(now.file)
    await host.copy(`${fileLabel(now.file)} não existe mais: copie o seu texto`, text)
    await core.refresh()
  }
  const save = async (text: string, isForced: boolean): Promise<void> => {
    const now = edit()
    if (now === undefined) return
    const path = await planningPath(host, now.root, now.file)
    if (path === undefined) return lose(now, text)
    const disk = await host.fs.read(path).catch(() => undefined)
    if (disk === undefined) return lose(now, text)

    if (!isForced && disk !== now.base) {
      setEdit({ ...now, clash: true })
      editField(text, true)
      ui.moveTo('overwrite')
      notify(`${ICON.warn} ${fileLabel(now.file)} mudou no disco: sobrescrever, recarregar ou cancelar`, 'warning')

      return
    }
    const next = toSave(disk, text)
    if (next !== disk) {
      try {
        await host.fs.write(path, next)
      } catch (error) {
        editField(text, true)
        notify(`${ICON.warn} ${String(error)}`, 'error')

        return
      }
      mark(now.change, now.file)
      notify(`${ICON.check} ${fileLabel(now.file)} gravado`, 'success')
    }
    leaveEdit()
    await core.refresh()
  }
  /** Um arquivo cortado não se edita aqui: gravá-lo perderia o resto. */
  const canEdit = () => {
    const now = doc()

    return now?.text !== undefined && now.path === target()?.path && now.text.length <= MAX_DOC_CHARS
  }
  const quickEdit = async () => {
    if (edit() !== undefined) return ui.resume()
    const change = current()
    const wanted = target()
    if (change === undefined || wanted === undefined) return undefined
    const text = await readPlanning(host, change.root, wanted.file)
    if (text === undefined) return gone(wanted.file)
    if (text.length > MAX_DOC_CHARS) return notify(`${ICON.warn} arquivo grande: abra no Helix com e`, 'warning')
    setEdit({ change: change.name, root: change.root, file: wanted.file, base: text, clash: false })

    return editField(forField(text))
  }
  const reload = async () => {
    const now = edit()
    if (now === undefined) return undefined
    const text = await readPlanning(host, now.root, now.file)
    if (text === undefined) return lose(now, typed())
    setEdit({ ...now, base: text, clash: false })

    return editField(forField(text))
  }

  const goalOf = (change: string) => readGoal(host, project.root || repo.root, change)
  const has = () => project.isProject && current() !== undefined && edit() === undefined
  const armed = (kind: string, label: string) => () => ui.ask(`${kind}:${current()?.name}`, label)

  return {
    project,
    activity,
    isRunning: (name: string) => live() === name,
    stop: () => timer.cancel(),
    all,
    shown,
    current,
    doc,
    edit,
    pending,
    canEdit,
    openFile,
    openChange,
    openArtifact,
    subs,
    setSub,
    onRead: (reader: () => unknown) => void readers.push(reader),
    stepSub: (by: 1 | -1) => {
      if (!project.isProject) return guard(() => ui.reset({ specSub: isSub('issues') ? 'changes' : 'issues' }))()
      const at = SPEC_SUBS.findIndex(one => one.sub === ui.state.specSub)

      return setSub(SPEC_SUBS[(at + by + SPEC_SUBS.length) % SPEC_SUBS.length]!.sub)
    },
    bindBranches: (made: Branches) => {
      branches = made
    },
    restart: () => {
      setSelected('')
      setOpen(undefined)
      setEdit(undefined)
    },
    locked,
    overwrite: () => save(typed(), true),
    reload,
    leaveEdit,
    running: () => all().find(one => one.name === live()),
    /** As changes e os objetivos delas, para a mensagem de commit. */
    goals: {
      of: goalOf,
      forBranch: async (branch: string) => {
        for (const name of [changeOfBranch(branch), live()]) {
          const goal = name === '' ? undefined : await goalOf(name)
          if (goal !== undefined) return { name, goal }
        }

        return undefined
      },
    },
    /** Um documento aberto rola; na edição, o cursor anda pelos botões. */
    reading: () => isSub('docs') && file() !== '' && !core.wide() && edit() === undefined,
    back: () => {
      if (!isHere() || locked() !== '') return undefined
      if (isSub('docs') && file() !== '') {
        return () => {
          ui.set({ cursor: `doc:${file()}` })
          setOpen(undefined)
        }
      }

      return isSub('changes') ? undefined : () => ui.reset({ specSub: 'changes', cursor: `change:${current()?.name}` })
    },
    actions: {
      edit: { when: () => project.isProject && isSub('docs') && !ui.state.editing && (edit() !== undefined || canEdit()), run: quickEdit },
      helix: { when: () => has() && target() !== undefined, run: toHelix },
      reconcile: { when: () => has() && pending().length > 0, run: reconcileEdits, label: () => `reconciliar (${pending().length})` },
      apply: { when: has, run: apply, label: armed('apply', 'executar') },
      review: { when: has, run: review },
      validate: { when: has, run: validate },
      archive: { when: has, run: archive, label: armed('archive', 'arquivar') },
      branch: { when: () => has() && repo.isRepo, run: branch },
      new: { when: () => project.isProject && edit() === undefined && !(isSub('docs') && current() === undefined), run: create },
      filter: {
        ...filterAction(core, () => 'filter-top', 'filtrar changes'),
        when: () => project.isProject && isSub('changes') && ui.field() === undefined,
      },
    } satisfies Record<string, Action>,
  }
}
