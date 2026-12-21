// git/conflicts.ts: a operação que parou (merge, rebase, cherry-pick, revert) e os arquivos em conflito.
import { conflictAsk, mergeReviewAsk, resolveAllAsk } from '../agent.ts'
import type { Agent } from '../agent.ts'
import type { DrawContext } from '../core.ts'
import type { OpenHelix } from '../helix.ts'
import { ICON } from '../icons.ts'
import { BLANK, bold, button, buttonRows, title } from '../pane/lines.ts'
import type { Line } from '../pane/lines.ts'
import { basename, join } from '../paths.ts'
import type { Change } from '../types.ts'
import * as ops from './commands.ts'
import type { Message } from './message.ts'
import type { Parts } from './parts.ts'

export type Conflicts = ReturnType<typeof createConflicts>

export const createConflicts = (parts: Parts, message: Message, agent: Agent) => {
  const { core, repo, git, say, refuse, stopped, conflicts, readGitFile } = parts
  const { host, ui, busy, fail } = core

  const proceed = () => {
    if (conflicts().length > 0) return refuse(`ainda há ${conflicts().length} arquivo(s) em conflito`)
    const { operation } = repo
    const words = message.ofWaitingMerge()

    return busy(`continuando ${operation}…`, async () => {
      if (await stopped(operation, words === '' ? await ops.proceed(git(), operation) : await ops.commit(git(), words))) return
      if (words !== '') message.set('')
      say(ICON.check, `${operation} concluído`)
    })
  }
  const skip = () =>
    busy('pulando o commit…', async () => {
      if (!(await stopped(`${repo.operation} --skip`, await ops.skip(git(), repo.operation)))) say(ICON.skip, 'commit pulado')
    })
  const abort = () => {
    const { operation } = repo
    if (!ui.confirmed('abort')) return undefined

    return busy(`abortando ${operation}…`, async () => {
      if (!fail(`${operation} --abort`, await ops.abort(git(), operation))) say(ICON.stop, `${operation} abortado`)
    })
  }
  const keep = (change: Change, side: 'ours' | 'theirs') => {
    if (!ui.confirmed(`${side}:${change.path}`)) return undefined

    return busy(side === 'ours' ? 'mantendo o nosso lado…' : 'mantendo o lado deles…', async () => {
      const kept = await ops.keepSide(git(), change, side)
      fail(`git ${kept.step}`, kept.ran)
    })
  }
  const resolved = (change: Change) =>
    busy('marcando como resolvido…', async () => {
      // Um arquivo removido não tem marcadores para procurar.
      const text = await host.fs.read(join(repo.root, change.path)).catch(() => '')

      if (ops.hasConflictMarkers(text)) refuse(`${basename(change.path)} ainda tem marcadores de conflito`)
      else fail('git add', await ops.markResolved(git(), change.path))
    })

  /** Lê os lados da operação agora, e põe no prompt o pedido que sai deles. */
  const askWith = async (make: (sides: ops.Sides) => string) => {
    let text = ''
    await busy('lendo os lados…', async () => {
      const sides = await ops.readSides(git(), repo.operation, repo.branch, readGitFile)
      if (sides !== undefined) text = make(sides)
    })
    if (text !== '') await agent.ask(text)
  }

  return {
    proceed,
    skip,
    abort,
    keep,
    resolved,
    askFile: (path: string) => agent.ask(conflictAsk(path, repo.operation)),
    canResolveAll: () => repo.operation !== '' && conflicts().length > 0,
    canReview: () => repo.operation === 'merge' && conflicts().length === 0,
    resolveAll: () => askWith(sides => resolveAllAsk(sides, conflicts().map(change => change.path))),
    review: () => askWith(sides => (sides.op === 'merge' ? mergeReviewAsk(sides.ours, sides.theirs) : '')),
  }
}

export const conflictLines = (parts: Parts, made: Conflicts, helix: OpenHelix, on: DrawContext): Line[] => {
  const { repo, asking } = parts
  const conflicts = parts.conflicts()
  if (repo.operation === '' && conflicts.length === 0) return []
  const rows = (change: Change): Line[] => [
    { cells: [{ segs: [bold(`${ICON.warn} ${change.x}${change.y} `, 'bad'), bold(change.path)], flex: 'path' }] },
    ...buttonRows(
      [
        button(`c-edit:${change.path}`, 'helix (e)', 'brand', () => helix(repo.root, change.path)),
        asking(`c-ours:${change.path}`, `ours:${change.path}`, 'nosso', 'link', () => made.keep(change, 'ours')),
        asking(`c-theirs:${change.path}`, `theirs:${change.path}`, 'deles', 'link', () => made.keep(change, 'theirs')),
        button(`c-agent:${change.path}`, 'agente (y)', 'brand', () => made.askFile(change.path)),
        button(`c-done:${change.path}`, `${ICON.check} resolvido`, 'ok', () => made.resolved(change)),
      ],
      on.width,
    ),
  ]

  return [
    title(
      ICON.merge, repo.operation === '' ? 'Conflitos' : `${repo.operation} em andamento`, 'warn',
      conflicts.length > 0 ? `${conflicts.length} em conflito` : 'pronto', conflicts.length > 0 ? 'bad' : 'ok',
    ),
    ...conflicts.flatMap(rows),
    ...(repo.operation === ''
      ? []
      : buttonRows(
          [
            button('op-continue', 'continuar (o)', conflicts.length > 0 ? 'dim' : 'ok', made.proceed),
            ...(made.canResolveAll() ? [button('op-agent-all', 'agente: resolver tudo (y)', 'brand', made.resolveAll)] : []),
            ...(made.canReview() ? [button('op-agent-review', 'agente: revisar (y)', 'brand', made.review)] : []),
            ...(repo.operation === 'rebase' ? [button('op-skip', 'pular', 'warn', made.skip)] : []),
            asking('op-abort', 'abort', 'abortar (z)', 'bad', made.abort),
          ],
          on.width,
        )),
    BLANK,
  ]
}
