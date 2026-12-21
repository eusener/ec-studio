// git/branches.ts: a seção Branches: trocar, criar, renomear, deletar aqui e no remoto, o upstream, e o
// menu de merge, rebase e cherry-pick, com a previsão de conflitos.
import { createSignal } from 'solid-js'

import type { DrawContext } from '../core.ts'
import { ICON } from '../icons.ts'
import { BLANK, bold, button, buttonRows, cell, seg, textLine, title } from '../pane/lines.ts'
import type { Cell, Line, Seg } from '../pane/lines.ts'
import type { MenuItem } from '../pane/ui.ts'
import type { MergeMode } from '../types.ts'
import type { Cleanup } from './cleanup.ts'
import { cleanupLines } from './cleanup.ts'
import * as ops from './commands.ts'
import { DETACHED } from './parts.ts'
import type { Parts } from './parts.ts'

type Preview = { branch: string; head: string; seen: ops.Foreseen | undefined }
/** Quantos arquivos a previsão lista. */
const MAX_FORESEEN = 8

export type Branches = ReturnType<typeof createBranches>

export const createBranches = (parts: Parts) => {
  const { core, repo, git, stopped, say, refuse, under, attempt } = parts
  const { host, ui, busy, fail } = core
  const [preview, setPreview] = createSignal<Preview | undefined>()

  /** Em uso por outra worktree: o git não troca para ela nem a deleta. */
  const isElsewhere = (branch: string) => repo.worktrees.some(tree => !tree.isCurrent && tree.branch === branch)
  const splitOf = (ref: string) => ops.splitRemoteRef(ref, repo.remoteNames)

  const merge = (branch: string, mode: MergeMode) =>
    busy(mode === 'squash' ? `squash de ${branch}…` : `merge de ${branch}…`, async () => {
      if (await stopped('merge', await ops.merge(git(), branch, mode))) return
      const isWaiting = mode === 'no-commit' && (await ops.readOperation(git(), host.fs.exists, repo.root)) === 'merge'
      say(
        ICON.merge,
        isWaiting ? `merge de ${branch} à espera de continuar: as mudanças estão em stage`
        : mode === 'squash' ? `mudanças de ${branch} em stage, sem commit de merge`
        : `${branch} entrou em ${repo.branch}`,
      )
    })
  const rebase = (branch: string) =>
    busy(`rebase sobre ${branch}…`, async () => {
      if (!(await stopped('rebase', await ops.rebase(git(), branch)))) say(ICON.merge, `${repo.branch} reaplicado sobre ${branch}`)
    })
  const switchTo = (branch: string, isRemote = false) => {
    if (!isRemote && isElsewhere(branch)) return refuse(`${branch} está em uso em outra worktree`)

    return busy(`trocando para ${branch}…`, async () => {
      const ran = isRemote ? await ops.trackBranch(git(), branch, repo.remoteNames) : await ops.switchBranch(git(), branch)
      if (!fail('trocar branch', ran)) say(ICON.branch, `agora em ${isRemote ? (splitOf(branch)?.branch ?? branch) : branch}`)
    })
  }

  const make = (name: string): Promise<boolean> =>
    attempt(`criando ${name}…`, async () => {
      const made = await ops.createBranch(git(), name)

      if (made.kind === 'invalid') refuse(`"${name}" não é um nome de branch válido`)
      else if (made.kind === 'exists') refuse(`o branch ${name} já existe: troque com b`)
      else if (made.kind === 'failed') fail('nova branch', made.ran)
      else say(ICON.branch, `branch ${name} criado e ativo`)

      return made.kind === 'done'
    })
  const create = () =>
    ui.openField(
      {
        id: 'branch-new', at: 'br-new', label: 'nova branch', placeholder: 'feat/minha-branch',
        submit: text => (text.trim() === '' ? undefined : make(text.trim())),
      },
      '',
    )
  const rename = (branch: string, at: string) =>
    ui.openField(
      {
        id: 'branch-rename', at, label: `renomear ${branch}`, placeholder: 'novo nome',
        submit: text => {
          const name = text.trim()

          return name === '' || name === branch
            ? undefined
            : attempt(`renomeando ${branch}…`, async () => {
                const made = await ops.renameBranch(git(), branch, name)

                if (made.kind === 'invalid') refuse(`"${name}" não é um nome de branch válido`)
                else if (made.kind === 'failed') fail('renomear branch', made.ran)
                else say(ICON.branch, `${branch} agora é ${name}`)

                return made.kind === 'done'
              })
        },
      },
      branch,
    )
  const upstream = () => {
    const remote = ops.defaultRemote(repo)
    ui.openField(
      {
        id: 'branch-upstream', at: 'br-upstream', label: `upstream de ${repo.branch}`, placeholder: '<remoto>/<branch>',
        submit: text => {
          const target = text.trim()

          return target === '' || (target === repo.upstream && !repo.gone.includes(repo.branch))
            ? undefined
            : attempt('definindo o upstream…', async () => {
                const set = await ops.setUpstream(git(), target, repo.remoteNames)

                if (set.kind === 'refused') refuse(set.why)
                else if (set.kind === 'failed') fail(set.what, set.ran)
                else if (set.kind === 'tracked') say(ICON.branch, `${repo.branch} agora acompanha ${set.target}`)
                else say(ICON.branch, `${repo.branch} enviado como ${set.branch} no ${set.remote}, e acompanhado`)

                return set.kind === 'tracked' || set.kind === 'pushed'
              })
        },
      },
      repo.upstream !== '' ? repo.upstream : remote === '' ? '' : `${remote}/${repo.branch}`,
    )
  }

  const erase = async (branch: string, force: boolean) => {
    let isUnmerged = false
    await busy(`deletando ${branch}…`, async () => {
      const made = await ops.deleteBranch(git(), branch, force)

      if (made.kind === 'done') say(ICON.trash, `branch ${branch} deletado`)
      else if (made.kind === 'failed') fail('deletar branch', made.ran)
      else isUnmerged = true
    })
    if (!isUnmerged) return
    // Commits que só estão nele: pede outra vez, agora para forçar.
    ui.moveTo(`br:${branch}`)
    ui.confirmed(`force:${branch}`)
    refuse(`${branch} não está mesclado: ${ui.ask(`force:${branch}`, '', 'forçar')} (-D)`)
  }
  const remove = (branch: string): unknown => {
    if (isElsewhere(branch)) return refuse(`${branch} está em uso em outra worktree`)
    if (ui.state.armed === `force:${branch}`) return ui.confirmed(`force:${branch}`) ? erase(branch, true) : undefined

    return ui.confirmed(`del:${branch}`) ? erase(branch, false) : undefined
  }
  const eraseRemote = (ref: string) =>
    busy(`apagando ${ref}…`, async () => {
      const made = await ops.deleteRemoteBranch(git(), ref, repo.remoteNames)

      if (made.kind === 'refused') refuse(made.why)
      else if (made.kind === 'failed') fail('apagar no remoto', made.ran)
      else say(ICON.trash, `${made.branch} apagado no ${made.remote}${made.hash === '' ? '' : `; era ${made.hash}`}`)
    })
  const remoteWords = (ref: string) => {
    const split = splitOf(ref)

    return split === undefined ? `apagar ${ref}` : `apagar ${split.branch} no ${split.remote}`
  }

  const foresee = async (branch: string) => {
    const { head } = repo
    setPreview({ branch, head, seen: undefined })
    const seen = await ops.previewMerge(git(), branch)
    // Outra previsão começou enquanto isso: esta resposta não é de ninguém.
    setPreview(now => (now?.branch === branch && now.head === head ? { branch, head, seen } : now))
  }
  const foreseen = (branch: string): Seg[] => {
    const one = preview()
    const told = `merge de ${branch}: `
    if (one?.branch !== branch) return []
    if (one.seen === undefined) return [seg(`${told}prevendo…`, 'dim')]
    const { kind, files, error } = one.seen
    if (kind === 'clean') return [seg(`${told}sem conflitos previstos`, 'ok')]
    if (kind === 'unsupported') return [seg(`${told}previsão indisponível`, 'dim')]
    if (kind === 'failed') return [seg(`${told}previsão falhou (${error})`, 'dim')]

    return [
      seg(`${told}${files.length} ${files.length === 1 ? 'conflito previsto' : 'conflitos previstos'}`, 'warn'),
      ...files.slice(0, MAX_FORESEEN).map(file => seg(`  ${file}`, 'warn')),
      ...(files.length > MAX_FORESEEN ? [seg(`  … e mais ${files.length - MAX_FORESEEN}`, 'dim')] : []),
    ]
  }

  const pickCommit = async (branch: string, at: string) => {
    let commits: Awaited<ReturnType<typeof ops.branchOnlyCommits>>['commits'] = []
    await busy(`lendo os commits de ${branch}…`, async () => {
      const read = await ops.branchOnlyCommits(git(), branch)
      if (fail('log', read.ran)) return
      commits = read.commits
      if (commits.length === 0) refuse(`nada a trazer: ${repo.branch} já tem os commits de ${branch}`)
    })
    if (commits.length === 0) return
    ui.openMenu({
      at,
      title: `commits de ${branch} que ${repo.branch} não tem`,
      items: commits.map(({ hash, subject, age }) => ({
        key: `menu:pick:${hash}`,
        label: `${hash} ${subject}`,
        hint: age,
        confirm: `cherry-pick ${hash}`,
        run: () =>
          busy(`cherry-pick de ${hash}…`, async () => {
            if (!(await stopped('cherry-pick', await ops.cherryPick(git(), hash)))) say(ICON.merge, `${hash} trazido para ${repo.branch}`)
          }),
      })),
    })
  }

  const options = (branch: string, at: string, isRemote = false) => {
    const items = (): MenuItem[] => [
      { key: 'menu:merge', label: 'merge', hint: `em ${repo.branch}`, confirm: 'merge', run: () => merge(branch, 'default') },
      { key: 'menu:no-ff', label: '--no-ff', hint: 'sempre com commit de merge', confirm: '--no-ff', run: () => merge(branch, 'no-ff') },
      { key: 'menu:squash', label: '--squash', hint: 'deixa tudo em stage', confirm: '--squash', run: () => merge(branch, 'squash') },
      { key: 'menu:ff-only', label: '--ff-only', hint: 'só avanço direto', confirm: '--ff-only', run: () => merge(branch, 'ff-only') },
      { key: 'menu:no-commit', label: '--no-commit', hint: 'para antes do commit', confirm: '--no-commit', run: () => merge(branch, 'no-commit') },
      { key: 'menu:rebase', label: 'rebase', hint: `reaplica ${repo.branch} sobre ele`, confirm: 'rebase', run: () => rebase(branch) },
      { key: 'menu:cherry', label: 'cherry-pick', hint: 'escolhe um commit dele', run: () => pickCommit(branch, at) },
      ...(isRemote || !isElsewhere(branch) ? [{ key: 'menu:switch', label: 'trocar para ele', run: () => switchTo(branch, isRemote) }] : []),
      ...(isRemote ? [] : [{ key: 'menu:rename', label: 'renomear', run: () => rename(branch, at) }]),
      ...(isRemote
        ? [{ key: 'menu:delete', label: 'apagar no remoto', tone: 'bad' as const, confirm: remoteWords(branch), run: () => eraseRemote(branch) }]
        : isElsewhere(branch)
          ? []
          : [{ key: 'menu:delete', label: 'deletar', tone: 'bad' as const, hint: 'só se já mesclado', confirm: 'deletar', run: () => erase(branch, false) }]),
    ]
    ui.openMenu({ at, title: branch, get items() { return items() }, note: () => foreseen(branch) })
    void foresee(branch)
  }

  /** Um menu com os outros branches. Ele acompanha o repositório: um HEAD que muda com ele aberto troca o título e a lista. */
  const pick = (heading: () => string, withRemote: boolean, item: (branch: string, isRemote: boolean) => Omit<MenuItem, 'key' | 'label' | 'hint'> | undefined) => {
    const all = () => [...repo.branches.map(name => ({ name, isRemote: false })), ...(withRemote ? repo.remotes.map(name => ({ name, isRemote: true })) : [])]
    const items = () => all().flatMap(({ name, isRemote }): MenuItem[] => {
      const made = item(name, isRemote)
      const hint = isRemote ? 'remoto' : repo.gone.includes(name) ? '[gone]' : repo.mergedBranches.includes(name) ? 'mesclado' : undefined

      return made === undefined ? [] : [{ key: `menu:${isRemote ? 'rb' : 'br'}:${name}`, label: name, ...(hint === undefined ? {} : { hint }), ...made }]
    })

    if (items().length === 0) refuse('não há outro branch para isso')
    else ui.openMenu({ at: 'br-pick', get title() { return heading() }, get items() { return items() } })
  }
  const pickSwitch = () =>
    pick(() => `trocar de ${repo.branch} para`, true, (name, isRemote) => (!isRemote && isElsewhere(name) ? undefined : { run: () => switchTo(name, isRemote) }))

  return {
    isElsewhere,
    switchTo,
    create,
    make,
    rename,
    upstream,
    options,
    pickSwitch,
    remoteWords,
    /** `b`: a linha do cursor, ou um menu com todos. */
    switchHere: () => {
      const local = under('br:')
      const remote = under('rb:')

      return local !== undefined ? switchTo(local) : remote !== undefined ? switchTo(remote, true) : pickSwitch()
    },
    /** `v`: as opções do branch do cursor, ou de um escolhido. */
    optionsHere: () => {
      const local = under('br:')
      const remote = under('rb:')

      return local !== undefined || remote !== undefined
        ? options(local ?? remote ?? '', ui.cursor(), remote !== undefined)
        : pick(() => `merge ou rebase com ${repo.branch}`, true, (name, isRemote) => ({ run: () => options(name, 'br-pick', isRemote) }))
    },
    removeHere: () => {
      const local = under('br:')
      const remote = under('rb:')
      if (local !== undefined) return remove(local)
      if (remote !== undefined) return ui.confirmed(`rdel:${remote}`) ? eraseRemote(remote) : undefined

      return pick(() => 'deletar branch', false, name => (isElsewhere(name) ? undefined : { tone: 'bad', confirm: 'deletar', run: () => erase(name, false) }))
    },
    removeLabel: () => {
      const local = under('br:')
      const remote = under('rb:')
      if (remote !== undefined) return ui.state.armed === `rdel:${remote}` ? ui.ask(`rdel:${remote}`, '', 'apagar') : 'apagar no remoto'
      if (local === undefined) return 'deletar branch'

      return ui.state.armed === `force:${local}` ? ui.ask(`force:${local}`, '', 'forçar') : ui.ask(`del:${local}`, 'deletar')
    },
    /** Outro HEAD: a previsão à mostra não vale mais. */
    refreshPreview: async () => {
      const one = preview()
      if (one !== undefined && ui.menu()?.note !== undefined && one.head !== repo.head) await foresee(one.branch)
    },
  }
}

