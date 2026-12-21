// pane/draw.tsx: desenha as linhas que as abas descrevem, só as que cabem na janela.
import type { MouseEvent, TextareaRenderable } from '@opentui/core'
import { For, Index, Show, createMemo, onMount } from 'solid-js'

import type { ToneMap } from '../ui-kit.ts'
import { fit, rowsOf } from './lines.ts'
import type { Cell, Line, Seg } from './lines.ts'
import type { Field, Ui } from './ui.ts'

const BOLD = 1

export const Text = (props: { seg: Seg; tone: ToneMap }) => (
  <text
    fg={props.seg.color ?? props.tone[props.seg.tone ?? 'fg']}
    bg={props.seg.bg === undefined ? undefined : props.tone[props.seg.bg]}
    attributes={props.seg.bold === true ? BOLD : 0}
    wrapMode="none"
    flexShrink={0}
    selectable={false}
  >
    {props.seg.text}
  </text>
)

type Press = (key: string | undefined, run: () => unknown) => void

const CellView = (props: { cell: Cell; tone: ToneMap; isCursor: boolean; onPress: Press }) => (
  <box
    flexDirection="row"
    flexShrink={0}
    onMouseUp={event => {
      if (event.button === 0 && props.cell.press !== undefined) props.onPress(props.cell.key, props.cell.press)
    }}
  >
    <Show when={props.cell.key !== undefined}>
      <Text seg={{ text: props.isCursor ? '❯ ' : '  ', tone: 'brand', bold: true }} tone={props.tone} />
    </Show>
    {/* O OpenTUI dá uma coluna a um texto vazio, e a linha perderia o fim. */}
    <For each={props.cell.segs.filter(one => one.text !== '')}>{seg => <Text seg={seg} tone={props.tone} />}</For>
  </box>
)

export const Row = (props: { line: Line; width: number; tone: ToneMap; cursor: string; onPress: Press }) => {
  const made = createMemo(() => fit(props.line, props.width))
  const view = (cell: Cell) => (
    <CellView cell={cell} tone={props.tone} isCursor={cell.key !== undefined && cell.key === props.cursor} onPress={props.onPress} />
  )

  return (
    <box flexDirection="row" height={1} width={props.width} flexShrink={0} overflow="hidden">
      <For each={made().cells}>{view}</For>
      <box width={made().gap} flexShrink={0} />
      <For each={made().right}>{view}</For>
    </box>
  )
}

/** O campo com o teclado. O texto vai para os rascunhos a cada tecla, e volta deles ao remontar. */
const FieldView = (props: { field: Field; rows: number; width: number; tone: ToneMap; ui: Ui }) => {
  let area: TextareaRenderable | undefined
  const isLong = () => (props.field.rows ?? 1) > 1
  onMount(() => {
    if (area === undefined) return
    area.focus()
    area.gotoBufferEnd()
  })

  return (
    <box width={props.width} height={props.rows} flexShrink={0} paddingLeft={2}>
      <textarea
        ref={(made: TextareaRenderable) => {
          area = made
        }}
        height={props.rows}
        width={Math.max(1, props.width - 2)}
        initialValue={props.ui.drafts.get(props.field.id) ?? ''}
        placeholder={props.field.placeholder}
        placeholderColor={props.tone.dim}
        textColor={props.tone.fg}
        focusedTextColor={props.tone.fg}
        cursorColor={props.tone.brand}
        wrapMode={isLong() ? 'word' : 'none'}
        keyBindings={[
          { name: 'return', action: 'submit' },
          { name: 'kpenter', action: 'submit' },
          ...(isLong()
            ? [
                { name: 'return', meta: true, action: 'newline' as const },
                { name: 'linefeed', action: 'newline' as const },
                { name: 'j', ctrl: true, action: 'newline' as const },
              ]
            : [{ name: 'linefeed', action: 'submit' as const }]),
        ]}
        onContentChange={() => {
          if (area !== undefined) props.ui.drafts.set(props.field.id, area.plainText)
        }}
        onSubmit={() => {
          const text = area?.plainText ?? ''
          void props.ui.submitField(isLong() ? text : text.replace(/\s*\n\s*/g, ' '))
        }}
      />
    </box>
  )
}



/** As linhas de uma coluna, de `top` em diante, até `height` linhas do terminal. */
export const Lines = (props: {
  lines: readonly Line[]
  top: number
  width: number
  height: number
  tone: ToneMap
  cursor: string
  ui: Ui
  onPress: Press
  onScroll: (by: number) => void
}) => {
  const shown = createMemo(() => {
    const some: Line[] = []
    let row = 0

    for (const line of props.lines) {
      if (row >= props.top + props.height) break
      if (row >= props.top) some.push(line)
      row += rowsOf(line)
    }

    return some
  })
  const wheel = (event: MouseEvent) => {
    const direction = event.scroll?.direction
    if (direction === 'up' || direction === 'down') props.onScroll(direction === 'up' ? -3 : 3)
  }

  return (
    <box flexDirection="column" width={props.width} height={props.height} flexShrink={0} overflow="hidden" onMouseScroll={wheel}>
      <Index each={shown()}>
        {line => (
          <Show when={line().field} fallback={<Row line={line()} width={props.width} tone={props.tone} cursor={props.cursor} onPress={props.onPress} />}>
            {(field: () => { rows: number }) => (
              <Show when={props.ui.field()}>
                {(open: () => Field) => <FieldView field={open()} rows={field().rows} width={props.width} tone={props.tone} ui={props.ui} />}
              </Show>
            )}
          </Show>
        )}
      </Index>
    </box>
  )
}
