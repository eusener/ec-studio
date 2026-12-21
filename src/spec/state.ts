// spec/state.ts: a aba Specs: as changes do OpenSpec, a escolhida, o documento aberto e as ações dela.
import { createEffect, createMemo, createSignal } from 'solid-js'
import { createStore, reconcile } from 'solid-js/store'

import { activityFilePath } from '../activity.ts'
import type { Agent } from '../agent.ts'
import type { Action, Core } from '../core.ts'
import { filterAction, matches } from '../files/state.ts'
import type { Branches } from '../git/branches.ts'
import type { OpenHelix } from '../helix.ts'
import { ICON } from '../icons.ts'
import {
  EMPTY_ACTIVITY, EMPTY_SPEC_PROJECT, MAX_DOC_CHARS, blockersOf, fileLabel, forField, isRunning, readSpecProjectState,
  resolveSpecFile, toSave, validateChange,
} from '../openspec.ts'
import { SPEC_SUBS } from '../tabs.ts'
import type { Activity, Repo, SpecChange, SpecProject, SpecSubTab } from '../types.ts'

const ARTIFACT_FILES: Readonly<Record<string, string>> = {
  intent: 'INTENT.md', proposal: 'proposal.md', design: 'design.md', tasks: 'tasks.md', review: 'REVIEW.md',
}

export const filesOfArtifact = (change: SpecChange, id: string): string[] =>
  change.files.filter(file => (id === 'specs' ? file.startsWith('specs/') : file === ARTIFACT_FILES[id]))

/** A change em execução primeiro; depois, as mexidas por último. */
export const sortChanges = (changes: readonly SpecChange[], activity: Activity, now: number): SpecChange[] => {
  const running = (one: SpecChange) => Number(isRunning(one.name, activity, now))

  return [...changes].sort((one, other) => running(other) - running(one) || other.lastModified.localeCompare(one.lastModified) || one.name.localeCompare(other.name))
}

export type Doc = { path: string; file: string; text: string | undefined }
export type Specs = ReturnType<typeof createSpecs>

