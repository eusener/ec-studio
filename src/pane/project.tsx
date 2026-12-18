// src/pane/project.tsx: aba Projeto — identidade, git, linguagens e stack.
import { For, Show } from 'solid-js'

import type { Overview } from '../types.ts'
import { ICON as KIT, compactHomePath, truncate } from '../ui-kit.ts'
import type { ToneMap } from '../ui-kit.ts'
import { SectionTitle } from './chrome.tsx'

export function ProjectTab(props: { tone: ToneMap; overview: Overview | null; width: number }) {
  return (
    <Show
      when={props.overview}
      fallback={
        <text fg={props.tone.dim}>
          <i>lendo o projeto…</i>
        </text>
      }
    >
      {info => {
        const g = () => info()
        const counts = (): Array<readonly [number, string, string, string]> => [
          [g().conflicts, '✕', 'conflitos', props.tone.bad],
          [g().staged, '●', 'staged', props.tone.ok],
          [g().modified, 'Δ', 'modificados', props.tone.warn],
          [g().untracked, '?', 'novos', props.tone.dim],
          [g().stashes, '≡', 'stash', props.tone.link],
        ]
        const barSegments = () => {
          const langs = g().langs
          const totalWidth = Math.max(12, props.width)
          let used = 0

          return langs
            .map((lang, idx) => {
              const n = idx === langs.length - 1 ? totalWidth - used : Math.round(lang.share * totalWidth)
              const take = Math.max(0, Math.min(n, totalWidth - used))
              used += take

              return { name: lang.name, color: lang.color, bar: '━'.repeat(take) }
            })
            .filter(seg => seg.bar.length > 0)
        }

        return (
          <box flexDirection="column">
            <box flexDirection="row" justifyContent="space-between">
              <box flexDirection="row" flexShrink={1}>
                <text fg={props.tone.brand} flexShrink={0}>
                  <b>{`${KIT.identity} `}</b>
                </text>
                <text fg={props.tone.fg}>
                  <b>{truncate(g().name, Math.max(10, props.width - (g().version ? g().version!.length + 4 : 3)))}</b>
                </text>
              </box>
              <Show when={g().version !== undefined}>
                <text fg={props.tone.dim} flexShrink={0}>{`v${g().version}`}</text>
              </Show>
            </box>

            <text fg={props.tone.dim}>{compactHomePath(g().root, props.width)}</text>
            <Show when={g().remote !== undefined}>
              <box flexDirection="row">
                <text fg={props.tone.link} flexShrink={0}>{`${KIT.remote} `}</text>
                <text fg={props.tone.dim}>{truncate(g().remote!, Math.max(10, props.width - 2))}</text>
              </box>
            </Show>

            <SectionTitle tone={props.tone} color={props.tone.note} title="Git" />
            <Show
              when={g().isRepo}
              fallback={<text fg={props.tone.dim}>sem git nesta pasta</text>}
            >
              <box flexDirection="row" justifyContent="space-between">
                <box flexDirection="row" flexShrink={1}>
                  <text fg={props.tone.git} flexShrink={0}>
                    <b>{`${KIT.branch} `}</b>
                  </text>
                  <text fg={props.tone.fg}>
                    <b>{truncate(g().branch ?? 'HEAD', Math.max(10, props.width - 12))}</b>
                  </text>
                </box>

                <box flexDirection="row" flexShrink={0}>
                  <Show when={g().isDetached}>
                    <text fg={props.tone.warn}>solto</text>
                  </Show>
                  <Show when={!g().isDetached && g().hasUpstream}>
                    <text fg={g().ahead > 0 ? props.tone.ok : props.tone.dim}>{`↑${g().ahead}`}</text>
                    <text fg={props.tone.dim}> </text>
                    <text fg={g().behind > 0 ? props.tone.warn : props.tone.dim}>{`↓${g().behind}`}</text>
                  </Show>
                  <Show when={!g().isDetached && !g().hasUpstream}>
                    <text fg={props.tone.dim}>local</text>
                  </Show>
                </box>
              </box>

              <Show when={g().staged + g().modified + g().untracked + g().conflicts === 0}>
                <text fg={props.tone.ok}>✓ árvore limpa</text>
              </Show>
              <For each={counts().filter(([n]) => n > 0)}>
                {([n, mark, label, color]) => (
                  <box flexDirection="row" justifyContent="space-between">
                    <box flexDirection="row" flexShrink={0}>
                      <text fg={color}>{`${mark} `}</text>
                      <text fg={props.tone.dim}>{label}</text>
                    </box>
                    <text fg={color} flexShrink={0}>
                      <b>{String(n)}</b>
                    </text>
                  </box>
                )}
              </For>

              <Show when={g().commit}>
                {commit => (
                  <box flexDirection="column" marginTop={1}>
                    <box flexDirection="row" justifyContent="space-between">
                      <box flexDirection="row" flexShrink={0}>
                        <text fg={props.tone.link}>{`${KIT.commit} `}</text>
                        <text fg={props.tone.fg}>{commit().hash}</text>
                      </box>
                      <text fg={props.tone.dim} flexShrink={0}>
                        {commit().age}
                      </text>
                    </box>
                    <text fg={props.tone.dim}>{truncate(commit().subject, props.width)}</text>
                  </box>
                )}
              </Show>
            </Show>

            <SectionTitle tone={props.tone} color={props.tone.note} title="Linguagens" />
            <Show
              when={g().langs.length > 0}
              fallback={<text fg={props.tone.dim}>sem código detectado</text>}
            >
              <box flexDirection="row" marginBottom={1}>
                <For each={barSegments()}>{seg => <text fg={seg.color}>{seg.bar}</text>}</For>
              </box>
              <For each={g().langs}>
                {lang => {
                  const pct = `${Math.round(lang.share * 100)}%`

                  return (
                    <box flexDirection="row" justifyContent="space-between">
                      <box flexDirection="row" flexShrink={1}>
                        <text fg={lang.color} flexShrink={0}>
                          {'● '}
                        </text>
                        <text fg={props.tone.fg}>{truncate(lang.name, Math.max(8, props.width - pct.length - 3))}</text>
                      </box>
                      <text fg={props.tone.dim} flexShrink={0}>
                        {pct}
                      </text>
                    </box>
                  )
                }}
              </For>
            </Show>

            <Show when={g().stack.length > 0}>
              <SectionTitle tone={props.tone} color={props.tone.note} title="Stack" />
              <box flexDirection="row" flexWrap="wrap" gap={1}>
                <For each={g().stack}>
                  {item => (
                    <text fg={props.tone.fg} bg={props.tone.surface} flexShrink={0}>
                      {` ${item} `}
                    </text>
                  )}
                </For>
              </box>
            </Show>
          </box>
        )
      }}
    </Show>
  )
}
