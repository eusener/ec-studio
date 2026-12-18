// src/pane/chrome.tsx: cabeçalho, barra de 5 abas, ajuda (0) e legenda do ec-studio.
import { For, Show } from 'solid-js'

import { ICON } from '../icons.ts'
import { TITLE, VERSION } from '../repo.ts'
import {
  ENTER_CHORD,
  RUN_CHORDS,
  SIDEBAR_CHORD,
  TABS,
  TAB_DIGITS,
  WORKBENCH_CHORD,
  formatChord,
  labelsOf,
} from '../tabs.ts'
import type { ModeName, Tab, View } from '../types.ts'
import type { ToneMap } from '../ui-kit.ts'

export type KeyHint = {
  readonly id: string
  readonly hotkey: string
  readonly label: string
}

export function Divider(props: { tone: ToneMap; width: number }) {
  return <text fg={props.tone.border}>{'─'.repeat(Math.max(16, props.width))}</text>
}

export function SectionTitle(props: {
  tone: ToneMap
  color?: string
  icon?: string
  title: string
  badge?: string
  badgeColor?: string
  marginTop?: number
}) {
  return (
    <box flexDirection="row" justifyContent="space-between" marginTop={props.marginTop ?? 1}>
      <box flexDirection="row" flexShrink={0}>
        <Show when={props.icon !== undefined && props.icon !== ''}>
          <text fg={props.color ?? props.tone.brand}>
            <b>{`${props.icon} `}</b>
          </text>
        </Show>
        <text fg={props.color ?? props.tone.fg}>
          <b>{props.title}</b>
        </text>
      </box>
      <Show when={props.badge !== undefined && props.badge !== ''}>
        <text fg={props.badgeColor ?? props.tone.dim} flexShrink={0}>
          {props.badge}
        </text>
      </Show>
    </box>
  )
}

export function Header(props: {
  tone: ToneMap
  view: View
  mode: ModeName
  width: number
  onEnter: () => void
  onRefresh: () => void
  onExpand?: () => void
  onCollapse: () => void
  onTab: (tab: Tab) => void
}) {
  const isWide = () => props.width >= 46
  const showVersion = () => props.mode === 'normal' && props.width >= 32

  return (
    <box flexDirection="column" marginTop={1} marginBottom={1}>
      <Divider tone={props.tone} width={props.width} />

      <box flexDirection="row" justifyContent="space-between" marginTop={1}>
        <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onEnter()}>
          <text fg={props.tone.brand}>
            <b>{`${ICON.logo} ${TITLE}`}</b>
          </text>
          <Show when={showVersion()}>
            <text fg={props.tone.dim}>{` v${VERSION}`}</text>
          </Show>
        </box>

        <box flexDirection="row" gap={1} flexShrink={0}>
          <Show when={props.mode !== 'normal'}>
            <text
              fg={props.tone.onBrand}
              bg={props.mode === 'insert' ? props.tone.warn : props.tone.brand}
              flexShrink={0}
            >
              <b>{props.mode === 'insert' ? ' INS ' : ' CODE '}</b>
            </text>
          </Show>
          <Show when={props.onExpand !== undefined}>
            <box onMouseDown={() => props.onExpand?.()} flexShrink={0}>
              <text fg={props.tone.dim}>{ICON.expand}</text>
            </box>
          </Show>
          <box onMouseDown={() => props.onRefresh()} flexShrink={0}>
            <text fg={props.tone.brand}>{ICON.refresh}</text>
          </box>
          <box onMouseDown={() => props.onCollapse()} flexShrink={0}>
            <text fg={props.tone.dim}>[–]</text>
          </box>
        </box>
      </box>

      <box flexDirection="row" gap={1} marginTop={1}>
        <For each={TABS}>
          {(def, idx) => {
            const active = () => props.view.tab === def.tab
            const name = () => (isWide() ? def.label : def.short)

            return (
              <box onMouseDown={() => props.onTab(def.tab)} flexShrink={0}>
                <Show
                  when={active()}
                  fallback={
                    <box flexDirection="row" flexShrink={0}>
                      <text fg={props.tone.fg}>{`${idx() + 1}`}</text>
                      <text fg={props.tone.dim}>{` ${name()}`}</text>
                    </box>
                  }
                >
                  <text fg={props.tone.onBrand} bg={props.tone.brand} flexShrink={0}>
                    <b>{` ${idx() + 1} ${name()} `}</b>
                  </text>
                </Show>
              </box>
            )
          }}
        </For>
      </box>

      <Show when={props.view.busy !== ''}>
        <box flexDirection="row" marginTop={1}>
          <text fg={props.tone.warn} flexShrink={0}>
            <b>{`${ICON.spin} `}</b>
          </text>
          <text fg={props.tone.warn}>{props.view.busy}</text>
        </box>
      </Show>
    </box>
  )
}

