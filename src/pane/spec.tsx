// src/pane/spec.tsx: aba OpenSpec unificada (sub-abas Changes, Detalhe, Docs, Deps + ponte Git branch).
import { For, Show } from 'solid-js'

import { ICON } from '../icons.ts'
import {
  MAX_DOC_CHARS,
  MAX_TASK_ROWS,
  artifactMark,
  artifactTone,
  bar,
  blockersOf,
  buildOrder,
  depState,
  fileLabel,
  forField,
  isRunning,
} from '../openspec.ts'
import type { DepState } from '../openspec.ts'
import { filesOfArtifact } from '../state.ts'
import { SPEC_SUBS } from '../tabs.ts'
import type { Activity, SpecChange, SpecDoc, SpecProject, SpecSubTab, SpecTask, View } from '../types.ts'
import { truncate } from '../ui-kit.ts'
import type { ToneMap, ToneName } from '../ui-kit.ts'
import { Divider, SectionTitle } from './chrome.tsx'

const DEP_LOOK: Record<DepState, readonly [string, ToneName, string]> = {
  archived: [ICON.check, 'ok', 'arquivada'],
  done: [ICON.check, 'link', 'pronta'],
  pending: [ICON.lock, 'warn', 'ativa'],
  missing: [ICON.cross, 'bad', 'ausente'],
}

export function SpecActionBar(props: {
  tone: ToneMap
  view: View
  current: SpecChange
  isGitRepo: boolean
  onApply: () => void
  onReview: () => void
  onValidate: () => void
  onArchive: () => void
  onSpecBranch: () => void
}) {
  const applyArmed = () => props.view.armed === `apply:${props.current.name}`
  const archiveArmed = () => props.view.armed === `archive:${props.current.name}`

  return (
    <box flexDirection="column" marginTop={1} marginBottom={1}>
      <box flexDirection="row" flexWrap="wrap" gap={2}>
        <box flexShrink={0} onMouseDown={() => props.onApply()}>
          <text fg={props.tone.onBrand} bg={applyArmed() ? props.tone.warn : props.tone.ok}>
            <b>{` ${ICON.play} ${applyArmed() ? 'executar? x' : 'executar (x)'} `}</b>
          </text>
        </box>
        <box flexShrink={0} onMouseDown={() => props.onReview()}>
          <text fg={props.tone.note}>
            <b>{`${ICON.review} revisar (v)`}</b>
          </text>
        </box>
      </box>

      <box flexDirection="row" flexWrap="wrap" gap={2} marginTop={1}>
        <box flexShrink={0} onMouseDown={() => props.onValidate()}>
          <text fg={props.tone.link}>{`${ICON.valid} validar (y)`}</text>
        </box>
        <box flexShrink={0} onMouseDown={() => props.onArchive()}>
          <text fg={archiveArmed() ? props.tone.warn : props.tone.dim}>
            {`${ICON.archive} ${archiveArmed() ? 'arquivar? z' : 'arquivar (z)'}`}
          </text>
        </box>
        <Show when={props.isGitRepo}>
          <box flexShrink={0} onMouseDown={() => props.onSpecBranch()}>
            <text fg={props.tone.git}>{`${ICON.branch} branch (b)`}</text>
          </box>
        </Show>
      </box>
    </box>
  )
}

