// git/cleanup.ts: limpar mescladas: os branches locais que já entraram no principal, e os `[gone]`.
import { createSignal } from 'solid-js'

import type { DrawContext } from '../core.ts'
import { ICON } from '../icons.ts'
import { button, cell, seg, textLine } from '../pane/lines.ts'
import type { Line } from '../pane/lines.ts'
import type { CleanupEntry } from '../types.ts'
import * as ops from './commands.ts'
import type { Parts } from './parts.ts'

const ALL = 'clall:'

export type Cleanup = ReturnType<typeof createCleanup>

export const createCleanup = (parts: Parts) => {
  const { core, repo, git, say, refuse } = parts
  const { ui, busy, fail } = core
  /** A lista à mostra; undefined quando fechada. */
  const [list, setList] = createSignal<CleanupEntry[] | undefined>()
  const read = () => ops.readCleanup(git(), repo)

  const toggle = async () => {
    if (list() !== undefined) return setList(undefined)
    const found = await read()

    if (found === undefined) return refuse('sem branch principal: não há com o que comparar')
    if (found.length === 0) return say(ICON.check, 'não há branches para limpar')

    return setList(found)
  }
  const erase = (branch: string) => git()(['branch', '-D', branch], 60_000)

  const remove = async (branch: string) => {
    const isForced = ui.state.armed === `clforce:${branch}`
    if (!ui.confirmed(isForced ? `clforce:${branch}` : `cldel:${branch}`)) return
    if (!isForced && !(await ops.isContainedIn(git(), branch, repo.mainBranch))) {
      refuse(`${branch} não está no ${repo.mainBranch}`)
      ui.confirmed(`clforce:${branch}`)

      return
    }
    await busy(`apagando ${branch}…`, async () => {
      if (!fail('deletar branch', await erase(branch))) say(ICON.trash, `${branch} apagada`)
    })
  }

  const removeAll = async () => {
    const seen = ops.cleanupAllKey(list() ?? [])
    const { armed } = ui.state
    if (!armed.startsWith(ALL)) return void ui.confirmed(seen)
    ui.disarm()
    let isChanged = false
    await busy('limpando branches…', async () => {
      // O que se confirmou é o que se apaga: a lista é relida antes.
      const now = (await read()) ?? []
      isChanged = ops.cleanupAllKey(now) !== armed
      if (isChanged) return
      let deleted = 0

      for (const { branch } of now) {
        if ((await ops.isContainedIn(git(), branch, repo.mainBranch)) && (await erase(branch)).exitCode === 0) deleted++
      }
      say(ICON.trash, ops.cleanupTally(deleted, now.length - deleted))
    })
    if (!isChanged) return
    refuse('a lista mudou: confira e acione de novo')
    if ((list() ?? []).length > 0) ui.confirmed(ops.cleanupAllKey(list() ?? []))
  }

  return {
    list,
    toggle,
    remove,
    removeAll,
    restart: () => setList(undefined),
    /** Com a lista aberta, ela acompanha o repositório. */
    reload: async () => {
      if (list() === undefined) return
      const now = (await read()) ?? []
      setList(before => (before === undefined ? undefined : now))
    },
  }
}

export const cleanupLines = (parts: Parts, made: Cleanup, on: DrawContext): Line[] => {
  const { question } = parts
  const list = made.list()
  if (list === undefined) return []
  if (list.length === 0) return [textLine('  não há branches para limpar', 'dim')]

  return [
    ...list.flatMap(({ branch, reason }): Line[] => [
      {
        cells: [cell(seg('  ')), { key: `cl:${branch}`, press: () => made.remove(branch), segs: [seg(branch)], flex: 'end' }],
        right: [cell(seg(reason, reason === '[gone]' ? 'warn' : 'dim'))],
      },
      ...question(`cldel:${branch}`, `apagar ${branch}`, on.width),
      ...question(`clforce:${branch}`, `forçar ${branch} (-D)`, on.width),
    ]),
    { cells: [cell(seg('  ')), button('cl-all', 'todas', 'bad', made.removeAll)] },
    ...question(ops.cleanupAllKey(list), ops.cleanupAllWords(list), on.width),
  ]
}
