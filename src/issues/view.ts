// issues/view.ts: a sub-aba Issues: o repositório, a causa quando não dá para ler, e as issues abertas
// em grupos de urgência, cada uma com os rótulos e as changes que a citam.
import type { DrawContext } from '../core.ts'
import { MAX_ISSUES, NAME_OF, isOwnHost, troubleHint, troubleTitle } from '../forge/common.ts'
import { HOST_KINDS } from '../forge/detect.ts'
import type { Issue } from '../forge/types.ts'
import { ICON } from '../icons.ts'
import { BLANK, bold, button, cell, filterLine, paragraph, seg, textLine } from '../pane/lines.ts'
import type { Line } from '../pane/lines.ts'
import type { Ui } from '../pane/ui.ts'
import type { ToneName } from '../ui-kit.ts'
import { problemDetail, problemLines } from './problems-view.ts'
import type { Issues } from './state.ts'
import { NO_URGENCY, URGENCIES, urgencyOf } from './urgency.ts'

const URGENCY_TONES: readonly ToneName[] = ['bad', 'warn', 'fg', 'dim', 'dim']

/** A issue nova: o botão e, em cima dele, o rascunho ou a pergunta. */
export const draftLines = (issues: Issues, origin: string, width: number): Line[] => {
  const draft = issues.draftOf(origin)

  return draft === undefined ? [] : paragraph(`${ICON.issue} ${draft.text}`, width, draft.isArmed ? 'warn' : 'dim')
}

/** As changes que citam a issue. */
const linkLines = (issues: Issues, number: number): Line[] => {
  const { active, archived } = issues.linkOf(number)
  if (active.length > 1) return [textLine(`   ${ICON.warn} ${active.length} changes: ${active.join(', ')}`, 'note')]
  if (active.length === 1) return [textLine(`   ⇐ ${active[0]}`, 'link')]

  return archived.length === 0 ? [] : [textLine(`   ⇐ ${archived.map(one => one.name).join(', ')} (arquivada)`, 'dim')]
}

const issueRows = (issues: Issues, ui: Ui, issue: Issue, width: number): Line[] => {
  const { number, title, labels } = issue
  const error = issues.closeErrors()[number]
  const linked = linkLines(issues, number)
  const [first, ...rest] = linked
  const closeKey = `close:${number}`
  const isAsking = ui.state.armed === closeKey
  const close = () => {
    ui.moveTo(`issue:${number}`)

    return issues.actions.apply.run()
  }

  return [
    { cells: [{ key: `issue:${number}`, press: () => issues.toChange(number), segs: [seg(`#${number} `, 'link'), seg(title)], flex: 'end' }] },
    ...(labels.length === 0 ? [] : [textLine(`   ${labels.join(' · ')}`, 'dim')]),
    ...(first === undefined ? [] : [issues.canClose(issue) ? { ...first, right: [{ press: close, segs: [seg(ui.ask(closeKey, 'x fechar', 'fechar'), isAsking ? 'warn' : 'fg')] }] } : first]),
    ...rest,
    ...(error === undefined ? [] : paragraph(`${ICON.warn} ${error}`, width, 'bad', '   ')),
    ...(ui.state.armed === `comment:${number}`
      ? [textLine(`   ${ui.ask(`comment:${number}`, '', 'publicar')}`, 'warn')]
      : (issues.comments()[number] ?? '').trim() === '' ? [] : [textLine('   comentário guardado · c reabre', 'dim')]),
  ]
}

const listLines = (issues: Issues, ui: Ui, width: number): Line[] => {
  const shown = issues.shown().map(issue => ({ issue, urgency: urgencyOf(issue.labels) }))
  const isGrouped = shown.some(one => one.urgency !== NO_URGENCY)

  return shown.flatMap(({ issue, urgency }, at) => {
    const isFirst = isGrouped && shown[at - 1]?.urgency !== urgency
    const count = isFirst ? shown.filter(one => one.urgency === urgency).length : 0

    return [
      ...(isFirst ? [{ cells: [cell(bold(URGENCIES[urgency] ?? 'sem urgência', URGENCY_TONES[urgency]), seg(` · ${count}`, 'dim'))] }] : []),
      ...issueRows(issues, ui, issue, width),
    ]
  })
}