export function SpecChangesList(props: {
  tone: ToneMap
  view: View
  project: SpecProject
  activity: Activity
  allChanges: readonly SpecChange[]
  visible: readonly SpecChange[]
  current: SpecChange | undefined
  width: number
  isGitRepo: boolean
  onOpenDetail: (change: SpecChange) => void
  onClearFilter: () => void
  onApply: () => void
  onReview: () => void
  onValidate: () => void
  onArchive: () => void
  onSpecBranch: () => void
  onNewChange: () => void
}) {
  return (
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

      <Show when={props.allChanges.length === 0}>
        <box flexDirection="column" marginBottom={1}>
          <text fg={props.tone.dim}>
            <i>Nenhuma change ativa.</i>
          </text>
          <box flexDirection="row">
            <text fg={props.tone.brand} flexShrink={0}>
              <b>n</b>
            </text>
            <text fg={props.tone.dim}> nova change</text>
          </box>
        </box>
      </Show>

      <Show when={props.allChanges.length > 0 && props.visible.length === 0}>
        <text fg={props.tone.dim}>
          <i>{`nada com «${props.view.filter.trim()}»`}</i>
        </text>
      </Show>

      <For each={props.visible}>
        {change => {
          const running = () => isRunning(change.name, props.activity)
          const blockers = () => blockersOf(change, props.project)
          const selected = () => change.name === props.current?.name
          const isComplete = () => change.totalTasks > 0 && change.completedTasks === change.totalTasks

          return (
            <box flexDirection="column" marginBottom={1}>
              <box flexDirection="row" justifyContent="space-between" onMouseDown={() => props.onOpenDetail(change)}>
                <box flexDirection="row" flexShrink={1}>
                  <Show
                    when={selected()}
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
                  <text fg={running() ? props.tone.ok : selected() ? props.tone.fg : props.tone.dim}>
                    <b>{truncate(change.name, Math.max(12, props.width - 5))}</b>
                  </text>
                </box>
                <box flexDirection="row" gap={1} flexShrink={0}>
                  <Show when={running()}>
                    <text fg={props.tone.ok}>{ICON.dot}</text>
                  </Show>
                  <Show when={blockers().length > 0}>
                    <text fg={props.tone.bad}>{ICON.lock}</text>
                  </Show>
                </box>
              </box>

              <box flexDirection="row" gap={1} marginLeft={2}>
                <text fg={isComplete() ? props.tone.ok : props.tone.warn} flexShrink={0}>
                  {bar(change.completedTasks, change.totalTasks)}
                </text>
                <text fg={props.tone.dim} flexShrink={0}>
                  {`${change.completedTasks}/${change.totalTasks}`}
                </text>
                <box flexDirection="row" flexShrink={0}>
                  <text fg={change.hasIntent ? props.tone.ok : props.tone.bad}>
                    <b>I</b>
                  </text>
                  <For each={change.artifacts}>
                    {art => (
                      <text fg={props.tone[artifactTone(art.status)]}>
                        <b>{(art.id[0] ?? '?').toUpperCase()}</b>
                      </text>
                    )}
                  </For>
                </box>
                <Show
                  when={change.review.exists}
                  fallback={
                    <text fg={props.tone.dim} flexShrink={0}>
                      {`${ICON.review}–`}
                    </text>
                  }
                >
                  <Show
                    when={change.review.open > 0}
                    fallback={
                      <text fg={props.tone.ok} flexShrink={0}>
                        {`${ICON.review}${ICON.check}`}
                      </text>
                    }
                  >
                    <text fg={props.tone.note} flexShrink={0}>
                      <b>{`${ICON.review}${change.review.open}`}</b>
                    </text>
                  </Show>
                </Show>
              </box>

              <Show when={running()}>
                <box flexDirection="row" marginLeft={2}>
                  <text fg={props.tone.ok} flexShrink={0}>{`${ICON.bolt} `}</text>
                  <text fg={props.tone.ok}>{truncate(props.activity.what, Math.max(10, props.width - 4))}</text>
                </box>
              </Show>
            </box>
          )
        }}
      </For>

      <Show when={props.current}>
        {cur => (
          <SpecActionBar
            tone={props.tone}
            view={props.view}
            current={cur()}
            isGitRepo={props.isGitRepo}
            onApply={props.onApply}
            onReview={props.onReview}
            onValidate={props.onValidate}
            onArchive={props.onArchive}
            onSpecBranch={props.onSpecBranch}
          />
        )}
      </Show>

      <Divider tone={props.tone} width={props.width} />
      <box marginTop={1} onMouseDown={() => props.onNewChange()}>
        <text fg={props.tone.brand}>
          <b>{`${ICON.plus} nova change (n)`}</b>
        </text>
      </box>
    </box>
  )
}

