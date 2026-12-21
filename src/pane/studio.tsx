// pane/studio.tsx: a moldura do painel: a régua do cabeçalho, as abas, a lista (e o detalhe, no
// Workbench) e o rodapé de teclas.
import { For, Show, createMemo } from 'solid-js'

import pkg from '../../package.json' with { type: 'json' }
import { ICON } from '../icons.ts'
import type { Studio } from '../studio.ts'
import { LONG_LABELS, SPEC_SUBS, TABS, TAB_DIGITS } from '../tabs.ts'
import type { ToneMap } from '../ui-kit.ts'
import { textWidth } from '../ui-kit.ts'
import { Lines, Row, Text } from './draw.tsx'
import { bold, cell, seg } from './lines.ts'
import type { Cell, Line, Seg } from './lines.ts'

export const TITLE = 'ec-studio'
const NONE = '\0'

const Rule = (props: { width: number; tone: ToneMap }) => (
  <box height={1} flexShrink={0}>
    <Text seg={seg('─'.repeat(Math.max(0, props.width)), 'dim')} tone={props.tone} />
  </box>
)

const tag = (text: string): Seg => ({ text: ` ${text} `, tone: 'onBrand', bg: 'brand', bold: true })
/** Uma etiqueta clicável; sem `key`, o cursor não para nela. */
const click = (press: () => unknown, ...segs: Seg[]): Cell => ({ press, segs })

const joined = (cells: readonly Cell[]): Cell[] => cells.flatMap((one, at) => (at === 0 ? [one] : [cell(seg('  ')), one]))

export const StudioView = (props: { studio: Studio; width: number; height?: number; tone: ToneMap }) => {
  const { studio } = props
  const { ui, win } = studio
  const { state } = ui
  const width = () => Math.max(1, props.width)

  const header = createMemo((): Line => {
    const mode = win.mode()
    const right: Cell[] = [
      ...(mode === 'normal' ? [] : [cell(tag(mode.toUpperCase())), cell(seg(' '))]),
      click(studio.refreshAll, seg(ICON.refresh, 'brand')),
      cell(seg(' ')),
      click(win.collapse, seg('[-]', 'dim')),
    ]
    const name = [seg('── ', 'dim'), bold(TITLE, 'brand'), seg(` v${pkg.version} `, 'dim')]
    const used = [...right, { segs: name }].reduce((sum, one) => sum + one.segs.reduce((all, part) => all + textWidth(part.text), 0), 0)

    return { cells: [click(win.enter, ...name), cell(seg('─'.repeat(Math.max(0, width() - used - 1)), 'dim'))], right }
  })

  const tabs = createMemo((): Line => {
    const isLong = width() >= LONG_LABELS
    const { repo, specs } = studio
    const running = specs.running()
    /** No Workbench sobra lugar para dizer onde se está. */
    const where: Cell[] =
      !win.wide() || !repo.isRepo
        ? []
        : [
            cell(
              seg(`${ICON.branch} ${repo.branch}`, 'git'),
              ...(repo.hasUpstream ? [seg(` ↑${repo.ahead} ↓${repo.behind}`, 'dim')] : []),
              ...(repo.stashes > 0 ? [seg(` ${ICON.stash} ${repo.stashes}`, 'note')] : []),
              ...(running === undefined ? [] : [seg(` · ${running.name} ${running.completedTasks}/${running.totalTasks}`, 'ok')]),
            ),
          ]

    return {
      cells: joined(
        TABS.map((def, at) => {
          const label = `${at + 1} ${isLong ? def.label : def.short}`

          return click(() => studio.setTab(def.tab), state.tab === def.tab ? tag(label) : seg(label, 'dim'))
        }),
      ),
      right: where,
    }
  })
  const subs = createMemo((): Line => ({
    cells: joined(SPEC_SUBS.map(({ sub, label }) => click(() => studio.specs.setSub(sub), state.specSub === sub ? tag(label) : seg(label, 'dim')))),
    right: [cell(seg('[ ]', 'dim'))],
  }))

  const footer = createMemo((): Line => {
    const hint = (key: string, label: string, run: () => unknown): Cell => click(run, bold(key, 'brand'), seg(` ${label}  `, 'dim'))
    const mode = win.mode()
    if (mode === 'normal') return { cells: [hint(studio.screen.chord(), 'entra', win.enter), hint(TAB_DIGITS, 'abas, já dentro', win.enter)] }
    if (mode === 'insert') return { cells: [hint('Enter', 'confirma', () => undefined), hint('esc', 'prompt', () => studio.press('escape'))] }
    const help = hint('0', 'ajuda', () => studio.press('0'))
    const all = [
      ...studio.hints().map(one => hint(one.key, one.label, () => studio.press(one.key))),
      ...(studio.back() === undefined ? [] : [hint('h', 'volta', () => studio.press('h'))]),
      hint('l', 'aciona', () => studio.press('l')),
      hint('.', win.wide() ? 'doca' : 'workbench', () => studio.press('.')),
      hint('esc', 'prompt', () => studio.press('escape')),
    ]
    const size = (one: Cell) => one.segs.reduce((sum, part) => sum + textWidth(part.text), 0)
    let room = width() - size(help) - 1
    const fits: Cell[] = []

    for (const one of all) {
      room -= size(one)
      if (room < 0) break
      fits.push(one)
    }

    return { cells: fits, right: [help] }
  })
  const row = (line: () => Line) => (
    <Row line={line()} width={width()} tone={props.tone} cursor={NONE} onPress={(_, run) => studio.click(undefined, run)} />
  )
  const separator = () => (
    <box width={3} height="100%" flexShrink={0} flexDirection="column">
      <For each={Array.from({ length: 200 })}>{() => <Text seg={seg(' │ ', 'dim')} tone={props.tone} />}</For>
    </box>
  )
  const list = () => (
    <Lines
      lines={studio.lines()}
      top={ui.top()}
      width={studio.listWidth()}
      height={studio.listHeight()}
      tone={props.tone}
      cursor={win.mode() === 'normal' ? NONE : studio.cursor()}
      ui={ui}
      onPress={studio.click}
      onScroll={studio.scroll}
    />
  )
  const detail = () => (
    <Lines
      lines={studio.detail()}
      top={ui.detailTop()}
      width={studio.detailWidth()}
      height={studio.detailHeight()}
      tone={props.tone}
      cursor={NONE}
      ui={ui}
      onPress={studio.click}
      onScroll={studio.scrollDetail}
    />
  )

  return (
    <box flexDirection="column" width={width()} height={props.height ?? '100%'} overflow="hidden">
      {row(header)}
      {row(tabs)}
      <Show when={state.tab === 'spec' && !state.help && studio.specs.project.isProject}>{row(subs)}</Show>
      <box height={1} flexShrink={0}>
        <Show when={state.busy !== ''}>
          <Text seg={seg(`${ICON.spin} ${state.busy}`, 'warn')} tone={props.tone} />
        </Show>
      </box>
      <box
        flexGrow={1}
        flexShrink={1}
        minHeight={0}
        overflow="hidden"
        flexDirection={studio.isSplit() ? 'row' : 'column'}
        onSizeChange={function (this: { width: number; height: number }) {
          studio.setSize({ width: this.width, height: this.height })
        }}
      >
        {list()}
        <Show when={win.wide()}>
          <Show when={studio.isSplit()} fallback={<Rule width={width()} tone={props.tone} />}>
            {separator()}
          </Show>
          {detail()}
        </Show>
      </box>
      <Rule width={width()} tone={props.tone} />
      {row(footer)}
    </box>
  )
}
