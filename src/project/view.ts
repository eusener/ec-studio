// project/view.ts: o que a aba Projeto mostra.
import { warning } from '../pane/lines.ts'
import { BLANK, bold, cell, paragraph, seg, textLine, title } from '../pane/lines.ts'
import type { Line, Seg } from '../pane/lines.ts'
import { aheadBehind } from '../git/view.ts'
import { ICON } from '../icons.ts'
import type { Overview } from '../types.ts'
import { homePath } from '../ui-kit.ts'
import type { ToneName } from '../ui-kit.ts'

const languageLines = (info: Overview, width: number): Line[] => {
  let used = 0
  const segs = info.langs.map((lang, at): Seg => {
    const size = at === info.langs.length - 1 ? width - used : Math.min(width - used, Math.round(lang.share * width))
    used += size

    return { text: '━'.repeat(Math.max(0, size)), color: lang.color }
  })

  return [
    title(ICON.stack, 'Linguagens', 'link'),
    ...(info.langs.length === 0 ? [textLine('  nenhum código rastreado pelo git', 'dim')] : [{ cells: [{ segs }] }]),
    ...info.langs.map((lang): Line => ({
      cells: [{ segs: [{ text: '● ', color: lang.color }, seg(lang.name)], flex: 'end' }],
      right: [cell(seg(`${Math.round(lang.share * 100)}%`, 'dim'))],
    })),
  ]
}

const stackLines = (info: Overview, width: number): Line[] =>
  info.stack.length === 0 ? [] : [BLANK, title(ICON.stack, 'Stack', 'link'), ...paragraph(info.stack.join(' · '), width, 'fg', '  ')]

export const projectLines = (info: Overview | undefined, home: string | undefined, on: { width: number; wide: boolean }): Line[] => {
  if (info === undefined) return [textLine('lendo o projeto…', 'dim')]
  const counts: readonly (readonly [number, string, ToneName])[] = [
    [info.conflicts, 'em conflito', 'bad'],
    [info.staged, 'em stage', 'ok'],
    [info.modified, 'modificados', 'warn'],
    [info.untracked, 'novos', 'ok'],
    [info.stashes, 'no stash', 'note'],
  ]
  const isClean = info.conflicts + info.staged + info.modified + info.untracked === 0
  const git: Line[] = !info.isRepo
    ? warning('sem repositório git', '', 'rode git init para começar', on.width)
    : [
        {
          cells: [{ segs: [seg(`${ICON.branch} `, 'git'), bold(info.isDetached ? 'HEAD solto' : (info.branch ?? 'HEAD'))], flex: 'end' }],
          right: info.isDetached ? [] : [aheadBehind(info)],
        },
        ...(isClean ? [textLine(`${ICON.check} árvore limpa`, 'ok')] : []),
        ...counts.filter(([count]) => count > 0).map(([count, words, tone]): Line => ({ cells: [cell(bold(`${String(count).padStart(3)} `, tone), seg(words))] })),
        ...(info.commit === undefined
          ? [textLine('nenhum commit ainda', 'dim')]
          : [{ cells: [{ segs: [seg(`${info.commit.hash} `, 'link'), seg(info.commit.subject)], flex: 'end' as const }], right: [cell(seg(info.commit.age, 'dim'))] }]),
      ]

  return [
    { cells: [{ segs: [bold(`${ICON.identity} ${info.name}`, 'brand')], flex: 'end' }], right: info.version === undefined ? [] : [cell(seg(`v${info.version}`, 'dim'))] },
    { cells: [{ segs: [seg(homePath(info.root, home), 'dim')], flex: 'path' }] },
    ...(info.remote === undefined ? [] : [{ cells: [{ segs: [seg(`${ICON.remote} `, 'link'), seg(info.remote, 'link')], flex: 'end' as const }] }]),
    BLANK,
    title(ICON.branch, 'Git', 'git'),
    ...git,
    ...stackLines(info, on.width),
    ...(on.wide ? [] : [BLANK, ...languageLines(info, on.width)]),
  ]
}

export const projectDetail = (info: Overview | undefined, commits: Line[], width: number): Line[] =>
  info === undefined ? [] : [...languageLines(info, width), ...(info.isRepo ? [BLANK, ...commits] : [])]