export const createSpecs = (core: Core, repo: Repo, agent: Agent, helix: OpenHelix) => {
  const { host, ui, busy, notify } = core
  const [project, setProject] = createStore<SpecProject>(structuredClone(EMPTY_SPEC_PROJECT))
  const [activity, setActivity] = createSignal<Activity>(EMPTY_ACTIVITY)
  const [selected, setSelected] = createSignal('')
  const [file, setFile] = createSignal('')
  const [doc, setDoc] = createSignal<Doc | undefined>()
  /** O texto que o arquivo tinha ao abrir a edição, e se o disco mudou desde então. */
  const [edit, setEdit] = createSignal<{ path: string; base: string; clash?: string } | undefined>()
  /** Os arquivos editados pelo painel e ainda não reconciliados, por change. */
  const [edited, setEdited] = createSignal<Readonly<Record<string, readonly string[]>>>({})
  let branches: Branches | undefined

  const isHere = () => ui.state.tab === 'spec'
  const isSub = (sub: SpecSubTab) => isHere() && ui.state.specSub === sub
  const all = createMemo(() => sortChanges(project.changes, activity(), host.clock.now()))
  const shown = createMemo(() => all().filter(one => matches(isSub('changes') ? ui.state.filter : '', one.name)))
  const current = createMemo(() => shown().find(one => one.name === selected()) ?? shown()[0])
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
      setFile('')
    }
  })

  /** O arquivo que o painel mostra: o aberto, ou o do cursor no Workbench. */
  const target = createMemo(() => {
    const change = current()
    if (change === undefined || !isHere()) return undefined
    const artifact = under('artifact:')
    const name = isSub('docs')
      ? file() !== '' ? file() : core.wide() ? under('doc:') : undefined
      : isSub('detail') && artifact !== undefined ? filesOfArtifact(change, artifact)[0] : undefined
    const path = resolveSpecFile(change, name ?? '')

    return name === undefined || path === undefined ? undefined : { path, file: name }
  }, undefined, { equals: (one, other) => one?.path === other?.path })
  const read = (path: string): Promise<string | undefined> => host.fs.read(path).catch(() => undefined)
  const show = async () => {
    const wanted = target()
    const text = wanted === undefined ? undefined : await read(wanted.path)
    if (wanted?.path === target()?.path) setDoc(wanted === undefined ? undefined : { ...wanted, text })
  }
  createEffect(() => {
    target()
    void show()
  })

  core.onRefresh(async () => {
    const cwd = host.session.cwd()
    const [fresh, told] = await Promise.all([readSpecProjectState(host, cwd), read(activityFilePath(host))])
    if (cwd !== host.session.cwd()) return
    setProject(reconcile(fresh, { key: 'name' }))
    try {
      setActivity({ ...EMPTY_ACTIVITY, ...(JSON.parse(told ?? '{}') as Partial<Activity>) })
    } catch {
      // Um arquivo pela metade: vale o que já se sabia.
    }
    const names = new Set(fresh.changes.map(one => one.name))
    if (Object.keys(edited()).some(name => !names.has(name))) {
      setEdited(Object.fromEntries(Object.entries(edited()).filter(([name]) => names.has(name))))
    }
    if (file() !== '' && edit() === undefined && current()?.files.includes(file()) !== true) setFile('')
    await show()
  })

  const locked = () => (edit() === undefined ? '' : 'grave ou cancele a edição antes')
  const guard = (run: () => unknown) => () => {
    if (locked() === '') return run()
    notify(`${ICON.warn} ${locked()}`, 'warning')

    return undefined
  }
  const setSub = (sub: SpecSubTab) =>
    guard(() => {
      ui.reset({ specSub: sub })
    })()
  const openFile = (name: string) =>
    guard(() => {
      ui.reset({ specSub: 'docs', cursor: `doc:${name}` })
      setFile(core.wide() ? '' : name)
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
    name => `Use a skill ec-spec-review para fazer a revisão elephant-goldfish da change "${name}".`,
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
    else branches.create('branch', name)
  }

  const toHelix = () => {
    const change = current()
    const wanted = target()
    if (change === undefined || wanted === undefined) return undefined
    const before = read(wanted.path)

    return helix(change.root, wanted.file, async () => {
      const after = await read(wanted.path)
      if (after !== undefined && after !== (await before)) mark(change.name, wanted.file)
    })
  }

  const leaveEdit = () => {
    ui.closeField()
    setEdit(undefined)
  }
  const save = async (typed: string, isForced: boolean) => {
    const change = current()
    const now = edit()
    if (change === undefined || now === undefined) return
    const disk = await read(now.path)

    if (!isForced && disk !== now.base) {
      setEdit({ ...now, clash: typed })
      notify(`${ICON.warn} ${fileLabel(file())} mudou no disco`, 'warning')

      return
    }
    const next = toSave(disk ?? now.base, typed)
    if (next !== disk) {
      await host.fs.write(now.path, next)
      mark(change.name, doc()?.file ?? file())
      notify(`${ICON.check} ${fileLabel(doc()?.file ?? file())} gravado`, 'success')
    }
    leaveEdit()
    await core.refresh()
  }
  const editField = (text: string) =>
    ui.openField(
      { id: 'edit-file', at: 'edit', label: 'edição rápida', placeholder: '', rows: 14, submit: typed => save(typed, false), cancel: () => setEdit(undefined) },
      text,
    )
  const quickEdit = async () => {
    const now = edit()
    if (now !== undefined) return editField(ui.drafts.get('edit-file') ?? now.clash ?? forField(now.base))
    const wanted = target()
    const text = wanted === undefined ? undefined : await read(wanted.path)
    if (wanted === undefined || text === undefined) return undefined

    if (text.length > MAX_DOC_CHARS) return notify(`${ICON.warn} arquivo grande: abra no Helix com e`, 'warning')
    setFile(wanted.file)
    setEdit({ path: wanted.path, base: text })

    return editField(forField(text))
  }

  const has = () => project.isProject && current() !== undefined && edit() === undefined
  const armed = (kind: string, label: string) => () => ui.ask(`${kind}:${current()?.name}`, label)

  return {
    project,
    activity,
    all,
    shown,
    current,
    doc,
    edit,
    pending,
    file,
    openFile,
    openChange,
    openArtifact,
    setSub,
    stepSub: (by: 1 | -1) => {
      const at = SPEC_SUBS.findIndex(one => one.sub === ui.state.specSub)
      setSub(SPEC_SUBS[(at + by + SPEC_SUBS.length) % SPEC_SUBS.length]!.sub)
    },
    bindBranches: (made: Branches) => {
      branches = made
    },
    restart: () => {
      setSelected('')
      setFile('')
      setEdit(undefined)
    },
    locked,
    overwrite: () => save(edit()?.clash ?? '', true),
    reload: async () => {
      leaveEdit()
      await core.refresh()
    },
    leaveEdit,
    running: () => all().find(one => isRunning(one.name, activity(), host.clock.now())),
    /** O nome e o objetivo da change escolhida, para a mensagem de commit. */
    about: () => {
      const change = project.isProject ? current() : undefined

      return change === undefined ? '' : `${change.name}${change.intent === '' ? '' : ` (${change.intent})`}`
    },
    reading: () => isSub('docs') && file() !== '' && !core.wide(),
    back: () => {
      if (!isHere() || locked() !== '') return undefined
      if (isSub('docs') && file() !== '') {
        return () => {
          ui.set({ cursor: `doc:${file()}` })
          setFile('')
        }
      }

      return isSub('changes') ? undefined : () => ui.reset({ specSub: 'changes', cursor: `change:${current()?.name}` })
    },
    actions: {
      edit: { when: () => project.isProject && isSub('docs') && target() !== undefined && !ui.state.editing, run: quickEdit },
      helix: { when: () => has() && target() !== undefined, run: toHelix },
      reconcile: { when: () => has() && pending().length > 0, run: reconcileEdits, label: () => `reconciliar (${pending().length})` },
      apply: { when: has, run: apply, label: armed('apply', 'executar') },
      review: { when: has, run: review },
      validate: { when: has, run: validate },
      archive: { when: has, run: archive, label: armed('archive', 'arquivar') },
      branch: { when: () => has() && repo.isRepo, run: branch },
      new: { when: () => project.isProject && edit() === undefined, run: create },
      filter: {
        ...filterAction(core, () => 'filter-top', 'filtrar changes'),
        when: () => project.isProject && isSub('changes') && ui.field() === undefined,
      },
    } satisfies Record<string, Action>,
  }
}