export const issuesLines = (issues: Issues, ui: Ui, on: DrawContext): Line[] => {
  if (issues.problems.isListed()) return problemLines(issues, ui, on)
  const state = issues.state()
  const { forge, failure } = state
  const isUsable = failure === '' || (failure === 'failed' && state.isReady)
  const head = forge === undefined ? 'Issues' : `${NAME_OF[forge.kind]} · ${forge.repo}${isOwnHost(forge) ? ` em ${forge.host}` : ''}`

  return [
    { cells: [{ segs: [bold(`${ICON.issue} ${head}`, 'link'), ...(state.isLoading ? [seg(` ${ICON.spin}`, 'warn')] : [])], flex: 'end' }] },
    ...(state.remotes.length > 1 && forge !== undefined ? [textLine(`remoto ${forge.remote}${state.isPreset ? ', mas vale o gh repo set-default' : ''} · t troca`, 'dim')] : []),
    ...(state.goneRemote === '' ? [] : paragraph(`${ICON.warn} o remoto ${state.goneRemote} não existe mais${forge === undefined ? '' : `: usando ${forge.remote}`}`, on.width, 'warn')),
    ...(state.isRead ? [] : [textLine('  lendo as issues…', 'dim')]),
    ...(failure === ''
      ? []
      : [
          ...paragraph(`${ICON.warn} ${troubleTitle(state)}`, on.width, failure === 'unknown-host' || failure === 'disabled' ? 'warn' : 'bad'),
          ...paragraph(troubleHint(state), on.width, 'dim'),
        ]),
    ...(failure === 'unknown-host' ? HOST_KINDS.map(({ kind, label }): Line => ({ cells: [button(`kind:${kind}`, label, 'fg', () => issues.setKind(state.error, kind))] })) : []),
    ...(!isUsable || !state.isRead
      ? []
      : [
          ...filterLine(ui.state.filter, () => ui.set({ filter: '', cursor: '' })),
          ...(state.issues.length === 0 && failure === ''
            ? [...paragraph(`nenhuma issue aberta no ${forge?.repo}`, on.width, 'dim', '  '), { cells: [button('browse', 'o abrir no navegador', 'fg', issues.actions.browse.run)] }]
            : state.issues.length > 0 && issues.shown().length === 0 ? [textLine(`  nada com «${ui.state.filter}»; f troca o filtro`, 'dim')] : []),
          ...listLines(issues, ui, on.width),
          ...(state.hasMore ? paragraph(`mostrando ${MAX_ISSUES} de mais de ${MAX_ISSUES} · o abrir no navegador`, on.width, 'dim') : []),
          BLANK,
          ...draftLines(issues, '', on.width),
          { cells: [button('new-issue', 'nova issue (a)', 'brand', issues.actions['new-issue'].run)] },
          ...(issues.problems.total() === 0 ? [] : [{ cells: [button('problems', `problemas do manual (${issues.problems.total()}) (m)`, 'link', issues.problems.open)] }]),
        ]),
  ]
}

/** A coluna direita do Workbench: a issue do cursor. */
export const issueDetail = (issues: Issues, on: DrawContext): Line[] => {
  if (issues.problems.isListed()) return problemDetail(issues, on)
  const issue = issues.current()
  if (issue === undefined) return []
  const linked = linkLines(issues, issue.number)
  const error = issues.closeErrors()[issue.number]

  return [
    ...paragraph(`${ICON.issue} #${issue.number} ${issue.title}`, on.width, 'brand'),
    textLine(issue.url, 'dim'),
    textLine(`atualizada em ${issue.updatedAt.slice(0, 10)}`, 'dim'),
    ...(issue.labels.length === 0 ? [] : paragraph(issue.labels.join(' · '), on.width, 'note')),
    BLANK,
    ...(linked.length === 0 ? [textLine('nenhuma change cita esta issue · n nova change', 'dim')] : linked),
    ...(issues.canClose(issue) ? paragraph('x fecha a issue: as changes dela estão arquivadas', on.width, 'warn') : []),
    ...(error === undefined ? [] : paragraph(`${ICON.warn} ${error}`, on.width, 'bad')),
  ]
}
