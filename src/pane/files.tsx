// src/pane/files.tsx: aba Arquivos — lista da pasta, filtro, status git e abertura no Helix.
import { For, Show } from 'solid-js'

import { FILE_ICONS, ICON } from '../icons.ts'
import { join } from '../paths.ts'
import { filterMatches, statusMark, statusTone } from '../state.ts'
import type { Change, Repo, View } from '../types.ts'
import { truncate, truncatePath } from '../ui-kit.ts'
import type { ToneMap } from '../ui-kit.ts'

export function FilesTab(props: {
  tone: ToneMap
  view: View
  repo: Repo
  width: number
  cursorKey: string
  isCode: boolean
  onDirUp: () => void
  onOpenDir: (relPath: string) => void
  onOpenFile: (relPath: string) => void
  onClearFilter: () => void
}) {
  const byPath = () => {
    const map = new Map<string, Change>()

    for (const change of props.repo.changes) {
      map.set(change.path, change)
    }

    return map
  }
  const entries = () => props.repo.entries.filter(entry => filterMatches(props.view.filter, entry.name))
  const nameBudget = () => Math.max(12, props.width - 7)

  const Cursor = (cProps: { id: string }) => (
    <Show
      when={props.isCode && cProps.id === props.cursorKey}
      fallback={
        <text fg={props.tone.dim} flexShrink={0}>
          {'  '}
        </text>
      }
    >
      <text fg={props.tone.brand} flexShrink={0}>
        <b>{'❯ '}</b>
      </text>
    </Show>
  )

  return (
    <box flexDirection="column">
      <box flexDirection="row" marginBottom={1}>
        <text fg={props.tone.link} flexShrink={0}>{`${ICON.home} `}</text>
        <text fg={props.tone.fg}>
          <b>{truncatePath(`/${props.view.dir}`, Math.max(12, props.width - 2))}</b>
        </text>
      </box>

      <Show when={props.view.filter.trim() !== ''}>
        <box flexDirection="row" justifyContent="space-between" marginBottom={1}>
          <box flexDirection="row" flexShrink={1}>
            <text fg={props.tone.dim} flexShrink={0}>
              {'filtro: '}
            </text>
            <text fg={props.tone.brand}>
              <b>{truncate(props.view.filter, Math.max(8, props.width - 10))}</b>
            </text>
          </box>
          <box onMouseDown={() => props.onClearFilter()} flexShrink={0}>
            <text fg={props.tone.dim}>×</text>
          </box>
        </box>
      </Show>

      <Show when={props.view.dir !== ''}>
        <box flexDirection="row" onMouseDown={() => props.onDirUp()}>
          <Cursor id="dir-up" />
          <text fg={props.tone.dim}>{`${ICON.up} ..`}</text>
        </box>
      </Show>

      <Show when={props.repo.entries.length === 0}>
        <text fg={props.tone.dim}>
          <i>Pasta vazia.</i>
        </text>
      </Show>
      <Show when={props.repo.entries.length > 0 && entries().length === 0}>
        <text fg={props.tone.dim}>
          <i>{`nada com «${props.view.filter.trim()}»`}</i>
        </text>
      </Show>

      <For each={entries()}>
        {entry => {
          const relPath = join(props.view.dir, entry.name).replace(/^\//, '')

          if (entry.isDir) {
            const key = `dir:${entry.name}`
            const isTouched = () => props.repo.changes.some(change => change.path.startsWith(`${relPath}/`))

            return (
              <box flexDirection="row" justifyContent="space-between" onMouseDown={() => props.onOpenDir(relPath)}>
                <box flexDirection="row" flexShrink={1}>
                  <Cursor id={key} />
                  <text fg={props.tone.brand} flexShrink={0}>{`${ICON.folder} `}</text>
                  <text fg={props.tone.fg}>
                    <b>{truncate(entry.name, nameBudget())}</b>
                  </text>
                </box>
                <Show when={isTouched()}>
                  <text fg={props.tone.warn} flexShrink={0}>
                    {ICON.dot}
                  </text>
                </Show>
              </box>
            )
          }

          const key = `file:${entry.name}`
          const change = () => byPath().get(relPath)
          const ext = entry.name.includes('.') ? (entry.name.split('.').pop() ?? '') : ''
          const [icon, iconTone] = FILE_ICONS[ext.toLowerCase()] ?? [ICON.file, 'dim']
          const fileColor = () => {
            const ch = change()

            return ch === undefined ? props.tone.fg : props.tone[statusTone(ch)]
          }

          return (
            <box flexDirection="row" justifyContent="space-between" onMouseDown={() => props.onOpenFile(relPath)}>
              <box flexDirection="row" flexShrink={1}>
                <Cursor id={key} />
                <text fg={props.tone[iconTone]} flexShrink={0}>{`${icon} `}</text>
                <text fg={fileColor()}>{truncate(entry.name, nameBudget())}</text>
              </box>
              <Show when={change()}>
                {ch => (
                  <text fg={fileColor()} flexShrink={0}>
                    <b>{statusMark(ch())}</b>
                  </text>
                )}
              </Show>
            </box>
          )
        }}
      </For>
    </box>
  )
}
