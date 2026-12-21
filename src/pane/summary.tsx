// pane/summary.tsx: o que o ec-studio mostra fora do painel: o resumo na sidebar, a linha do painel
// recolhido e a linha de status.
import { For, Show, createMemo } from 'solid-js'

import { isConflict } from '../git/commands.ts'
import { ICON } from '../icons.ts'
import type { Studio } from '../studio.ts'
import type { Tab } from '../types.ts'
import type { ToneMap } from '../ui-kit.ts'
import { Row, Text } from './draw.tsx'
import { bold, cell, seg } from './lines.ts'
import type { Line, Seg } from './lines.ts'
import { TITLE } from './studio.tsx'

const WIDTH = 32
const NOTICE_WIDTH = 60

/** `#12 #15 prontas para fechar · Issues` */
export const readyWords = (numbers: readonly number[]): string =>
  `${ICON.issue} ${numbers.map(number => `#${number}`).join(' ')} ${numbers.length === 1 ? 'pronta' : 'prontas'} para fechar · Issues`

/** No máximo uma linha por área, e só das que têm o que dizer. */
export const summaryOf = (studio: Studio): { tab: Tab; segs: Seg[]; open?: () => unknown }[] => {
  const { repo, specs, issues, ci, security } = studio
  const alerts = security.summary()
  const conflicts = repo.changes.filter(isConflict).length
  const change = specs.running() ?? specs.all().find(one => one.completedTasks > 0 && one.completedTasks < one.totalTasks)
  const open = specs.all().reduce((sum, one) => sum + one.review.open, 0)
  const sync = [repo.ahead > 0 ? ` ↑${repo.ahead}` : '', repo.behind > 0 ? ` ↓${repo.behind}` : ''].join('')

  return [
    ...(repo.isRepo ? [{ tab: 'git' as const, segs: [seg(`${ICON.branch} `, 'git'), bold(`${repo.branch}${sync}`)] }] : []),
    ...(ci.summary() === undefined ? [] : [{ tab: 'git' as const, segs: [bold(ci.summary()?.text ?? '', ci.summary()?.tone)], open: () => studio.openGitSub('ci') }]),
    ...(alerts === undefined ? [] : [{ tab: 'git' as const, segs: [bold(`Segurança ${alerts.text}`, alerts.tone)], open: () => studio.openGitSub('security') }]),
    ...(repo.changes.length > 0 ? [{ tab: 'diff' as const, segs: [seg(`${ICON.dot} ${repo.changes.length} ${repo.changes.length === 1 ? 'alterado' : 'alterados'}`, 'warn')] }] : []),
    ...(conflicts > 0 ? [{ tab: 'git' as const, segs: [bold(`${ICON.warn} ${conflicts} em conflito`, 'bad')] }] : []),
    ...(change === undefined ? [] : [{ tab: 'spec' as const, segs: [seg(`${ICON.spec} ${change.name} ${change.completedTasks}/${change.totalTasks}`, 'ok')] }]),
    ...(open > 0 ? [{ tab: 'spec' as const, segs: [seg(`${ICON.review} ${open} ${open === 1 ? 'pergunta aberta' : 'perguntas abertas'}`, 'note')] }] : []),
    ...(issues.notice().length > 0 ? [{ tab: 'spec' as const, segs: [seg(readyWords(issues.notice()), 'warn')], open: issues.openNotice }] : []),
  ]
}

export const Summary = (props: { studio: Studio; tone: ToneMap }) => {
  const { studio } = props
  const rows = createMemo(() => summaryOf(studio))

  return (
    <Show when={rows().length > 0}>
      <box flexDirection="column">
        <Text seg={bold(TITLE, 'brand')} tone={props.tone} />
        <For each={rows()}>
          {one => {
            const open = () => {
              studio.win.enter()
              if (one.open === undefined) studio.setTab(one.tab)
              else one.open()
            }
            const line: Line = { cells: [{ press: open, segs: one.segs, flex: 'end' }] }

            return <Row line={line} width={WIDTH} tone={props.tone} cursor={''} onPress={(_, run) => void run()} />
          }}
        </For>
      </box>
    </Show>
  )
}

export const CollapsedLine = (props: { studio: Studio; tone: ToneMap }) => {
  const { win, screen } = props.studio
  const line = (): Line => ({ cells: [{ press: win.enter, segs: [seg('── ', 'dim'), bold(TITLE, 'brand'), seg(' [+] ', 'dim'), bold(screen.chord(), 'brand'), seg(' abre', 'dim')] }] })

  return (
    <Show when={!win.isOpen()}>
      <Row line={line()} width={WIDTH} tone={props.tone} cursor={''} onPress={(_, run) => void run()} />
    </Show>
  )
}

/** As issues que uma change recém-arquivada resolveu: o clique leva a elas, e o × dispensa o aviso. */
export const NoticeLine = (props: { studio: Studio; tone: ToneMap }) => {
  const { win, issues } = props.studio
  const open = () => {
    win.enter()
    issues.openNotice()
  }
  const line = (): Line => ({ cells: [{ press: open, segs: [seg(readyWords(issues.notice()), 'warn')], flex: 'end' }, { press: issues.dismiss, segs: [seg(' ×', 'dim')] }] })

  return (
    <Show when={issues.notice().length > 0}>
      <Row line={line()} width={NOTICE_WIDTH} tone={props.tone} cursor={''} onPress={(_, run) => void run()} />
    </Show>
  )
}

/** O modo, e o andamento das changes quando há alguma. */
export const Status = (props: { studio: Studio; tone: ToneMap }) => {
  const { win, specs } = props.studio
  const segs = createMemo((): Seg[] => {
    const mode = win.mode()
    const running = specs.running()
    const open = specs.all().reduce((sum, one) => sum + one.review.open, 0)

    return [
      ...(mode === 'normal' ? [] : [{ text: ` ${mode.toUpperCase()} · ${TITLE} `, tone: 'onBrand' as const, bg: 'brand' as const, bold: true }, seg(' ')]),
      ...(specs.all().length === 0 ? [] : [seg(`${ICON.spec} ${specs.all().length} chg`, 'dim')]),
      ...(running === undefined ? [] : [seg(` ${ICON.dot} ${running.name} ${running.completedTasks}/${running.totalTasks}`, 'ok')]),
      ...(open > 0 ? [seg(` ${ICON.review} ${open}`, 'note')] : []),
    ]
  })

  return (
    <box flexDirection="row" flexShrink={0}>
      <For each={cell(...segs()).segs}>{one => <Text seg={one} tone={props.tone} />}</For>
    </box>
  )
}
