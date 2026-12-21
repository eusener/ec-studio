// files/state.ts: a aba Arquivos: a pasta à mostra, o arquivo aberto e o que as teclas fazem.
import { createEffect, createMemo, createSignal } from 'solid-js'

import { referenceOf } from '../agent.ts'
import type { Agent } from '../agent.ts'
import type { Action, Core } from '../core.ts'
import type { OpenHelix } from '../helix.ts'
import { basename, dirname, join } from '../paths.ts'
import { listEntries, readPreview } from '../repo.ts'
import type { Preview } from '../repo.ts'
import type { Entry, Repo } from '../types.ts'

export type Files = ReturnType<typeof createFiles>

export const filterAction = (core: Core, at: () => string, label: string): Action => ({
  when: () => core.ui.field() === undefined,
  run: () =>
    core.ui.openField(
      {
        id: 'filter',
        at: at(),
        label,
        placeholder: 'trecho do nome; vazio limpa',
        submit: text => core.ui.set({ filter: text.trim(), cursor: '' }),
      },
      core.ui.state.filter,
    ),
})

export const matches = (filter: string, text: string): boolean => text.toLowerCase().includes(filter.toLowerCase())

export const createFiles = (core: Core, repo: Repo, agent: Agent, helix: OpenHelix) => {
  const { host, ui } = core
  const [dir, setDir] = createSignal('')
  /** O arquivo aberto na doca; no Workbench, vale o do cursor. */
  const [open, setOpen] = createSignal('')
  const [entries, setEntries] = createSignal<Entry[] | undefined>([])
  const [preview, setPreview] = createSignal<Preview | undefined>()
  const isHere = () => ui.state.tab === 'files'
  const root = () => (repo.root === '' ? host.session.cwd() : repo.root)
  const under = (prefix: string): string | undefined =>
    isHere() && ui.cursor().startsWith(prefix) ? join(dir(), ui.cursor().slice(prefix.length)).replace(/^\//, '') : undefined
  const file = createMemo(() => (open() !== '' ? open() : under('file:')))
  const target = createMemo(() => (isHere() && (core.wide() || open() !== '') ? file() : undefined))

  const load = async () => {
    const folder = dir()
    const found = await listEntries(host, join(root(), folder))
    if (folder === dir()) setEntries(found)
  }
  const show = async (path: string | undefined) => {
    const made = path === undefined ? undefined : await readPreview(host, root(), path)
    if (path === target()) setPreview(made)
  }
  createEffect(() => void show(target()))
  core.onRefresh(async () => {
    await Promise.all([load(), show(target())])
  })

  const go = (path: string, cursor = '') => {
    setDir(path)
    setOpen('')
    ui.set({ filter: '', cursor })
    ui.setTop(0)

    return load()
  }
  const up = () => go(dirname(dir()), `dir:${basename(dir())}`)

  return {
    dir,
    open,
    entries,
    preview,
    root,
    go,
    up,
    /** Outro projeto: volta à raiz. */
    restart: () => {
      setDir('')
      setOpen('')
    },
    press: (path: string) => {
      if (core.wide()) return helix(root(), path)
      setOpen(path)
      ui.setTop(0)
    },
    reading: () => open() !== '' && !core.wide(),
    back: () => {
      if (open() !== '') {
        return () => {
          ui.set({ cursor: `file:${basename(open())}` })
          setOpen('')
        }
      }

      return dir() === '' ? undefined : up
    },
    actions: {
      filter: { ...filterAction(core, () => 'filter-top', 'filtrar arquivos'), when: () => open() === '' && ui.field() === undefined },
      helix: { when: () => file() !== undefined, run: () => helix(root(), file() ?? '') },
      agent: {
        when: () => file() !== undefined || under('dir:') !== undefined,
        run: () => {
          const path = file()

          return agent.ask(path === undefined ? referenceOf(under('dir:') ?? '', true) : referenceOf(path, false))
        },
      },
    } satisfies Record<string, Action>,
  }
}
