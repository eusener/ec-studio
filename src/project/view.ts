// project/view.ts: o que a aba Projeto mostra: o Resumo, e o Manual em manual-view.ts.
import type { DrawContext } from '../core.ts'
import { ICON } from '../icons.ts'
import { BLANK, bold, cell, seg, textLine, title } from '../pane/lines.ts'
import type { Line, Seg } from '../pane/lines.ts'
import type { Ui } from '../pane/ui.ts'
import type { Overview } from '../types.ts'
import { homePath } from '../ui-kit.ts'
import type { ToneName } from '../ui-kit.ts'
import { UNREAD } from './collect.ts'
import { manualDetail, manualLines } from './manual-view.ts'
import type { Project } from './state.ts'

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

const stackLines = (info: Overview): Line[] => [
  title(ICON.stack, 'Stack', 'link'),
  info.stack.length === 0
    ? textLine('  nada reconhecido na raiz', 'dim')
    : { cells: [{ segs: info.stack.flatMap((name, at) => [...(at === 0 ? [] : [seg(' · ', 'dim')]), bold(name, 'brand')]), flex: 'end' }] },
]

const gitLines = (info: Overview): Line[] => {
  if (!info.isRepo) return [textLine('sem git nesta pasta', 'dim')]
  const counts: readonly (readonly [number, string, ToneName])[] = [
    [info.conflicts, info.conflicts === 1 ? 'conflito' : 'conflitos', 'bad'],
    [info.staged, 'staged', 'ok'],
    [info.modified, info.modified === 1 ? 'modificado' : 'modificados', 'warn'],
    [info.untracked, info.untracked === 1 ? 'novo' : 'novos', 'ok'],
  ]
  const isClean = counts.every(([count]) => count === 0)
  const sync = [info.ahead > 0 ? ` ↑${info.ahead}` : '', info.behind > 0 ? ` ↓${info.behind}` : ''].join('')

  return [
    ...(!info.isStatusRead
      ? [textLine('o git status não respondeu', 'warn')]
      : [
          {
            cells: [{ segs: [bold(info.isDetached ? 'HEAD solto' : (info.branch ?? 'HEAD')), seg(sync, 'warn')], flex: 'end' as const }],
            right: info.isDetached || info.hasUpstream ? [] : [cell(seg('local', 'dim'))],
          },
          ...(isClean ? [textLine('✓ limpo', 'ok')] : []),
          ...counts.filter(([count]) => count > 0).map(([count, words, tone]) => textLine(`● ${count} ${words}`, tone)),
        ]),
    ...(info.stashes > 0 ? [textLine(`● ${info.stashes} ${info.stashes === 1 ? 'stash' : 'stashes'}`, 'note')] : []),
    ...(info.commits.length === 0 ? [textLine('nenhum commit ainda', 'dim')] : []),
    ...info.commits.map(({ hash, subject, age }): Line => ({ cells: [{ segs: [seg(`${hash} `, 'link'), seg(subject)], flex: 'end' }], right: [cell(seg(age, 'dim'))] })),
  ]
}

const codeLines = (info: Overview, width: number): Line[] => [...languageLines(info, width), BLANK, ...stackLines(info)]

export const projectLines = (project: Project, ui: Ui, home: string | undefined, on: DrawContext): Line[] => {
  if (project.sub() === 'manual') return manualLines(project, ui, home, on)
  const info = project.overview()
  if (info === undefined) return [project.hasFailed() ? textLine(`${ICON.warn} ${UNREAD}`, 'bad') : textLine('lendo o projeto…', 'dim')]

  return [
    { cells: [{ segs: [bold(`${ICON.identity} ${info.name}`, 'brand')], flex: 'end' }], right: info.version === undefined ? [] : [cell(seg(`v${info.version}`, 'dim'))] },
    { cells: [{ segs: [seg(homePath(info.root, home), 'dim')], flex: 'path' }] },
    ...(info.remote === undefined ? [] : [{ cells: [{ segs: [seg(`${ICON.remote} `, 'link'), seg(info.remote, 'link')], flex: 'end' as const }] }]),
    BLANK,
    title(ICON.branch, 'Git', 'git'),
    ...gitLines(info),
    ...(on.wide ? [] : [BLANK, ...codeLines(info, on.width)]),
  ]
}

/** A coluna direita do Workbench: no Resumo, as linguagens e a stack. */
export const projectDetail = (project: Project, width: number): Line[] => {
  if (project.sub() === 'manual') return manualDetail(project, width)
  const info = project.overview()

  return info === undefined ? [] : codeLines(info, width)
}
