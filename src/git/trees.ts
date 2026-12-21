// git/trees.ts: a seção Worktrees: ver, criar ao lado da principal e remover.
import { ICON } from '../icons.ts'
import { BLANK, bold, button, cell, seg, textLine, title } from '../pane/lines.ts'
import type { Line } from '../pane/lines.ts'
import { dirname } from '../paths.ts'
import type { Worktree } from '../types.ts'
import { homePath } from '../ui-kit.ts'
import * as ops from './commands.ts'
import type { Parts } from './parts.ts'

export type Trees = ReturnType<typeof createTrees>

export const createTrees = (parts: Parts) => {
  const { core, repo, git, say, refuse, under, attempt } = parts
  const { host, ui, busy, fail } = core
  const main = () => repo.worktrees.find(tree => tree.isMain)?.path ?? repo.root
  const here = () => repo.worktrees.find(tree => tree.path === under('wt:'))

  const create = () =>
    ui.openField(
      {
        id: 'tree-new', at: 'wt-new', label: 'nova worktree', placeholder: 'nome do branch',
        submit: text => {
          const branch = text.trim()

          return branch === ''
            ? undefined
            : attempt('criando a worktree…', async () => {
                const made = await ops.addWorktree(git(), host.fs.exists, { main: main(), branch })

                if (made.kind === 'invalid') refuse(`"${branch}" não é um nome de branch válido`)
                else if (made.kind === 'taken') refuse(`${made.target} já existe: nada foi criado`)
                else if (made.kind === 'failed') fail('worktree', made.ran)
                else say(ICON.trees, `worktree criada em ${made.target}`)

                return made.kind === 'done'
              })
        },
      },
      '',
    )

  const remove = async (tree: Worktree) => {
    if (tree.isMain) return refuse('a worktree principal não se remove')
    if (tree.isCurrent) return refuse('a worktree desta sessão não se remove')
    const isForced = ui.state.armed === `force-tree:${tree.path}`
    if (!ui.confirmed(isForced ? `force-tree:${tree.path}` : `tree:${tree.path}`)) return undefined
    let isDirty = !isForced && tree.isDirty
    if (!isDirty) {
      await busy('removendo a worktree…', async () => {
        const ran = await ops.removeWorktree(git(), tree.path, isForced)
        isDirty = !isForced && ran.exitCode !== 0 && ops.isDirtyRefusal(ran)
        if (!isDirty && !fail('worktree', ran)) say(ICON.trash, 'worktree removida; o branch continua')
      })
    }
    if (!isDirty) return undefined
    ui.confirmed(`force-tree:${tree.path}`)

    return refuse(`a worktree tem mudanças que serão perdidas: ${ui.ask(`force-tree:${tree.path}`, '', 'forçar')}`)
  }

  return {
    main,
    create,
    remove,
    here,
    /** Na seção Worktrees, `n` cria uma worktree, não um branch. */
    isHere: () => under('wt:') !== undefined || under('wt-new') !== undefined,
    label: (tree: Worktree) =>
      ui.state.armed === `force-tree:${tree.path}` ? ui.ask(`force-tree:${tree.path}`, '', 'forçar') : ui.ask(`tree:${tree.path}`, 'remover'),
  }
}

export const treeLines = (parts: Parts, made: Trees, home: string | undefined): Line[] => {
  const { ui } = parts.core
  const beside = dirname(made.main())
  const compact = (tree: Worktree) =>
    !tree.isMain && tree.path.startsWith(`${beside}/`) ? `../${tree.path.slice(beside.length + 1)}` : homePath(tree.path, home)
  const { worktrees } = parts.repo

  return [
    BLANK,
    title(ICON.trees, 'Worktrees', 'brand', String(worktrees.length)),
    ...worktrees.flatMap((tree): Line[] => {
      const isArmed = ui.state.armed.endsWith(`tree:${tree.path}`)

      return [
        {
          cells: [
            {
              key: `wt:${tree.path}`, press: () => made.remove(tree), flex: 'end',
              segs: [seg(`${tree.isCurrent ? ICON.check : ICON.trees} `, tree.isCurrent ? 'ok' : 'git'), bold(tree.branch)],
            },
          ],
          right: [cell(isArmed ? seg(made.label(tree), 'warn') : tree.isDirty ? seg('suja', 'warn') : seg('limpa', 'ok'))],
        },
        {
          cells: [{ segs: [seg('    '), seg(compact(tree), 'dim')], flex: 'path' }],
          right: tree.isMain || tree.isCurrent ? [cell(seg([tree.isMain ? 'principal' : '', tree.isCurrent ? 'esta sessão' : ''].filter(Boolean).join(' · '), 'dim'))] : [],
        },
      ]
    }),
    ...(worktrees.length > 1 ? [] : [textLine('  nenhuma worktree além da principal · n nova worktree', 'dim')]),
    { cells: [button('wt-new', 'nova worktree (n)', 'brand', made.create)] },
  ]
}
