// git/tab.ts: a aba Git: junta as seções da sub-aba Status, o detalhe do Workbench e as outras sub-abas.
import { createEffect, createMemo, createSignal, on as watch } from 'solid-js'

import type { Agent } from '../agent.ts'
import type { Action, Area, Core, DrawContext } from '../core.ts'
import { diffText, noRepo } from '../diff/view.ts'
import type { ShownDiff } from '../diff/state.ts'
import type { OpenHelix } from '../helix.ts'
import { ICON } from '../icons.ts'
import { BLANK, bold, button, buttonRows, cell, paragraph, seg, textLine, title } from '../pane/lines.ts'
import type { Cell, Line, Seg } from '../pane/lines.ts'
import { TAB_KEYS, keyName } from '../tabs.ts'
import type { Repo } from '../types.ts'
import { branchLines, createBranches } from './branches.ts'
import { createCleanup } from './cleanup.ts'
import { cloneLines, createClone } from './clone.ts'
import * as ops from './commands.ts'
import { commitLines, createCommits, logLines } from './commits.ts'
import { conflictLines, createConflicts } from './conflicts.ts'
import { createMessage } from './message.ts'
import type { Goals } from './message.ts'
import { createParts } from './parts.ts'
import { createStash, stashLines } from './stash.ts'
import { createStatus, statusLines } from './status.ts'
import { createTags, tagLines } from './tags.ts'
import { createTrees, treeLines } from './trees.ts'

/** Uma sub-aba da aba Git: só existe quando esta versão a registra. */
export type GitSub = Area & {
  readonly id: string
  readonly label: string
  /** O resumo dela no cabeçalho da aba, à mostra em qualquer sub-aba. */
  readonly mark?: () => Seg | undefined
  /** O resumo ao lado do rótulo dela, à mostra em qualquer sub-aba. */
  readonly badge?: () => Seg | undefined
}

export type GitTab = ReturnType<typeof createGitTab>

export const aheadBehind = (repo: Pick<Repo, 'hasUpstream' | 'ahead' | 'behind'>): Cell =>
  repo.hasUpstream
    ? cell(seg(`↑${repo.ahead}`, repo.ahead > 0 ? 'ok' : 'dim'), seg(` ↓${repo.behind}`, repo.behind > 0 ? 'warn' : 'dim'))
    : cell(seg('local', 'dim'))

/** O branch, o resumo das outras sub-abas e o quanto falta enviar e trazer. */
export const headLine = (repo: Repo, marks: readonly (Seg | undefined)[]): Line => ({
  cells: [{ segs: [seg(`${ICON.branch} `, 'git'), bold(repo.branch === '' ? 'HEAD' : repo.branch)], flex: 'end' }],
  right: [...marks.flatMap(mark => (mark === undefined ? [] : [cell({ ...mark, text: `${mark.text}  ` })])), aheadBehind(repo)],
})

type Look = { key: string; lines: (width: number) => Line[] }

