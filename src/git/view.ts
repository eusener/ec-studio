// git/view.ts: o que a aba Git mostra.
import type { DrawContext } from '../core.ts'
import { diffText, markOf, noRepo } from '../diff/view.ts'
import type { ShownDiff } from '../diff/state.ts'
import type { OpenHelix } from '../helix.ts'
import { ICON } from '../icons.ts'
import { BLANK, bold, button, buttonRows, cell, paragraph, seg, textLine, title } from '../pane/lines.ts'
import type { Cell, Line } from '../pane/lines.ts'
import { fieldLines } from '../pane/ui.ts'
import type { Ui } from '../pane/ui.ts'
import type { Change, Repo } from '../types.ts'
import { homePath } from '../ui-kit.ts'
import { DETACHED } from './branches.ts'
import type { Branches } from './branches.ts'
import type { Work } from './state.ts'

export const aheadBehind = (repo: Pick<Repo, 'hasUpstream' | 'ahead' | 'behind'>): Cell =>
  repo.hasUpstream
    ? cell(seg(`↑${repo.ahead}`, repo.ahead > 0 ? 'ok' : 'dim'), seg(` ↓${repo.behind}`, repo.behind > 0 ? 'warn' : 'dim'))
    : cell(seg('local', 'dim'))

export const commitLines = (repo: Repo): Line[] => [
  title(ICON.commit, 'Últimos commits', 'link', String(repo.commits.length)),
  ...(repo.commits.length === 0 ? [textLine('  nenhum commit ainda', 'dim')] : []),
  ...repo.commits.map((one): Line => ({
    cells: [{ segs: [seg(`${one.hash} `, 'link'), seg(one.subject)], flex: 'end' }],
    right: [cell(seg(one.age, 'dim'))],
  })),
]

export const gitDetail = (repo: Repo, shown: ShownDiff | undefined): Line[] =>
  !repo.isRepo ? [] : shown === undefined ? commitLines(repo) : [...diffText(shown), BLANK, ...commitLines(repo)]

