// diff/state.ts: a aba Diffs, e o diff que o Workbench mostra ao lado das abas Diffs e Git.
import { createEffect, createMemo, createSignal } from 'solid-js'

import { reviewAsk } from '../agent.ts'
import type { Agent } from '../agent.ts'
import type { Action, Core } from '../core.ts'
import { filterAction } from '../files/state.ts'
import { gitIn, readDiff } from '../git/commands.ts'
import type { OpenHelix } from '../helix.ts'
import type { Repo } from '../types.ts'

export type Diffs = ReturnType<typeof createDiffs>
export type ShownDiff = { path: string; lines: string[] }

export const createDiffs = (core: Core, repo: Repo, agent: Agent, helix: OpenHelix, gitFile: () => string | undefined) => {
  const { host, ui } = core
  const [open, setOpen] = createSignal('')
  const [shown, setShown] = createSignal<ShownDiff | undefined>()
  const isHere = () => ui.state.tab === 'diff'
  const file = createMemo(() => {
    if (!isHere()) return undefined
    if (open() !== '') return open()

    return ui.cursor().startsWith('diff:') ? ui.cursor().slice('diff:'.length) : undefined
  })
  const target = createMemo(() => {
    if (isHere()) return core.wide() || open() !== '' ? file() : undefined

    return ui.state.tab === 'git' && core.wide() ? gitFile() : undefined
  })
  const show = async (path: string | undefined) => {
    const change = repo.changes.find(one => one.path === path)
    const lines = change === undefined ? [] : await readDiff(gitIn(host, repo.root), repo.base, change)
    if (path === target()) setShown(path === undefined ? undefined : { path, lines })
  }
  createEffect(() => void show(target()))

  return {
    open,
    shown,
    reload: () => show(target()),
    restart: () => setOpen(''),
    press: (path: string) => {
      if (core.wide()) return helix(repo.root, path)
      setOpen(path)
      ui.setTop(0)
    },
    reading: () => open() !== '' && !core.wide(),
    back: () =>
      open() === ''
        ? undefined
        : () => {
            ui.set({ cursor: `diff:${open()}` })
            setOpen('')
          },
    actions: {
      filter: {
        ...filterAction(core, () => 'filter-top', 'filtrar diffs'),
        when: () => open() === '' && repo.changes.length > 0 && ui.field() === undefined,
      },
      helix: { when: () => file() !== undefined, run: () => helix(repo.root, file() ?? '') },
      agent: { when: () => file() !== undefined, run: () => agent.ask(reviewAsk(file() ?? '')), label: () => 'revisar' },
    } satisfies Record<string, Action>,
  }
}
