// diff/view.ts: a lista de arquivos mudados e o diff colorido de um deles.
import type { DrawContext } from '../core.ts'
import { matches } from '../files/state.ts'
import { isConflict } from '../git/commands.ts'
import { ICON } from '../icons.ts'
import { bold, button, cell, filterLine, seg, textLine, warning } from '../pane/lines.ts'
import type { Line } from '../pane/lines.ts'
import type { Ui } from '../pane/ui.ts'
import type { Change, Repo } from '../types.ts'
import type { ToneName } from '../ui-kit.ts'
import type { Diffs, ShownDiff } from './state.ts'

export const markOf = (change: Change): { mark: string; tone: ToneName } => {
  if (isConflict(change)) return { mark: '!', tone: 'bad' }
  const mark = change.x === '?' || change.x === ' ' ? change.y : change.x

  return { mark, tone: mark === '?' || mark === 'A' ? 'ok' : mark === 'D' ? 'bad' : 'warn' }
}

export const noRepo = (repo: Repo, width: number): Line[] =>
  repo.gitError === 'missing'
    ? warning('git não encontrado', 'o comando git não está no PATH', 'instale o git e atualize com r', width)
    : warning('sem repositório git', 'esta pasta não está num repositório', 'rode git init para começar', width)

const toneOf = (line: string): ToneName =>
  /^(@@|diff |index |\+\+\+ |--- |new file|deleted file|old mode|new mode|similarity|rename )/.test(line)
    ? 'dim'
    : line.startsWith('+') ? 'ok' : line.startsWith('-') ? 'bad' : 'fg'

export const diffText = (shown: ShownDiff | undefined): Line[] =>
  shown === undefined
    ? []
    : [
        { cells: [{ segs: [bold(shown.path, 'brand')], flex: 'path' }] },
        ...(shown.lines.length === 0 ? [textLine('sem diferenças para mostrar', 'dim')] : shown.lines.map(line => textLine(line, toneOf(line)))),
      ]

export const diffLines = (diffs: Diffs, repo: Repo, ui: Ui, on: DrawContext): Line[] => {
  if (!repo.isRepo) return noRepo(repo, on.width)
  if (diffs.reading()) {
    return [
      { cells: [button('diff-back', `${ICON.back} voltar (h)`, 'dim', () => diffs.back()?.())], right: [button('diff-helix', 'helix (e)', 'brand', diffs.actions.helix.run)] },
      ...diffText(diffs.shown()),
    ]
  }
  if (repo.changes.length === 0) return [textLine(`${ICON.check} árvore limpa: não há diffs`, 'ok')]
  const filter = ui.state.filter
  const shown = repo.changes.filter(change => matches(filter, change.path))

  return [
    ...filterLine(filter, () => ui.set({ filter: '', cursor: '' })),
    ...(shown.length === 0 ? [textLine(`  nada com «${filter}»; f troca o filtro`, 'dim')] : []),
    ...shown.map((change): Line => {
      const { mark, tone } = markOf(change)

      return {
        cells: [{ key: `diff:${change.path}`, press: () => diffs.press(change.path), segs: [bold(`${mark} `, tone), seg(change.path)], flex: 'path' }],
        right: [cell(seg(`+${change.added}`, 'ok'), seg(` -${change.removed}`, 'bad'))],
      }
    }),
  ]
}