export function SpecDetailView(props: {
  tone: ToneMap
  view: View
  project: SpecProject
  activity: Activity
  current: SpecChange | undefined
  width: number
  cursorKey: string
  isCode: boolean
  isGitRepo: boolean
  pendingReconcile: readonly string[]
  onOpenArtifact: (id: string) => void
  onApply: () => void
  onReview: () => void
  onValidate: () => void
  onArchive: () => void
  onSpecBranch: () => void
  onReconcile: () => void
}) {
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
    <Show
      when={props.current}
      fallback={
        <text fg={props.tone.dim}>
          <i>Nenhuma change ativa. Pressione n para criar.</i>
        </text>
      }
    >
      {cur => {
        const change = () => cur()
        const blockers = () => blockersOf(change(), props.project)
        const running = () => isRunning(change().name, props.activity)
        const done = () => change().totalTasks > 0 && change().completedTasks === change().totalTasks

        const taskRows = () => {
          const rows: { text: string; color: string; bold?: boolean }[] = []
          const sections: { heading: SpecTask | undefined; items: SpecTask[] }[] = []

          for (const task of change().tasks) {
            if (task.isHeading || sections.length === 0) {
              sections.push({ heading: task.isHeading ? task : undefined, items: [] })
            }
            if (!task.isHeading) sections[sections.length - 1]?.items.push(task)
          }
          for (const part of sections) {
            const finished = part.items.filter(item => item.isDone).length
            const isFinished = part.items.length > 0 && finished === part.items.length

            if (part.heading !== undefined) {
              rows.push({
                text: `${isFinished ? ICON.check : ICON.dot} ${part.heading.text}  ${finished}/${part.items.length}`,
                color: isFinished ? props.tone.ok : props.tone.fg,
                bold: !isFinished,
              })
            }
            if (!isFinished) {
              for (const item of part.items) {
                rows.push({
                  text: `  ${item.isDone ? ICON.check : ICON.open} ${item.text}`,
                  color: item.isDone ? props.tone.dim : props.tone.fg,
                })
              }
            }
          }

          return rows
        }

        const ArtifactLine = (aProps: { id: string; children: unknown }) => {
          const hasFiles = () => filesOfArtifact(change(), aProps.id).length > 0

          return (
            <Show
              when={hasFiles()}
              fallback={
                <box flexDirection="row">
                  <text fg={props.tone.dim} flexShrink={0}>
                    {'  '}
                  </text>
                  {aProps.children}
                </box>
              }
            >
              <box flexDirection="row" onMouseDown={() => props.onOpenArtifact(aProps.id)}>
                <Cursor id={`spec-artifact:${aProps.id}`} />
                {aProps.children}
              </box>
            </Show>
          )
        }

        return (
          <box flexDirection="column">
            <box flexDirection="row">
              <text fg={running() ? props.tone.ok : props.tone.brand} flexShrink={0}>
                <b>{`${ICON.changes} `}</b>
              </text>
              <text fg={running() ? props.tone.ok : props.tone.fg}>
                <b>{truncate(change().name, Math.max(12, props.width - 3))}</b>
              </text>
            </box>
            <text fg={props.tone.dim}>
              {`${change().schema} · ${change().status}${running() ? ` · ${ICON.dot} ${props.activity.what}` : ''}`}
            </text>

            <box marginTop={1}>
              <Show
                when={change().hasIntent}
                fallback={<text fg={props.tone.bad}>{`${ICON.intent} sem INTENT.md (skill ec-spec-intent)`}</text>}
              >
                <text fg={props.tone.fg}>{`${ICON.intent} ${change().intent || 'INTENT.md sem objetivo'}`}</text>
              </Show>
            </box>

            <Show when={change().dependsOn.length > 0}>
              <text fg={blockers().length > 0 ? props.tone.bad : props.tone.link}>
                {`${blockers().length > 0 ? ICON.lock : ICON.link} depende de ${change().dependsOn.join(', ')}`}
              </text>
            </Show>

            <box flexDirection="row" justifyContent="space-between" marginTop={1}>
              <box flexDirection="row" gap={1} flexShrink={0}>
                <text fg={props.tone.dim}>tarefas</text>
                <text fg={done() ? props.tone.ok : props.tone.warn}>
                  {bar(change().completedTasks, change().totalTasks)}
                </text>
              </box>
              <text fg={done() ? props.tone.ok : props.tone.dim} flexShrink={0}>
                {`${change().completedTasks}/${change().totalTasks}`}
              </text>
            </box>

            <SectionTitle tone={props.tone} color={props.tone.note} title="Artefatos" />
            <ArtifactLine id="intent">
              <text fg={change().hasIntent ? props.tone.ok : props.tone.bad}>
                {`${change().hasIntent ? ICON.check : ICON.cross} intent`}
              </text>
            </ArtifactLine>
            <For each={change().artifacts}>
              {artifact => (
                <ArtifactLine id={artifact.id}>
                  <box flexDirection="row" flexShrink={1}>
                    <text fg={props.tone[artifactTone(artifact.status)]} flexShrink={0}>
                      {`${artifactMark(artifact.status)} ${artifact.id}`}
                    </text>
                    <Show when={artifact.requires.length > 0}>
                      <text fg={props.tone.dim}>
                        {truncate(` ⇐ ${artifact.requires.join(', ')}`, Math.max(8, props.width - artifact.id.length - 5))}
                      </text>
                    </Show>
                  </box>
                </ArtifactLine>
              )}
            </For>
            <ArtifactLine id="review">
              <text
                fg={
                  !change().review.exists
                    ? props.tone.dim
                    : change().review.open > 0
                      ? props.tone.note
                      : props.tone.ok
                }
              >
                {`${change().review.exists ? (change().review.open > 0 ? ICON.review : ICON.check) : ICON.open} review${
                  change().review.exists
                    ? ` ${change().review.answered} ok, ${change().review.open} aberta(s)`
                    : ' pendente'
                }`}
              </text>
            </ArtifactLine>
            <For each={change().review.openQuestions}>
              {question => <text fg={props.tone.note}>{`    ? ${question}`}</text>}
            </For>

            <SpecActionBar
              tone={props.tone}
              view={props.view}
              current={change()}
              isGitRepo={props.isGitRepo}
              onApply={props.onApply}
              onReview={props.onReview}
              onValidate={props.onValidate}
              onArchive={props.onArchive}
              onSpecBranch={props.onSpecBranch}
            />

            <Show when={props.pendingReconcile.length > 0}>
              <box marginBottom={1} onMouseDown={() => props.onReconcile()}>
                <text fg={props.tone.note}>
                  <b>{`${ICON.sync} reconciliar (${props.pendingReconcile.length}) (s)`}</b>
                </text>
              </box>
            </Show>

            <SectionTitle
              tone={props.tone}
              color={props.tone.note}
              title="Tarefas"
              badge={done() ? `${ICON.check} ok` : `${change().completedTasks}/${change().totalTasks}`}
              badgeColor={done() ? props.tone.ok : props.tone.dim}
            />
            <Show when={taskRows().length === 0}>
              <text fg={props.tone.dim}>
                <i>tasks.md ainda não existe.</i>
              </text>
            </Show>
            <For each={taskRows().slice(0, MAX_TASK_ROWS)}>
              {row => <text fg={row.color}>{row.bold ? <b>{row.text}</b> : row.text}</text>}
            </For>
            <Show when={taskRows().length > MAX_TASK_ROWS}>
              <text fg={props.tone.dim}>{`… mais ${taskRows().length - MAX_TASK_ROWS} linha(s)`}</text>
            </Show>
          </box>
        )
      }}
    </Show>
  )
}