export const gitLines = (
  parts: { repo: Repo; work: Work; branches: Branches; ui: Ui; helix: OpenHelix; home: string | undefined },
  on: DrawContext,
): Line[] => {
  const { repo, work, branches, ui, helix } = parts
  if (!repo.isRepo) return noRepo(repo, on.width)
  const conflicts = work.conflicts()
  const staged = work.staged()
  const unstaged = work.unstaged()
  /** O botão de uma ação de dois toques. */
  const asking = (key: string, armed: string, label: string, tone: Parameters<typeof button>[2], press: () => unknown) =>
    button(key, ui.ask(armed, label, label.replace(/ \(.\)$/, '')), ui.state.armed === armed ? 'warn' : tone, press)

  const conflictRows = (change: Change): Line[] => [
    { cells: [{ segs: [bold(`${ICON.warn} ${change.x}${change.y} `, 'bad'), bold(change.path)], flex: 'path' }] },
    ...buttonRows(
      [
        button(`c-edit:${change.path}`, 'helix (e)', 'brand', () => helix(repo.root, change.path)),
        asking(`c-ours:${change.path}`, `ours:${change.path}`, 'nosso', 'link', () => work.keep(change, 'ours')),
        asking(`c-theirs:${change.path}`, `theirs:${change.path}`, 'deles', 'link', () => work.keep(change, 'theirs')),
        button(`c-done:${change.path}`, `${ICON.check} resolvido`, 'ok', () => work.resolved(change)),
        button(`c-agent:${change.path}`, 'agente (y)', 'brand', () => work.ask(change.path)),
      ],
      on.width,
    ),
  ]
  const operation: Line[] =
    repo.operation === '' && conflicts.length === 0
      ? []
      : [
          title(ICON.merge, repo.operation === '' ? 'Conflitos' : `${repo.operation} em andamento`, 'warn', conflicts.length > 0 ? `${conflicts.length} em conflito` : 'pronto', conflicts.length > 0 ? 'bad' : 'ok'),
          ...conflicts.flatMap(conflictRows),
          ...(repo.operation === ''
            ? []
            : buttonRows(
                [
                  button('op-continue', 'continuar (o)', conflicts.length > 0 ? 'dim' : 'ok', work.proceed),
                  ...(repo.operation === 'rebase' || repo.operation === 'cherry-pick' ? [button('op-skip', 'pular', 'warn', work.skip)] : []),
                  asking('op-abort', 'abort', 'abortar (z)', 'bad', work.abort),
                ],
                on.width,
              )),
          BLANK,
        ]

  const row = (change: Change, key: string, mark: string, press: () => unknown): Line => ({
    cells: [{ key, press, segs: [bold(`${mark} `, markOf(change).tone), seg(change.path)], flex: 'path' }],
    right: ui.state.armed === `discard:${change.path}` ? [cell(seg(ui.ask(`discard:${change.path}`, '', 'descartar'), 'warn'))] : [],
  })
  const field = ui.field()
  const message = work.message()
  const messageLines =
    field?.id === 'message'
      ? fieldLines(ui, field)
      : [
          {
            cells: [
              {
                key: 'message', press: work.editMessage, flex: 'end' as const,
                segs: [message === '' ? seg('mensagem do commit (i)', 'dim') : seg(message.split('\n')[0] ?? '')],
              },
            ],
          },
          ...message.split('\n').slice(1).flatMap(line => paragraph(line, on.width, 'fg', '  ')),
        ]

  const branchRows = (branch: string): Line[] => {
    const isElsewhere = branches.isElsewhere(branch)
    const isForced = ui.state.armed === `force:${branch}`

    return [
      {
        cells: [{ segs: [seg(`${ICON.branch} `, 'git'), bold(branch)], flex: 'end' }],
        right: isElsewhere ? [cell(seg('worktree', 'dim'))] : repo.mergedBranches.includes(branch) ? [cell(seg(`${ICON.check} mesclada`, 'ok'))] : [],
      },
      ...buttonRows(
        [
          ...(isElsewhere ? [] : [button(`br-switch:${branch}`, 'trocar', 'link', () => branches.switchTo(branch))]),
          asking(`br-merge:${branch}`, `merge:${branch}`, 'merge', 'git', () => branches.merge(branch)),
          button(`br-ops:${branch}`, 'opções (v)', 'brand', () => branches.options(branch, `br-ops:${branch}`)),
          ...(isElsewhere
            ? []
            : [isForced
                ? button(`br-del:${branch}`, ui.ask(`force:${branch}`, '', 'forçar'), 'warn', () => branches.remove(branch))
                : asking(`br-del:${branch}`, `del:${branch}`, 'deletar (d)', 'bad', () => branches.remove(branch))]),
        ],
        on.width,
      ),
    ]
  }

  const branchSection: Line[] =
    repo.operation !== ''
      ? []
      : [
          BLANK,
          title(ICON.branch, 'Branches', 'git', String(repo.branches.length + 1)),
          ...buttonRows(
            [
              button('br-new', 'nova (n)', 'ok', () => branches.create()),
              button('br-pick', 'trocar (b)', 'link', branches.pickSwitch),
              ...(repo.branch === '' || repo.branch === DETACHED ? [] : [button('br-rename', 'renomear', 'dim', () => branches.rename(repo.branch, 'br-rename'))]),
            ],
            on.width,
          ),
          ...(repo.branches.length === 0 ? [textLine('  nenhuma outra branch local; n cria uma', 'dim')] : []),
          ...repo.branches.flatMap(branchRows),
          BLANK,
          title(ICON.trees, 'Worktrees', 'brand', String(repo.worktrees.length)),
          { cells: [button('wt-new', 'nova worktree (n)', 'brand', branches.createTree)] },
          ...repo.worktrees.flatMap((tree): Line[] => [
            {
              cells: [{ segs: [seg(`${tree.isCurrent ? ICON.check : ICON.trees} `, tree.isCurrent ? 'ok' : 'git'), bold(tree.branch)], flex: 'end' }],
              right: tree.isMain
                ? [cell(seg('principal', 'dim'))]
                : tree.isCurrent ? [] : [asking(`wt-rm:${tree.path}`, `wt:${tree.path}`, 'remover (z)', 'bad', () => branches.removeTree(tree.path))],
            },
            { cells: [{ segs: [seg('  ', 'dim'), seg(homePath(tree.path, parts.home), 'dim')], flex: 'path' }] },
          ]),
        ]

  return [
    {
      cells: [{ segs: [seg(`${ICON.branch} `, 'git'), bold(repo.branch === '' ? 'HEAD' : repo.branch)], flex: 'end' }],
      right: [aheadBehind(repo), ...(repo.stashes > 0 ? [cell(seg(` ${ICON.stash} ${repo.stashes}`, 'note'))] : [])],
    },
    BLANK,
    ...operation,
    title(ICON.check, 'Em stage', 'ok', String(staged.length), staged.length > 0 ? 'ok' : 'dim'),
    ...(staged.length === 0 ? [textLine('  nada em stage; l num arquivo marca, a marca tudo', 'dim')] : []),
    ...staged.map(change => row(change, `staged:${change.path}`, change.x, () => work.unstage(change.path))),
    title(ICON.dot, 'Alterações', 'warn', String(unstaged.length), unstaged.length > 0 ? 'warn' : 'dim'),
    ...(unstaged.length === 0 ? [textLine('  árvore limpa', 'dim')] : []),
    ...unstaged.map(change => row(change, `tree:${change.path}`, change.y, () => work.stage(change.path))),
    ...buttonRows([button('stage-all', 'marcar tudo (a)', 'ok', work.stageAll), button('unstage-all', 'desmarcar tudo (u)', 'note', work.unstageAll)], on.width),
    BLANK,
    ...messageLines,
    ...buttonRows(
      [
        button('generate', 'gerar (m)', 'git', work.generate),
        button('commit', 'commit (c)', 'ok', work.commit),
        button('push', `push${repo.ahead > 0 ? ` ↑${repo.ahead}` : ''} (s)`, 'link', work.push),
        button('fetch', 'fetch (t)', 'link', work.fetch),
        button('pull', `pull${repo.behind > 0 ? ` ↓${repo.behind}` : ''} (p)`, 'link', work.pull),
        button('stash', 'stash (w)', repo.changes.length > 0 ? 'note' : 'dim', work.stash),
        ...(repo.stashes > 0 ? [button('stash-pop', `restaurar (${repo.stashes})`, 'ok', () => work.pop()), button('stash-list', 'stashes', 'dim', work.stashes)] : []),
      ],
      on.width,
    ),
    ...branchSection,
  ]
}
