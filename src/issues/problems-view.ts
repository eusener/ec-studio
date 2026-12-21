// issues/problems-view.ts: a lista dos problemas do manual, no lugar das issues.
import type { DrawContext } from '../core.ts'
import { ICON } from '../icons.ts'
import { BLANK, button, cell, filterLine, paragraph, seg, textLine, title } from '../pane/lines.ts'
import type { Line } from '../pane/lines.ts'
import type { Ui } from '../pane/ui.ts'
import type { ToneName } from '../ui-kit.ts'
import type { ProblemLink, ProblemRow, Urgency } from './manual-problems.ts'
import { DUPLICATE, TOO_MANY } from './problems.ts'
import type { Issues } from './state.ts'
import { draftLines } from './view.ts'

export const URGENCY_TONE: Readonly<Record<Urgency, ToneName>> = { Crítica: 'bad', Alta: 'warn', Média: 'note', Baixa: 'dim' }

const linkWords = ({ number, isOpen }: ProblemLink): string => (number === 0 ? 'issue criada' : `#${number} ${isOpen ? 'aberta' : 'fechada'}`)

const rowLines = (issues: Issues, ui: Ui, row: ProblemRow, width: number): Line[] => {
  const { problems } = issues
  const link = problems.linkOf(row.id)
  const key = `prob:${row.id}`
  const isCurrent = problems.current() === row

  return [
    {
      cells: [{ key, press: () => ui.moveTo(key), segs: [seg(row.urgency, URGENCY_TONE[row.urgency]), seg(` · ${row.module} · `, 'dim'), seg(row.text.replace(/\s+/g, ' '))], flex: 'end' }],
      ...(link === undefined ? {} : { right: [cell(seg(linkWords(link), 'link'))] }),
    },
    ...(!isCurrent
      ? []
      : [
          ...paragraph(row.evidence, width, 'dim', '   '),
          textLine(`   ${row.module} · ${row.title}`, 'dim'),
          ...(ui.state.armed === `${DUPLICATE}${row.id}` ? paragraph(problems.duplicateAsk(row.id), width, 'warn', '   ') : []),
          ...draftLines(issues, `manual:${row.id}`, width),
        ]),
  ]
}

export const problemLines = (issues: Issues, ui: Ui, on: DrawContext): Line[] => {
  const { problems } = issues
  const { isLoading, error, hasMore } = problems.links()
  const back = button('problems-back', `${ICON.back} issues (m)`, 'dim', problems.leave)
  if (problems.total() === 0) return [textLine('o manual não está disponível', 'warn'), { cells: [back] }]
  const batch = problems.batchLabel()
  const why = error !== '' ? error : hasMore ? TOO_MANY : ''

  return [
    title(ICON.file, `problemas do manual (${problems.total()}) · ${issues.state().forge?.repo ?? ''}${isLoading ? ` ${ICON.spin}` : ''}`, 'link'),
    ...(why === '' ? [] : paragraph(`${ICON.warn} ${why}`, on.width, 'bad')),
    ...(problems.progress() === '' ? [] : paragraph(`${ICON.spin} ${problems.progress()}`, on.width, 'warn')),
    ...(batch === undefined ? [] : [{ cells: [{ ...button('problems-bulk', batch.text, batch.isArmed ? 'warn' : 'link', problems.createShown), flex: 'end' as const }] }]),
    ...filterLine(ui.state.filter, () => ui.set({ filter: '', cursor: '' })),
    ...(problems.shown().length === 0 ? [textLine(`  nada com «${ui.state.filter}»; f troca o filtro`, 'dim')] : []),
    ...problems.shown().flatMap(row => rowLines(issues, ui, row, on.width)),
    BLANK,
    { cells: [back] },
  ]
}

/** O problema do cursor, inteiro. */
export const problemDetail = (issues: Issues, on: DrawContext): Line[] => {
  const row = issues.problems.current()
  if (row === undefined) return []
  const link = issues.problems.linkOf(row.id)

  return [
    textLine(`${row.urgency} · ${row.module} · ${row.title}`, URGENCY_TONE[row.urgency], { bold: true }),
    textLine(link === undefined ? 'sem issue · a nova issue do problema' : linkWords(link), link === undefined ? 'dim' : 'link'),
    BLANK,
    ...row.text.split('\n').flatMap(line => paragraph(line, on.width)),
    BLANK,
    textLine('evidência', 'dim'),
    ...row.evidence.split('\n').flatMap(line => paragraph(line, on.width)),
    BLANK,
    textLine(`manual_tecnico/modulos/${row.file} · o abre`, 'dim'),
  ]
}