export function SpecDepsView(props: {
  tone: ToneMap
  project: SpecProject
  changes: readonly SpecChange[]
  current: SpecChange | undefined
  width: number
}) {
  const ordering = () => buildOrder(props.changes)
  const blocks = (name: string) =>
    props.changes.filter(change => change.dependsOn.includes(name)).map(change => change.name)
  const sharedCapabilities = () => {
    const byCap = new Map<string, string[]>()

    for (const change of props.changes) {
      for (const cap of change.capabilities) {
        byCap.set(cap, [...(byCap.get(cap) ?? []), change.name])
      }
    }

    return [...byCap].filter(([, names]) => names.length > 1)
  }

  return (
    <box flexDirection="column">
      <SectionTitle
        tone={props.tone}
        color={props.tone.note}
        icon={ICON.link}
        title="Entre changes"
        badge={String(props.changes.length)}
        marginTop={0}
      />
      <Show when={props.changes.length === 0}>
        <text fg={props.tone.dim}>
          <i>Nenhuma change ativa.</i>
        </text>
      </Show>
      <For each={props.changes}>
        {change => {
          const blocked = () => blocks(change.name)
          const hasBlockers = () => blockersOf(change, props.project).length > 0

          return (
            <box flexDirection="column" marginBottom={1}>
              <box flexDirection="row">
                <text fg={hasBlockers() ? props.tone.bad : props.tone.brand} flexShrink={0}>
                  <b>{`${hasBlockers() ? ICON.lock : ICON.dot} `}</b>
                </text>
                <text fg={hasBlockers() ? props.tone.bad : props.tone.fg}>
                  <b>{truncate(change.name, Math.max(12, props.width - 3))}</b>
                </text>
              </box>
              <Show when={change.dependsOn.length === 0 && blocked().length === 0}>
                <text fg={props.tone.dim}>   sem dependências</text>
              </Show>
              <For each={change.dependsOn}>
                {dep => {
                  const [icon, toneKey, words] = DEP_LOOK[depState(dep, props.project)]

                  return (
                    <box flexDirection="row" justifyContent="space-between" marginLeft={2}>
                      <text fg={props.tone[toneKey]} flexShrink={1}>
                        {`⇐ ${icon} ${truncate(dep, Math.max(8, props.width - words.length - 8))}`}
                      </text>
                      <text fg={props.tone.dim} flexShrink={0}>
                        {words}
                      </text>
                    </box>
                  )
                }}
              </For>
              <Show when={blocked().length > 0}>
                <text fg={props.tone.link}>{`  ⇒ bloqueia ${blocked().join(', ')}`}</text>
              </Show>
            </box>
          )
        }}
      </For>

      <SectionTitle tone={props.tone} color={props.tone.note} icon={ICON.play} title="Ordem sugerida" />
      <For each={ordering().order}>
        {(name, idx) => (
          <box flexDirection="row">
            <text fg={props.tone.dim} flexShrink={0}>{`${String(idx() + 1).padStart(2)}. `}</text>
            <text fg={props.tone.fg}>{truncate(name, Math.max(12, props.width - 4))}</text>
          </box>
        )}
      </For>
      <Show when={ordering().cycle.length > 0}>
        <text fg={props.tone.bad}>{`${ICON.warn} ciclo: ${ordering().cycle.join(' ⇄ ')}`}</text>
      </Show>

      <SectionTitle tone={props.tone} color={props.tone.note} icon={ICON.warn} title="Capabilities" />
      <Show
        when={sharedCapabilities().length > 0}
        fallback={
          <text fg={props.tone.dim}>
            <i>Nenhuma capability em comum.</i>
          </text>
        }
      >
        <For each={sharedCapabilities()}>
          {([cap, names]) => (
            <box flexDirection="row">
              <text fg={props.tone.note} flexShrink={0}>
                <b>{`${cap}: `}</b>
              </text>
              <text fg={props.tone.fg}>{names.join(', ')}</text>
            </box>
          )}
        </For>
      </Show>

      <Show when={props.current && props.current.artifacts.length > 0}>
        {() => (
          <box flexDirection="column">
            <SectionTitle
              tone={props.tone}
              color={props.tone.note}
              icon={ICON.deps}
              title={`Artefatos · ${truncate(props.current!.name, Math.max(8, props.width - 14))}`}
            />
            <For each={props.current!.artifacts}>
              {art => (
                <box flexDirection="row" justifyContent="space-between">
                  <text fg={props.tone[artifactTone(art.status)]} flexShrink={0}>
                    {`${artifactMark(art.status)} ${art.id}`}
                  </text>
                  <text fg={props.tone.dim} flexShrink={1}>
                    {truncate(
                      art.requires.length > 0 ? `⇐ ${art.requires.join(' + ')}` : 'raiz',
                      Math.max(6, props.width - art.id.length - 4),
                    )}
                  </text>
                </box>
              )}
            </For>
          </box>
        )}
      </Show>
    </box>
  )
}