export function HelpView(props: { tone: ToneMap; tabKeys: readonly KeyHint[] }) {
  const line = (key: string, words: string) => (
    <box flexDirection="row">
      <text fg={props.tone.brand} flexShrink={0}>
        <b>{`${key}`.padEnd(8)}</b>
      </text>
      <text fg={props.tone.fg}>{words}</text>
    </box>
  )

  return (
    <box flexDirection="column">
      <text fg={props.tone.note}>
        <b>Comum</b>
      </text>
      {line('j / k', 'desce / sobe cursor')}
      {line('l / ↵', 'aciona linha')}
      {line('h', 'volta um nível')}
      {line('g', 'topo / fim')}
      {line(TAB_DIGITS, labelsOf(TABS))}
      {line('[ / ]', 'sub-abas no OpenSpec')}
      {line('tab', 'abre/fecha Workbench')}
      {line('r', 'atualiza')}
      {line('0', 'abre/fecha ajuda')}
      {line('-', 'recolhe painel')}
      {line('q / esc', 'fecha Workbench / NORMAL')}

      <box marginTop={1}>
        <text fg={props.tone.note}>
          <b>Esta aba</b>
        </text>
      </box>
      <Show
        when={props.tabKeys.length > 0}
        fallback={
          <text fg={props.tone.dim}>
            <i>nenhuma tecla própria</i>
          </text>
        }
      >
        <For each={props.tabKeys}>{one => line(one.hotkey, one.label)}</For>
      </Show>

      <box marginTop={1}>
        <text fg={props.tone.note}>
          <b>Pelo prompt (^x = leader)</b>
        </text>
      </box>
      {line(formatChord(ENTER_CHORD), 'entra no CODE')}
      {line(formatChord(WORKBENCH_CHORD), 'abre/fecha Workbench')}
      {line(formatChord(SIDEBAR_CHORD), 'abre/fecha sidebar')}
      {line(formatChord(RUN_CHORDS), labelsOf(TABS))}
    </box>
  )
}

export function Legend(props: {
  tone: ToneMap
  mode: ModeName
  width: number
  showHelp: boolean
  hints: readonly KeyHint[]
  onEnter: () => void
  onCollapse: () => void
  onHelp: () => void
}) {
  return (
    <box flexDirection="column" marginTop={1}>
      <Divider tone={props.tone} width={props.width} />
      <Show
        when={props.mode !== 'normal'}
        fallback={
          <box flexDirection="row" justifyContent="space-between" onMouseDown={() => props.onEnter()}>
            <box flexDirection="row" flexShrink={0}>
              <text fg={props.tone.brand}>
                <b>{formatChord(ENTER_CHORD)}</b>
              </text>
              <text fg={props.tone.dim}> CODE</text>
            </box>
            <box flexDirection="row" flexShrink={0}>
              <text fg={props.tone.brand}>
                <b>{formatChord(WORKBENCH_CHORD)}</b>
              </text>
              <text fg={props.tone.dim}> tela</text>
            </box>
          </box>
        }
      >
        <box flexDirection="column">
          <Show when={!props.showHelp && props.hints.length > 0}>
            <box flexDirection="row" flexWrap="wrap" gap={1}>
              <For each={props.hints}>
                {one => (
                  <box flexDirection="row" flexShrink={0}>
                    <text fg={props.tone.brand}>
                      <b>{one.hotkey}</b>
                    </text>
                    <text fg={props.tone.dim}>{` ${one.label}`}</text>
                  </box>
                )}
              </For>
            </box>
          </Show>

          <box flexDirection="row" justifyContent="space-between" marginTop={props.showHelp ? 0 : 1}>
            <box flexDirection="row" gap={1} flexShrink={0}>
              <box flexDirection="row" flexShrink={0}>
                <text fg={props.tone.brand}>
                  <b>j/k</b>
                </text>
                <text fg={props.tone.dim}> nav</text>
              </box>
              <box flexDirection="row" flexShrink={0}>
                <text fg={props.tone.brand}>
                  <b>l</b>
                </text>
                <text fg={props.tone.dim}> ação</text>
              </box>
              <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onCollapse()}>
                <text fg={props.tone.brand}>
                  <b>-</b>
                </text>
                <text fg={props.tone.dim}> ocultar</text>
              </box>
            </box>

            <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onHelp()}>
              <text fg={props.tone.brand}>
                <b>0</b>
              </text>
              <text fg={props.tone.dim}>{props.showHelp ? ' fechar' : ' ajuda'}</text>
            </box>
          </box>
        </box>
      </Show>
    </box>
  )
}
