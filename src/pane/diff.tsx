// src/pane/diff.tsx: aba Diffs — lista de arquivos alterados e visualização colorida do diff.
import { For, Show } from 'solid-js'

import { ICON } from '../icons.ts'
import { filterMatches, statusMark, statusTone } from '../state.ts'
import type { Repo, View } from '../types.ts'
import { truncate, truncatePath } from '../ui-kit.ts'
import type { ToneMap } from '../ui-kit.ts'

export function NoRepoMessage(props: { tone: ToneMap; gitError: Repo['gitError'] }) {
  return (
    <box flexDirection="column">
      <Show
        when={props.gitError === 'missing'}
        fallback={
          <>
            <text fg={props.tone.fg}>esta pasta não é um repositório git</text>
            <text fg={props.tone.dim}>rode `git init` para começar</text>
          </>
        }
      >
        <text fg={props.tone.bad}>
          <b>{`${ICON.warn} CLI git não encontrado`}</b>
        </text>
        <text fg={props.tone.dim}>instale o git ou confira o PATH</text>
      </Show>
    </box>
  )
}

export function DiffTab(props: {
  tone: ToneMap
  view: View
  repo: Repo
  width: number
  cursorKey: string
  isCode: boolean
  onOpenDiff: (path: string) => void
  onBack: () => void
  onOpenHelix: (path: string) => void
  onClearFilter: () => void
}) {
  const changes = () => props.repo.changes.filter(change => filterMatches(props.view.filter, change.path))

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

  const diffLines = () => (props.repo.diff.trim() === '' ? [] : props.repo.diff.split('\n'))
  const lineTone = (line: string): string => {
    if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('diff ') || line.startsWith('index ')) {
      return props.tone.dim
    }
    if (line.startsWith('@@')) return props.tone.link
    if (line.startsWith('+')) return props.tone.ok
    if (line.startsWith('-')) return props.tone.bad

    return props.tone.fg
  }

  return (
    <Show when={props.repo.isRepo} fallback={<NoRepoMessage tone={props.tone} gitError={props.repo.gitError} />}>
      <Show
        when={props.view.diffPath !== ''}
        fallback={
          <box flexDirection="column">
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

            <Show when={props.repo.changes.length === 0}>
              <text fg={props.tone.ok}>{`${ICON.check} Árvore limpa, nenhum diff.`}</text>
            </Show>
            <Show when={props.repo.changes.length > 0 && changes().length === 0}>
              <text fg={props.tone.dim}>
                <i>{`nada com «${props.view.filter.trim()}»`}</i>
              </text>
            </Show>

            <For each={changes()}>
              {change => {
                const key = `diff:${change.path}`
                const color = props.tone[statusTone(change)]
                const stats = `+${change.added} -${change.removed}`

                return (
                  <box flexDirection="row" justifyContent="space-between" onMouseDown={() => props.onOpenDiff(change.path)}>
                    <box flexDirection="row" flexShrink={1}>
                      <Cursor id={key} />
                      <text fg={color} flexShrink={0}>
                        <b>{`${statusMark(change)} `}</b>
                      </text>
                      <text fg={props.tone.fg}>
                        {truncatePath(change.path, Math.max(10, props.width - stats.length - 5))}
                      </text>
                    </box>
                    <box flexDirection="row" flexShrink={0}>
                      <text fg={props.tone.ok}>{`+${change.added}`}</text>
                      <text fg={props.tone.dim}> </text>
                      <text fg={props.tone.bad}>{`-${change.removed}`}</text>
                    </box>
                  </box>
                )
              }}
            </For>
          </box>
        }
      >
        <box flexDirection="column">
          <box flexDirection="row" justifyContent="space-between" marginBottom={1}>
            <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onBack()}>
              <Cursor id="diff-back" />
              <text fg={props.tone.dim}>{`${ICON.back} voltar`}</text>
            </box>
            <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onOpenHelix(props.view.diffPath)}>
              <Cursor id="diff-edit" />
              <text fg={props.tone.brand}>{`${ICON.edit} helix`}</text>
            </box>
          </box>
          <text fg={props.tone.warn}>
            <b>{truncatePath(props.view.diffPath, props.width)}</b>
          </text>
          <Show
            when={diffLines().length > 0}
            fallback={
              <text fg={props.tone.dim}>
                <i>Sem diferenças para mostrar.</i>
              </text>
            }
          >
            <box flexDirection="column" marginTop={1}>
              <For each={diffLines()}>{line => <text fg={lineTone(line)}>{line}</text>}</For>
            </box>
          </Show>
        </box>
      </Show>
    </Show>
  )
}