export function SpecTab(props: {
  tone: ToneMap
  view: View
  project: SpecProject
  doc: SpecDoc
  activity: Activity
  allChanges: readonly SpecChange[]
  visible: readonly SpecChange[]
  current: SpecChange | undefined
  isDocOpen: boolean
  width: number
  cursorKey: string
  isCode: boolean
  isGitRepo: boolean
  pendingReconcile: readonly string[]
  onSubTab: (sub: SpecSubTab) => void
  onOpenDetail: (change: SpecChange) => void
  onClearFilter: () => void
  onApply: () => void
  onReview: () => void
  onValidate: () => void
  onArchive: () => void
  onSpecBranch: () => void
  onNewChange: () => void
  onOpenArtifact: (id: string) => void
  onOpenFile: (file: string) => void
  onHelix: () => void
  onQuickEdit: () => void
  onOverwrite: () => void
  onReload: () => void
  onCancelConflict: () => void
  onReconcile: () => void
}) {
  const isLong = () => props.doc.text.length > MAX_DOC_CHARS
  const bodyLines = () =>
    forField(isLong() ? props.doc.text.slice(0, MAX_DOC_CHARS) : props.doc.text)
      .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
      .split('\n')

  const lineColor = (line: string): string => {
    if (line.startsWith('#')) return props.tone.brand
    if (line.startsWith('>')) return props.tone.note
    if (/^\s*- \[x\]/i.test(line)) return props.tone.ok
    if (/^\s*- \[ \]/.test(line)) return props.tone.warn
    if (line.startsWith('```') || line.startsWith('---')) return props.tone.dim

    return props.tone.fg
  }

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
    <Show
      when={props.project.isProject}
      fallback={
        <box flexDirection="column">
          <Show
            when={props.project.errorKind === 'missing'}
            fallback={
              <Show
                when={props.project.errorKind === 'failed'}
                fallback={
                  <>
                    <text fg={props.tone.fg}>esta pasta não usa OpenSpec</text>
                    <text fg={props.tone.dim}>rode `openspec init` para começar</text>
                  </>
                }
              >
                <text fg={props.tone.bad}>
                  <b>{`${ICON.warn} openspec list falhou`}</b>
                </text>
                <text fg={props.tone.dim}>{props.project.error}</text>
              </Show>
            }
          >
            <text fg={props.tone.bad}>
              <b>{`${ICON.warn} CLI openspec não encontrado`}</b>
            </text>
            <text fg={props.tone.dim}>instale com `npm i -g @fission-ai/openspec`</text>
          </Show>
        </box>
      }
    >
      <box flexDirection="column">
        {/* Sub-abas compactas ([ / ]) */}
        <box flexDirection="row" justifyContent="space-between" marginBottom={1}>
          <box flexDirection="row" gap={1} flexShrink={0}>
            <For each={SPEC_SUBS}>
              {def => {
                const active = () => props.view.specSub === def.sub

                return (
                  <box flexShrink={0} onMouseDown={() => props.onSubTab(def.sub)}>
                    <text
                      fg={active() ? props.tone.brand : props.tone.dim}
                      bg={active() ? props.tone.surface : undefined}
                    >
                      {active() ? <b>{` ${def.short} `}</b> : def.short}
                    </text>
                  </box>
                )
              }}
            </For>
          </box>
          <text fg={props.tone.dim} flexShrink={0}>
            [/]
          </text>
        </box>

        <Show when={props.view.specSub === 'changes'}>
          <SpecChangesList
            tone={props.tone}
            view={props.view}
            project={props.project}
            activity={props.activity}
            allChanges={props.allChanges}
            visible={props.visible}
            current={props.current}
            width={props.width}
            isGitRepo={props.isGitRepo}
            onOpenDetail={props.onOpenDetail}
            onClearFilter={props.onClearFilter}
            onApply={props.onApply}
            onReview={props.onReview}
            onValidate={props.onValidate}
            onArchive={props.onArchive}
            onSpecBranch={props.onSpecBranch}
            onNewChange={props.onNewChange}
          />
        </Show>

        <Show when={props.view.specSub === 'detail'}>
          <SpecDetailView
            tone={props.tone}
            view={props.view}
            project={props.project}
            activity={props.activity}
            current={props.current}
            width={props.width}
            cursorKey={props.cursorKey}
            isCode={props.isCode}
            isGitRepo={props.isGitRepo}
            pendingReconcile={props.pendingReconcile}
            onOpenArtifact={props.onOpenArtifact}
            onApply={props.onApply}
            onReview={props.onReview}
            onValidate={props.onValidate}
            onArchive={props.onArchive}
            onSpecBranch={props.onSpecBranch}
            onReconcile={props.onReconcile}
          />
        </Show>

        <Show when={props.view.specSub === 'docs'}>
          <Show
            when={props.current}
            fallback={
              <text fg={props.tone.dim}>
                <i>Nenhuma change ativa.</i>
              </text>
            }
          >
            {cur => (
              <Show
                when={props.isDocOpen}
                fallback={
                  <box flexDirection="column">
                    <box flexDirection="row" marginBottom={1}>
                      <text fg={props.tone.brand} flexShrink={0}>
                        <b>{`${ICON.changes} `}</b>
                      </text>
                      <text fg={props.tone.fg}>
                        <b>{truncate(cur().name, Math.max(12, props.width - 3))}</b>
                      </text>
                    </box>
                    <For each={cur().files}>
                      {file => (
                        <box flexDirection="row" onMouseDown={() => props.onOpenFile(file)}>
                          <Cursor id={`spec-file:${file}`} />
                          <text fg={file === 'INTENT.md' ? props.tone.note : props.tone.brand} flexShrink={0}>
                            {`${ICON.file} `}
                          </text>
                          <text fg={file === 'INTENT.md' ? props.tone.note : props.tone.fg}>
                            {truncate(fileLabel(file), Math.max(12, props.width - 5))}
                          </text>
                        </box>
                      )}
                    </For>
                    <Show when={props.pendingReconcile.length > 0}>
                      <box marginTop={1} onMouseDown={() => props.onReconcile()}>
                        <text fg={props.tone.note}>
                          <b>{`${ICON.sync} reconciliar (${props.pendingReconcile.length}) (s)`}</b>
                        </text>
                      </box>
                    </Show>
                  </box>
                }
              >
                <box flexDirection="column">
                  <box flexDirection="row" justifyContent="space-between">
                    <box flexShrink={0} onMouseDown={() => props.onOpenFile('')}>
                      <text fg={props.tone.dim}>{`${ICON.back} voltar (h)`}</text>
                    </box>
                    <text fg={props.tone.brand} flexShrink={1}>
                      <b>{truncate(fileLabel(props.view.specFile), Math.max(10, props.width - 13))}</b>
                    </text>
                  </box>
                  <box flexDirection="row" flexWrap="wrap" gap={2} marginTop={1}>
                    <box flexShrink={0} onMouseDown={() => props.onHelix()}>
                      <text fg={props.tone.brand}>
                        <b>{`${ICON.edit} helix (e)`}</b>
                      </text>
                    </box>
                    <Show when={!isLong()}>
                      <box flexShrink={0} onMouseDown={() => props.onQuickEdit()}>
                        <text fg={props.tone.fg}>{`${ICON.edit} editar (i)`}</text>
                      </box>
                    </Show>
                  </box>
                  <Show when={props.view.specEditConflict}>
                    <box flexDirection="column" marginTop={1}>
                      <text fg={props.tone.warn}>{`${ICON.warn} mudou no disco`}</text>
                      <box flexDirection="row" gap={2}>
                        <box onMouseDown={() => props.onOverwrite()}>
                          <text fg={props.tone.bad}>
                            <b>sobrescrever</b>
                          </text>
                        </box>
                        <box onMouseDown={() => props.onReload()}>
                          <text fg={props.tone.fg}>recarregar</text>
                        </box>
                        <box onMouseDown={() => props.onCancelConflict()}>
                          <text fg={props.tone.dim}>cancelar</text>
                        </box>
                      </box>
                    </box>
                  </Show>
                  <box flexDirection="column" marginTop={1}>
                    <For each={bodyLines()}>
                      {line => <text fg={lineColor(line)}>{line === '' ? ' ' : line}</text>}
                    </For>
                  </box>
                </box>
              </Show>
            )}
          </Show>
        </Show>

        <Show when={props.view.specSub === 'deps'}>
          <SpecDepsView
            tone={props.tone}
            project={props.project}
            changes={props.allChanges}
            current={props.current}
            width={props.width}
          />
        </Show>
      </box>
    </Show>
  )
}
