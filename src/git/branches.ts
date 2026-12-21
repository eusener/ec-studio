// git/branches.ts: as ações de branches, merge, rebase e worktrees.
import type { Action, Core } from '../core.ts'
import * as ops from '../git.ts'
import { ICON } from '../icons.ts'
import type { MenuItem } from '../pane/ui.ts'
import type { MergeMode, Repo } from '../types.ts'
import type { Work } from './state.ts'

export const DETACHED = 'HEAD solto'

export type Branches = ReturnType<typeof createBranches>

export const createBranches = (core: Core, repo: Repo, work: Work) => {
  const { ui, busy, fail } = core
  const { git, stopped, say, refuse, under } = work

  /** Em uso por outra worktree: o git não troca para ela nem a deleta. */
  const isElsewhere = (branch: string) => repo.worktrees.some(tree => !tree.isCurrent && tree.branch === branch)
  /** O branch da linha do cursor. */
  const branchHere = () => ['br-switch:', 'br-merge:', 'br-ops:', 'br-del:'].map(under).find(name => name !== undefined)

  const merge = (branch: string, mode: MergeMode = 'default') =>
    busy(mode === 'squash' ? `squash de ${branch}…` : `merge de ${branch}…`, async () => {
      if (await stopped('merge', await ops.merge(git(), branch, mode))) return
      say(ICON.merge, mode === 'squash' ? `squash de ${branch} em stage: revise e faça o commit` : `${branch} entrou em ${repo.branch}`)
    })
  const rebase = (branch: string) =>
    busy(`rebase sobre ${branch}…`, async () => {
      if (!(await stopped('rebase', await ops.rebase(git(), branch)))) say(ICON.merge, `${repo.branch} reaplicada sobre ${branch}`)
    })
  const switchTo = (branch: string, isRemote = false) => {
    if (!isRemote && isElsewhere(branch)) return refuse(`${branch} está em uso em outra worktree`)

    return busy(`trocando para ${branch}…`, async () => {
      const ran = isRemote ? await ops.trackBranch(git(), branch) : await ops.switchBranch(git(), branch)
      if (!fail('trocar branch', ran)) say(ICON.branch, `agora em ${branch}`)
    })
  }

  const create = (at = 'br-new', suggested = '') =>
    ui.openField(
      {
        id: 'branch-new',
        at,
        label: 'nova branch',
        placeholder: 'feat/minha-branch',
        submit: text => {
          const name = text.trim()

          return name === ''
            ? undefined
            : busy(`criando ${name}…`, async () => {
                const made = await ops.createBranch(git(), name)

                if (made.kind === 'invalid') refuse(`${name} não é um nome de branch válido`)
                else if (made.kind === 'exists') refuse(`a branch ${name} já existe`)
                else if (made.kind === 'failed') fail('nova branch', made.ran)
                else say(ICON.branch, `branch ${name} criada e ativa`)
              })
        },
      },
      suggested,
    )
  const rename = (branch: string, at: string) =>
    ui.openField(
      {
        id: 'branch-rename',
        at,
        label: `renomear ${branch}`,
        placeholder: 'novo nome',
        submit: text => {
          const name = text.trim()

          return name === '' || name === branch
            ? undefined
            : busy(`renomeando ${branch}…`, async () => {
                const made = await ops.renameBranch(git(), branch, name)

                if (made.kind === 'invalid') refuse(`${name} não é um nome de branch válido`)
                else if (made.kind === 'failed') fail('renomear branch', made.ran)
                else say(ICON.branch, `${branch} agora é ${name}`)
              })
        },
      },
      branch,
    )

  const erase = async (branch: string, force: boolean) => {
    let isUnmerged = false
    await busy(`deletando ${branch}…`, async () => {
      const made = await ops.deleteBranch(git(), branch, force)

      if (made.kind === 'done') say(ICON.trash, `branch ${branch} deletada`)
      else if (made.kind === 'failed') fail('deletar branch', made.ran)
      else isUnmerged = true
    })
    if (!isUnmerged) return
    // Commits que só estão nela: pede outra vez, agora para forçar.
    ui.confirmed(`force:${branch}`)
    refuse(`${branch} tem commits que não estão em ${repo.branch}: ${ui.ask(`force:${branch}`, '', 'deletar mesmo assim')}`)
  }
  const remove = (branch: string): unknown => {
    if (isElsewhere(branch)) return refuse(`${branch} está em uso em outra worktree`)
    if (ui.state.armed === `force:${branch}`) return ui.confirmed(`force:${branch}`) ? erase(branch, true) : undefined

    return ui.confirmed(`del:${branch}`) ? erase(branch, false) : undefined
  }

  const options = (branch: string, at: string, isRemote = false) => {
    const isFree = !isRemote && !isElsewhere(branch)
    const items: MenuItem[] = [
      { key: 'menu:merge', label: 'merge', hint: `em ${repo.branch}`, confirm: 'merge', run: () => merge(branch) },
      { key: 'menu:no-ff', label: 'merge --no-ff', hint: 'sempre com commit de merge', confirm: 'merge', run: () => merge(branch, 'no-ff') },
      { key: 'menu:squash', label: 'merge --squash', hint: 'deixa tudo em stage', confirm: 'squash', run: () => merge(branch, 'squash') },
      { key: 'menu:ff-only', label: 'merge --ff-only', hint: 'só avanço direto', confirm: 'merge', run: () => merge(branch, 'ff-only') },
      { key: 'menu:rebase', label: 'rebase', hint: `reaplica ${repo.branch} sobre ela`, confirm: 'rebase', run: () => rebase(branch) },
      ...(isRemote || isFree ? [{ key: 'menu:switch', label: 'trocar para ela', run: () => switchTo(branch, isRemote) }] : []),
      ...(isRemote ? [] : [{ key: 'menu:rename', label: 'renomear', run: () => rename(branch, at) }]),
      ...(isFree
        ? [
            { key: 'menu:delete', label: 'deletar', tone: 'bad' as const, hint: 'só se já mesclada', confirm: 'deletar', run: () => erase(branch, false) },
            { key: 'menu:force', label: 'deletar à força', tone: 'bad' as const, hint: 'perde commits não mesclados', confirm: 'deletar', run: () => erase(branch, true) },
          ]
        : []),
    ]
    ui.openMenu({ at, title: branch, items })
  }

  /** Um menu com os outros branches; os remotos só quando `withRemote`. */
  const pick = async (
    at: string,
    title: string,
    withRemote: boolean,
    item: (branch: string, isRemote: boolean) => Omit<MenuItem, 'key' | 'label' | 'hint'> | undefined,
  ) => {
    const { local, remote } = await ops.listAllBranches(git(), repo.branch)
    const known = new Set([repo.branch, ...local])
    const all = [
      ...local.map(name => ({ name, isRemote: false })),
      ...(withRemote ? remote.filter(name => !known.has(name.slice(name.indexOf('/') + 1))).map(name => ({ name, isRemote: true })) : []),
    ]
    const items = all.flatMap(({ name, isRemote }): MenuItem[] => {
      const made = item(name, isRemote)
      const hint = isRemote ? 'remota' : repo.mergedBranches.includes(name) ? 'mesclada' : undefined

      return made === undefined ? [] : [{ key: `menu:${name}`, label: name, ...(hint === undefined ? {} : { hint }), ...made }]
    })

    if (items.length === 0) refuse('não há outra branch para isso')
    else ui.openMenu({ at, title, items })
  }

  const pickSwitch = () =>
    pick('br-pick', `trocar de ${repo.branch} para`, true, (name, isRemote) =>
      !isRemote && isElsewhere(name) ? undefined : { run: () => switchTo(name, isRemote) },
    )

  const createTree = () =>
    ui.openField({
      id: 'tree-new',
      at: 'wt-new',
      label: 'nova worktree',
      placeholder: 'nome da branch',
      submit: text => {
        const branch = text.trim()

        return branch === ''
          ? undefined
          : busy('criando a worktree…', async () => {
              const main = repo.worktrees.find(tree => tree.isMain)?.path ?? repo.root
              const made = await ops.addWorktree(git(), { main, branch })

              if (made.kind === 'invalid') refuse(`${branch} não é um nome de branch válido`)
              else if (made.kind === 'failed') fail('worktree', made.ran)
              else say(ICON.trees, `worktree criada em ${made.target}`)
            })
      },
    })
  const removeTree = (path: string) =>
    ui.confirmed(`wt:${path}`)
      ? busy('removendo a worktree…', async () => {
          if (!fail('worktree', await ops.removeWorktree(git(), path))) say(ICON.trash, 'worktree removida')
        })
      : undefined

  /** Com uma operação parada, mexer em branches só atrapalha. */
  const isFree = () => repo.isRepo && repo.operation === ''
  const isTreeRow = () => ui.cursor().startsWith('wt-')

  const abortOrRemove: Action = {
    when: () => repo.operation !== '' || under('wt-rm:') !== undefined,
    run: () => (repo.operation !== '' ? work.abort() : removeTree(under('wt-rm:') ?? '')),
    label: () => (repo.operation !== '' ? ui.ask('abort', 'abortar') : ui.ask(`wt:${under('wt-rm:')}`, 'remover')),
  }
  const mergeHere = () => {
    const branch = branchHere()

    return branch !== undefined
      ? options(branch, `br-ops:${branch}`)
      : pick('br-pick', `merge ou rebase com ${repo.branch}`, true, (name, isRemote) => ({ run: () => options(name, 'br-pick', isRemote) }))
  }
  const removeHere = () => {
    const branch = branchHere()

    return branch !== undefined
      ? remove(branch)
      : pick('br-pick', 'deletar branch', false, name => (isElsewhere(name) ? undefined : { tone: 'bad', confirm: 'deletar', run: () => erase(name, false) }))
  }

  return {
    isElsewhere,
    merge: (branch: string) => (ui.confirmed(`merge:${branch}`) ? merge(branch) : undefined),
    switchTo,
    create,
    rename,
    remove,
    options,
    createTree,
    removeTree,
    pickSwitch,
    actions: {
      new: { when: isFree, run: () => (isTreeRow() ? createTree() : create()), label: () => (isTreeRow() ? 'nova worktree' : 'nova branch') },
      switch: { when: isFree, run: pickSwitch },
      merge: { when: isFree, run: mergeHere },
      delete: { when: isFree, run: removeHere, label: () => (branchHere() === undefined ? 'deletar branch' : ui.ask(`del:${branchHere()}`, 'deletar')) },
      abort: abortOrRemove,
    } satisfies Record<string, Action>,
  }
}