export const createGitTab = (core: Core, repo: Repo, agent: Agent, helix: OpenHelix, goals: Goals, others: readonly GitSub[]) => {
  const { host, ui } = core
  const parts = createParts(core, repo)
  const message = createMessage(parts, goals)
  const status = createStatus(parts, message, agent, helix)
  const conflicts = createConflicts(parts, message, agent)
  const cleanup = createCleanup(parts)
  const branches = createBranches(parts)
  const stash = createStash(parts)
  const commits = createCommits(parts, message)
  const tags = createTags(parts)
  const trees = createTrees(parts)
  const clone = createClone(parts, trees.main)
  const { under, around } = parts

  const isReady = () => repo.isRepo
  /** Com uma operação parada, mexer em branches só atrapalha. */
  const isFree = () => repo.isRepo && repo.operation === ''
  const isOnFile = () => status.file() !== undefined
  const actions = {
    discard: {
      when: () => status.target() !== undefined,
      run: status.discard,
      label: () => ui.ask(`discard:${status.target()?.path}`, status.verb(status.target())),
    },
    continue: { when: () => repo.operation !== '', run: conflicts.proceed },
    abort: {
      when: () => repo.operation !== '' || trees.here() !== undefined,
      run: () => {
        const tree = trees.here()

        return tree === undefined ? conflicts.abort() : trees.remove(tree)
      },
      label: () => {
        const tree = trees.here()

        return tree === undefined ? ui.ask('abort', 'abortar') : trees.label(tree)
      },
    },
    commit: { when: isReady, run: status.commit },
    message: { when: isReady, run: status.editMessage },
    generate: { when: isReady, run: message.generate },
    'stage-all': { when: isReady, run: status.stageAll },
    'unstage-all': { when: isReady, run: status.unstageAll },
    push: { when: isReady, run: status.push },
    fetch: { when: isReady, run: status.fetch },
    pull: { when: isReady, run: status.pull },
    stash: { when: () => repo.isRepo && stash.can(), run: stash.toggle, label: stash.label },
    new: {
      when: () => isFree() || trees.isHere(),
      run: () => (trees.isHere() ? trees.create() : branches.create()),
      label: () => (trees.isHere() ? 'nova worktree' : 'nova branch'),
    },
    switch: { when: isFree, run: branches.switchHere },
    merge: {
      when: () => status.isPlainFile() || (isFree() && !isOnFile()),
      run: () => (status.isPlainFile() ? status.fileMenu() : branches.optionsHere()),
      label: () => (status.isPlainFile() ? 'histórico/blame' : 'merge/rebase'),
    },
    delete: { when: isFree, run: branches.removeHere, label: branches.removeLabel },
    helix: { when: isOnFile, run: () => helix(repo.root, status.file() ?? '') },
    agent: {
      when: () => isOnFile() || conflicts.canResolveAll() || conflicts.canReview(),
      run: () => {
        const file = status.file()

        return file !== undefined ? status.askAgent(file) : conflicts.canResolveAll() ? conflicts.resolveAll() : conflicts.review()
      },
      label: () => (isOnFile() ? 'agente' : conflicts.canResolveAll() ? 'agente: resolver tudo' : 'agente: revisar'),
    },
  } satisfies Record<string, Action>

  const lines = (on: DrawContext): Line[] => {
    if (!repo.isRepo) {
      return [
        ...noRepo(repo, on.width),
        // Sem o git, não há com o que clonar.
        ...(repo.gitError === 'missing' ? [] : [BLANK, { cells: [button('clone', 'clonar', 'link', clone.open)] }, ...cloneLines(clone, on.width)]),
      ]
    }

    return [
      headLine(repo, others.map(sub => sub.mark?.())),
      BLANK,
      ...conflictLines(parts, conflicts, helix, on),
      ...statusLines(parts, status, message, on),
      ...buttonRows(
        [
          button('generate', 'gerar (m)', 'git', message.generate),
          button('commit', 'commit (c)', 'ok', status.commit),
          button('push', `push${repo.ahead > 0 ? ` ↑${repo.ahead}` : ''} (s)`, 'link', status.push),
          button('fetch', 'fetch (t)', 'link', status.fetch),
          button('pull', `pull${repo.behind > 0 ? ` ↓${repo.behind}` : ''} (p)`, 'link', status.pull),
          ...(stash.can() ? [button('stash', `${stash.label()} (w)`, 'note', stash.toggle)] : []),
          button('clone', 'clonar', 'dim', clone.open),
        ],
        on.width,
      ),
      ...cloneLines(clone, on.width),
      ...branchLines(parts, branches, cleanup, on),
      ...stashLines(parts, stash, on),
      ...logLines(repo, commits),
      ...tagLines(repo, tags),
      ...treeLines(parts, trees, host.env('HOME')),
    ]
  }

  // ── Detalhe do Workbench ──
  const [look, setLook] = createSignal<Look | undefined>()
  /** O branch ou o commit do cursor; os arquivos são da aba Diffs. */
  const target = createMemo((): string => {
    if (!core.wide() || !repo.isRepo) return ''
    const local = around('br:')
    const remote = around('rb:')
    const commit = under('menu:pick:') ?? around('log:')

    return commit !== undefined ? `log:${commit}` : local !== undefined ? `refs/heads/${local}` : remote !== undefined ? `refs/remotes/${remote}` : ''
  })
  const readLook = async () => {
    const key = target()
    if (key === '') return
    const git = parts.git()
    let lines: Look['lines']
    if (key.startsWith('log:')) {
      const commit = await ops.readCommit(git, key.slice('log:'.length))
      if (commit === undefined) return
      lines = width => [
        { cells: [{ segs: [bold(commit.hash, 'link'), seg(` · ${commit.author} · ${commit.date}`, 'dim')], flex: 'end' }] },
        BLANK,
        ...commit.message.flatMap(line => (line === '' ? [BLANK] : paragraph(line, width))),
        BLANK,
        title(ICON.file, 'Arquivos', 'link', String(commit.files.length)),
        ...commit.files.map(({ mark, path }): Line => ({
          cells: [{ segs: [bold(`${mark} `, mark === 'A' ? 'ok' : mark === 'D' ? 'bad' : 'warn'), seg(path)], flex: 'path' }],
        })),
      ]
    } else {
      const found = await ops.branchCommits(git, key)
      const name = key.replace(/^refs\/(heads|remotes)\//, '')
      lines = () => commitLines(found, `Commits de ${name}`)
    }
    if (key === target()) setLook({ key, lines })
  }
  createEffect(watch(target, () => void readLook()))

  /** O que dá para fazer na linha do cursor. */
  const actionLines = (on: DrawContext): Line[] => {
    const here = lines(on).flatMap(line => [...line.cells, ...(line.right ?? [])]).find(one => one.key !== undefined && one.key === ui.cursor())
    const row = (key: string, words: string): Line => ({ cells: [{ segs: [bold(`  ${key.padEnd(4)}`, 'brand'), seg(words)], flex: 'end' }] })

    return [
      title(ICON.menu, 'Ações', 'link'),
      ...(here === undefined ? [] : [row('l', here.segs.map(part => part.text).join('').trim())]),
      ...TAB_KEYS.git.flatMap(def => {
        const action: Action | undefined = (actions as Record<string, Action>)[def.id]

        return action?.when() === true ? [row(keyName(def.keys[0] ?? ''), action.label?.() ?? def.label)] : []
      }),
    ]
  }

  const main: GitSub = {
    id: 'status',
    label: 'Status',
    lines,
    actions,
    detail: on => {
      if (!repo.isRepo) return []
      const key = target()
      if (key !== '') return look()?.key === key ? (look()?.lines(on.width) ?? []) : [textLine('lendo…', 'dim')]

      return status.shown() === undefined ? actionLines(on) : diffText(shownDiff())
    },
  }
  let shownDiff = (): ShownDiff | undefined => undefined

  // ── Sub-abas ──
  const subs = [main, ...others]
  /** A última sub-aba de cada sessão. */
  const [last, setLast] = createSignal<Readonly<Record<string, string>>>({})
  const session = () => host.session.id() ?? ''
  /** Fora de um repositório só há Status, que oferece clonar um. */
  const current = (): GitSub => (repo.isRepo ? subs.find(sub => sub.id === last()[session()]) : undefined) ?? main
  const setSub = (id: string) => {
    if (id === current().id) return
    ui.reset()
    setLast({ ...last(), [session()]: id })
  }

  return {
    status,
    branches,
    /** O arquivo cujo diff o Workbench mostra. */
    file: () => (current() === main ? status.shown() : undefined),
    bindDiff: (read: () => ShownDiff | undefined) => {
      shownDiff = read
    },
    reload: () => Promise.all([readLook(), cleanup.reload(), branches.refreshPreview()]).then(() => undefined),
    restart: () => {
      cleanup.restart()
      setLook(undefined)
    },
    current,
    setSub,
    /** As sub-abas à mostra; nenhuma quando só há Status. */
    subs: () => (subs.length < 2 ? [] : subs.map(sub => ({ label: sub.label, badge: sub.badge?.(), isOn: sub === current(), press: () => setSub(sub.id) }))),
    stepSub: (by: 1 | -1) => repo.isRepo && setSub(subs[(subs.indexOf(current()) + by + subs.length) % subs.length]?.id ?? main.id),
  }
}