export const branchLines = (parts: Parts, made: Branches, cleanup: Cleanup, on: DrawContext): Line[] => {
  const { repo, question } = parts
  const { ui } = parts.core
  const isNamed = repo.branch !== '' && repo.branch !== DETACHED
  /** As opções pelo clique; o cursor para uma vez só por linha. */
  const menu = (branch: string, at: string, isRemote: boolean): Cell[] =>
    repo.operation === '' ? [{ press: () => (ui.moveTo(at), made.options(branch, at, isRemote)), segs: [seg(` ${ICON.menu}`, 'brand')] }] : []
  const mark = (branch: string): Cell[] =>
    made.isElsewhere(branch) ? [cell(seg('worktree', 'dim'))]
    : repo.gone.includes(branch) ? [cell(seg('[gone]', 'warn'))]
    : repo.mergedBranches.includes(branch) ? [cell(seg(`${ICON.check} mesclado`, 'ok'))]
    : []
  const more = (all: readonly string[]) => (all.length > ops.MAX_BRANCHES ? [textLine(`  … e mais ${all.length - ops.MAX_BRANCHES}: b e v mostram todos`, 'dim')] : [])

  return [
    BLANK,
    title(ICON.branch, 'Branches', 'git', String(repo.branches.length + 1)),
    { cells: [{ segs: [bold(`${ICON.check} ${repo.branch === '' ? 'sem branch' : repo.branch}`, 'ok')], flex: 'end' }], right: [cell(seg(repo.upstream, 'dim'))] },
    ...(isNamed
      ? buttonRows([button('br-rename', 'renomear', 'dim', () => made.rename(repo.branch, 'br-rename')), button('br-upstream', 'upstream', 'dim', made.upstream)], on.width)
      : []),
    ...(repo.branches.length === 0 ? [textLine('  nenhum outro branch local; n cria um', 'dim')] : []),
    ...repo.branches.slice(0, ops.MAX_BRANCHES).flatMap((branch): Line[] => [
      {
        cells: [{ key: `br:${branch}`, press: () => made.switchTo(branch), segs: [seg(`${ICON.branch} `, 'git'), seg(branch)], flex: 'end' }],
        right: [...mark(branch), ...menu(branch, `br:${branch}`, false)],
      },
      ...question(`del:${branch}`, 'deletar', on.width),
      ...question(`force:${branch}`, 'forçar', on.width),
    ]),
    ...more(repo.branches),
    ...repo.remotes.slice(0, ops.MAX_BRANCHES).flatMap((branch): Line[] => [
      {
        cells: [{ key: `rb:${branch}`, press: () => made.switchTo(branch, true), segs: [seg(`${ICON.remoteBranch} `, 'link'), seg(branch, 'dim')], flex: 'end' }],
        right: menu(branch, `rb:${branch}`, true),
      },
      ...question(`rdel:${branch}`, made.remoteWords(branch), on.width),
    ]),
    ...more(repo.remotes),
    ...buttonRows(
      [
        button('br-new', 'nova (n)', 'ok', made.create),
        button('br-pick', 'trocar (b)', 'link', made.pickSwitch),
        button('cleanup', cleanup.list() === undefined ? 'limpar mescladas' : 'fechar a limpeza', 'brand', cleanup.toggle),
      ],
      on.width,
    ),
    ...cleanupLines(parts, cleanup, on),
  ]
}
