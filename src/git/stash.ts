// git/stash.ts: a seção Stash: guardar, e aplicar, recuperar ou descartar cada entrada.
import type { DrawContext } from '../core.ts'
import { ICON } from '../icons.ts'
import { BLANK, button, buttonRows, seg, title } from '../pane/lines.ts'
import type { Line } from '../pane/lines.ts'
import type { StashEntry } from '../types.ts'
import * as ops from './commands.ts'
import type { Parts } from './parts.ts'

export type Stash = ReturnType<typeof createStash>

export const createStash = (parts: Parts) => {
  const { core, repo, git, say, refuse, stopped } = parts
  const { ui, busy, fail } = core
  /** Só mexe na entrada que a tela mostra: outra pode ter tomado o número dela. */
  const on = (line: string, entry: StashEntry, act: () => Promise<unknown>) =>
    busy(line, async () => {
      if (await ops.isSameStash(git(), entry)) await act()
      else refuse(`${entry.ref} mudou: confira a lista`)
    })

  const pop = (entry: StashEntry) =>
    on('recuperando o stash…', entry, async () => {
      if (!(await stopped('stash pop', await ops.stashPop(git(), entry.ref)))) say(ICON.pop, 'stash recuperado')
    })

  return {
    pop,
    apply: (entry: StashEntry) =>
      on(`aplicando ${entry.ref}…`, entry, async () => {
        if (!(await stopped('stash apply', await ops.stashApply(git(), entry.ref)))) say(ICON.pop, `${entry.ref} aplicado (continua no stash)`)
      }),
    drop: (entry: StashEntry) =>
      ui.confirmed(`sd:${entry.ref}`)
        ? on(`descartando ${entry.ref}…`, entry, async () => {
            if (!fail('stash drop', await ops.stashDrop(git(), entry.ref))) say(ICON.trash, `${entry.ref} descartado`)
          })
        : undefined,
    /** `w`: guarda as mudanças; sem nenhuma, traz de volta a entrada mais recente. */
    toggle: () => {
      const [newest] = repo.stashes
      if (repo.changes.length === 0) return newest === undefined ? undefined : pop(newest)

      return busy('guardando no stash…', async () => {
        if (!fail('stash', await ops.stashPush(git()))) say(ICON.stash, 'mudanças guardadas no stash')
      })
    },
    can: () => repo.changes.length > 0 || repo.stashes.length > 0,
    label: () => (repo.changes.length > 0 ? 'stash' : 'stash pop'),
  }
}

export const stashLines = (parts: Parts, made: Stash, on: DrawContext): Line[] => {
  const { repo, asking } = parts
  if (repo.stashes.length === 0) return []

  return [
    BLANK,
    title(ICON.stash, 'Stash', 'note', String(repo.stashes.length)),
    ...repo.stashes.flatMap((entry): Line[] => [
      { cells: [{ segs: [seg(`${entry.ref} `, 'dim'), seg(entry.message)], flex: 'end' }] },
      ...buttonRows(
        [
          button(`sa:${entry.ref}`, 'aplicar', 'link', () => made.apply(entry)),
          button(`sp:${entry.ref}`, 'pop', 'link', () => made.pop(entry)),
          asking(`sd:${entry.ref}`, `sd:${entry.ref}`, 'descartar', 'bad', () => made.drop(entry)),
        ],
        on.width,
      ),
    ]),
  ]
}
