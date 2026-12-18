// src/pane/git.tsx: aba Git & Worktrees unificada do ec-studio.
import { For, Show } from 'solid-js'

import { isConflict, isStaged, isUnstaged } from '../git.ts'
import { ICON } from '../icons.ts'
import { statusMark, statusTone } from '../state.ts'
import type { Change, Repo, View, Worktree } from '../types.ts'
import { compactHomePath, truncate, truncatePath } from '../ui-kit.ts'
import type { ToneMap } from '../ui-kit.ts'
import { Divider, SectionTitle } from './chrome.tsx'
import { NoRepoMessage } from './diff.tsx'

export function GitTab(props: {
  tone: ToneMap
  view: View
  repo: Repo
  width: number
  cursorKey: string
  isCode: boolean
  onStage: (path: string) => void
  onUnstage: (path: string) => void
  onStageAll: () => void
  onUnstageAll: () => void
  onEditMessage: () => void
  onGenerate: () => void
  onCommit: () => void
  onPush: () => void
  onFetch: () => void
  onPull: () => void
  onStashPush: () => void
  onStashPop: () => void
  onStashList: () => void
  onCreateBranch: () => void
  onPickBranch: () => void
  onRenameBranch: () => void
  onSwitchBranch: (branch: string) => void
  onMerge: (branch: string) => void
  onBranchOptions: (branch: string) => void
  onDeleteBranch: (branch: string) => void
  onCreateWorktree: () => void
  onRemoveWorktree: (tree: Worktree) => void
  onContinue: () => void
  onSkip: () => void
  onAbort: () => void
  onConflictHelix: (path: string) => void
  onKeepSide: (change: Change, side: 'ours' | 'theirs') => void
  onMarkResolved: (change: Change) => void
}) {
  const conflicts = () => props.repo.changes.filter(isConflict)
  const staged = () => props.repo.changes.filter(change => !isConflict(change) && isStaged(change))
  const unstaged = () => props.repo.changes.filter(change => !isConflict(change) && isUnstaged(change))
  const hasChanges = () => props.repo.changes.length > 0
  const canRenameCurrent = () => props.repo.branch !== '' && props.repo.branch !== 'HEAD solto'
  const canSkip = () => props.repo.operation === 'rebase' || props.repo.operation === 'cherry-pick'
  const pathBudget = () => Math.max(14, props.width - 7)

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

  const armedLabel = (key: string, words: string) => (props.view.armed === key ? `${words}? l` : words)

  const ConflictRow = (cProps: { change: Change }) => {
    const ch = cProps.change
    const oursKey = `ours:${ch.path}`
    const theirsKey = `theirs:${ch.path}`

    return (
      <box flexDirection="column" marginBottom={1}>
        <box flexDirection="row">
          <text fg={props.tone.bad} flexShrink={0}>
            <b>{`${ICON.warn} ${ch.x}${ch.y} `}</b>
          </text>
          <text fg={props.tone.fg}>
            <b>{truncatePath(ch.path, Math.max(12, props.width - 6))}</b>
          </text>
        </box>
        <box flexDirection="row" flexWrap="wrap" gap={1} marginLeft={1}>
          <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onConflictHelix(ch.path)}>
            <Cursor id={`c-edit:${ch.path}`} />
            <text fg={props.tone.brand}>{`${ICON.edit} helix`}</text>
          </box>
          <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onKeepSide(ch, 'ours')}>
            <Cursor id={`c-ours:${ch.path}`} />
            <text fg={props.view.armed === oursKey ? props.tone.warn : props.tone.link}>
              {armedLabel(oursKey, 'nosso')}
            </text>
          </box>
          <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onKeepSide(ch, 'theirs')}>
            <Cursor id={`c-theirs:${ch.path}`} />
            <text fg={props.view.armed === theirsKey ? props.tone.warn : props.tone.git}>
              {armedLabel(theirsKey, 'deles')}
            </text>
          </box>
          <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onMarkResolved(ch)}>
            <Cursor id={`c-done:${ch.path}`} />
            <text fg={props.tone.ok}>{`${ICON.check} ok`}</text>
          </box>
        </box>
      </box>
    )
  }

  return (
    <Show when={props.repo.isRepo} fallback={<NoRepoMessage tone={props.tone} gitError={props.repo.gitError} />}>
      <box flexDirection="column">
        <box flexDirection="row" justifyContent="space-between" marginBottom={1}>
          <box flexDirection="row" flexShrink={1}>
            <text fg={props.tone.git} flexShrink={0}>
              <b>{`${ICON.branch} `}</b>
            </text>
            <text fg={props.tone.fg}>
              <b>{truncate(props.repo.branch || 'HEAD', Math.max(10, props.width - 12))}</b>
            </text>
          </box>

          <box flexDirection="row" gap={1} flexShrink={0}>
            <Show when={props.repo.hasUpstream} fallback={<text fg={props.tone.dim}>local</text>}>
              <box flexDirection="row" flexShrink={0}>
                <text fg={props.repo.ahead > 0 ? props.tone.ok : props.tone.dim}>{`↑${props.repo.ahead}`}</text>
                <text fg={props.tone.dim}> </text>
                <text fg={props.repo.behind > 0 ? props.tone.warn : props.tone.dim}>{`↓${props.repo.behind}`}</text>
              </box>
            </Show>
            <Show when={props.repo.stashes > 0}>
              <text fg={props.tone.note} flexShrink={0}>{`${ICON.stash} ${props.repo.stashes}`}</text>
            </Show>
          </box>
        </box>

        <Show when={props.repo.operation !== ''}>
          <box flexDirection="column" marginBottom={1}>
            <SectionTitle
              tone={props.tone}
              color={props.tone.warn}
              icon={ICON.merge}
              title={`${props.repo.operation} ativo`}
              badge={conflicts().length > 0 ? `${conflicts().length} conflito(s)` : 'pronto'}
              badgeColor={conflicts().length > 0 ? props.tone.bad : props.tone.ok}
              marginTop={0}
            />
            <For each={conflicts()}>{ch => <ConflictRow change={ch} />}</For>
            <box flexDirection="row" flexWrap="wrap" gap={1} marginTop={1}>
              <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onContinue()}>
                <Cursor id="op-continue" />
                <text
                  fg={conflicts().length > 0 ? props.tone.dim : props.tone.onBrand}
                  bg={conflicts().length > 0 ? undefined : props.tone.ok}
                >
                  <b>{conflicts().length > 0 ? `${ICON.play} continuar (o)` : ` ${ICON.play} continuar (o) `}</b>
                </text>
              </box>
              <Show when={canSkip()}>
                <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onSkip()}>
                  <Cursor id="op-skip" />
                  <text fg={props.tone.warn}>{`${ICON.skip} pular`}</text>
                </box>
              </Show>
              <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onAbort()}>
                <Cursor id="op-abort" />
                <text fg={props.view.armed === 'abort' ? props.tone.warn : props.tone.bad}>
                  {`${ICON.stop} ${props.view.armed === 'abort' ? 'abortar? z' : 'abortar (z)'}`}
                </text>
              </box>
            </box>
          </box>
        </Show>

        <Show when={props.repo.operation === '' && conflicts().length > 0}>
          <box flexDirection="column" marginBottom={1}>
            <SectionTitle
              tone={props.tone}
              color={props.tone.bad}
              icon={ICON.warn}
              title="Conflitos"
              badge={String(conflicts().length)}
              badgeColor={props.tone.bad}
              marginTop={0}
            />
            <For each={conflicts()}>{ch => <ConflictRow change={ch} />}</For>
          </box>
        </Show>

        <SectionTitle
          tone={props.tone}
          color={props.tone.ok}
          icon={ICON.check}
          title="Em stage"
          badge={String(staged().length)}
          badgeColor={staged().length > 0 ? props.tone.ok : props.tone.dim}
          marginTop={0}
        />
        <Show when={staged().length === 0}>
          <text fg={props.tone.dim}>
            <i>  Nada em stage</i>
          </text>
        </Show>
        <For each={staged()}>
          {change => (
            <box flexDirection="row" onMouseDown={() => props.onUnstage(change.path)}>
              <Cursor id={`staged:${change.path}`} />
              <text fg={props.tone.ok} flexShrink={0}>{`${ICON.check} `}</text>
              <text fg={props.tone[statusTone(change)]} flexShrink={0}>
                <b>{`${change.x} `}</b>
              </text>
              <text fg={props.tone.fg}>{truncatePath(change.path, pathBudget())}</text>
            </box>
          )}
        </For>

        <SectionTitle
          tone={props.tone}
          color={props.tone.warn}
          icon={ICON.dot}
          title="Alterações"
          badge={String(unstaged().length)}
          badgeColor={unstaged().length > 0 ? props.tone.warn : props.tone.dim}
        />
        <Show when={unstaged().length === 0}>
          <text fg={props.tone.dim}>
            <i>  Árvore limpa</i>
          </text>
        </Show>
        <For each={unstaged()}>
          {change => {
            const isDiscardArmed = () => props.view.armed === `discard:${change.path}`

            return (
              <box flexDirection="column">
                <box flexDirection="row" onMouseDown={() => props.onStage(change.path)}>
                  <Cursor id={`tree:${change.path}`} />
                  <text fg={props.tone.dim} flexShrink={0}>{`${ICON.plus} `}</text>
                  <text fg={props.tone[statusTone(change)]} flexShrink={0}>
                    <b>{`${statusMark(change)} `}</b>
                  </text>
                  <text fg={props.tone.fg}>{truncatePath(change.path, pathBudget())}</text>
                </box>
                <Show when={isDiscardArmed()}>
                  <text fg={props.tone.bad}>    descartar? pressione x</text>
                </Show>
              </box>
            )
          }}
        </For>

        <box flexDirection="row" flexWrap="wrap" gap={1} marginTop={1} marginBottom={1}>
          <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onStageAll()}>
            <Cursor id="stage-all" />
            <text fg={props.tone.ok}>{`${ICON.plus} tudo`}</text>
          </box>
          <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onUnstageAll()}>
            <Cursor id="unstage-all" />
            <text fg={props.tone.note}>{`${ICON.minus} nada`}</text>
          </box>
          <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onEditMessage()}>
            <text fg={props.tone.brand}>{`${ICON.edit} msg (i)`}</text>
          </box>
        </box>

        <Divider tone={props.tone} width={props.width} />

        <box onMouseDown={() => props.onEditMessage()} marginTop={1} marginBottom={1}>
          <Show
            when={props.view.message.trim() !== ''}
            fallback={
              <text fg={props.tone.dim}>
                <i>i editar · m gerar mensagem</i>
              </text>
            }
          >
            <text fg={props.tone.fg}>{props.view.message}</text>
          </Show>
        </box>

        <box flexDirection="row" flexWrap="wrap" gap={1}>
          <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onGenerate()}>
            <Cursor id="generate" />
            <text fg={props.tone.git}>
              <b>{`${ICON.magic} gerar`}</b>
            </text>
          </box>
          <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onCommit()}>
            <Cursor id="commit" />
            <text fg={props.tone.onBrand} bg={props.tone.ok}>
              <b>{` ${ICON.commit} commit (c) `}</b>
            </text>
          </box>
          <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onPush()}>
            <Cursor id="push" />
            <text fg={props.tone.link}>
              <b>{`${ICON.push} push${props.repo.ahead > 0 ? ` ↑${props.repo.ahead}` : ''}`}</b>
            </text>
          </box>
        </box>

        <SectionTitle
          tone={props.tone}
          color={props.tone.link}
          icon={ICON.fetch}
          title="Sincronizar"
          badge={props.repo.stashes > 0 ? `${ICON.stash} ${props.repo.stashes}` : undefined}
          badgeColor={props.tone.note}
        />
        <box flexDirection="row" flexWrap="wrap" gap={2}>
          <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onFetch()}>
            <Cursor id="fetch" />
            <text fg={props.tone.link}>{`${ICON.fetch} fetch (t)`}</text>
          </box>
          <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onPull()}>
            <Cursor id="pull" />
            <text fg={props.tone.link}>
              {`${ICON.pull} pull${props.repo.behind > 0 ? ` ↓${props.repo.behind}` : ''} (p)`}
            </text>
          </box>
        </box>
        <box flexDirection="row" flexWrap="wrap" gap={1}>
          <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onStashPush()}>
            <Cursor id="stash-push" />
            <text fg={hasChanges() ? props.tone.note : props.tone.dim}>{`${ICON.stash} stash (w)`}</text>
          </box>
          <Show when={props.repo.stashes > 0}>
            <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onStashPop()}>
              <Cursor id="stash-pop" />
              <text fg={props.tone.ok}>{`${ICON.pop} pop (${props.repo.stashes})`}</text>
            </box>
            <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onStashList()}>
              <Cursor id="stash-list" />
              <text fg={props.tone.dim}>{`${ICON.menu} lista`}</text>
            </box>
          </Show>
        </box>

        <Show when={props.repo.operation === ''}>
          <box flexDirection="column">
            <SectionTitle
              tone={props.tone}
              color={props.tone.git}
              icon={ICON.branch}
              title="Branches"
              badge={String(props.repo.branches.length + 1)}
              badgeColor={props.tone.dim}
            />
            <box flexDirection="row" flexWrap="wrap" gap={1}>
              <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onCreateBranch()}>
                <Cursor id="br-new" />
                <text fg={props.tone.ok}>{`${ICON.plus} nova (n)`}</text>
              </box>
              <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onPickBranch()}>
                <Cursor id="br-pick" />
                <text fg={props.tone.link}>{`${ICON.swap} trocar (b)`}</text>
              </box>
              <Show when={canRenameCurrent()}>
                <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onRenameBranch()}>
                  <Cursor id="br-rename" />
                  <text fg={props.tone.dim}>{`${ICON.edit} renomear`}</text>
                </box>
              </Show>
            </box>

            <Show
              when={props.repo.branches.length > 0}
              fallback={
                <text fg={props.tone.dim}>
                  <i>  Nenhuma outra branch local</i>
                </text>
              }
            >
              <box flexDirection="column" marginTop={1}>
                <For each={props.repo.branches}>
                  {branch => {
                    const isMerged = () => props.repo.mergedBranches.includes(branch)
                    const inWorktree = () =>
                      props.repo.worktrees.some(wt => !wt.isCurrent && wt.branch === branch)
                    const isMergeArmed = () => props.view.armed === `merge:${branch}`
                    const isDelArmed = () => props.view.armed === `del:${branch}`
                    const isDelForceArmed = () => props.view.armed === `del-force:${branch}`
                    const nameMax = () =>
                      Math.max(10, props.width - (inWorktree() ? 12 : isMerged() ? 11 : 4))

                    return (
                      <box flexDirection="column" marginBottom={1}>
                        <box flexDirection="row" justifyContent="space-between">
                          <box flexDirection="row" flexShrink={1}>
                            <text fg={props.tone.git} flexShrink={0}>
                              <b>{`${ICON.branch} `}</b>
                            </text>
                            <text fg={props.tone.fg}>
                              <b>{truncate(branch, nameMax())}</b>
                            </text>
                          </box>
                          <Show when={inWorktree()}>
                            <text fg={props.tone.dim} flexShrink={0}>
                              worktree
                            </text>
                          </Show>
                          <Show when={!inWorktree() && isMerged()}>
                            <text fg={props.tone.ok} flexShrink={0}>
                              {`${ICON.check} merged`}
                            </text>
                          </Show>
                        </box>
                        <box flexDirection="row" flexWrap="wrap" gap={1} marginLeft={1}>
                          <Show when={!inWorktree()}>
                            <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onSwitchBranch(branch)}>
                              <Cursor id={`br-switch:${branch}`} />
                              <text fg={props.tone.link}>trocar</text>
                            </box>
                          </Show>
                          <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onMerge(branch)}>
                            <Cursor id={`br-merge:${branch}`} />
                            <text fg={isMergeArmed() ? props.tone.warn : props.tone.git}>
                              {isMergeArmed() ? 'merge? l' : 'merge'}
                            </text>
                          </box>
                          <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onBranchOptions(branch)}>
                            <Cursor id={`br-ops:${branch}`} />
                            <text fg={props.tone.brand}>opções</text>
                          </box>
                          <Show when={!inWorktree()}>
                            <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onDeleteBranch(branch)}>
                              <Cursor id={`br-del:${branch}`} />
                              <text fg={isDelArmed() || isDelForceArmed() ? props.tone.warn : props.tone.bad}>
                                {isDelForceArmed() ? 'forçar -D? l' : isDelArmed() ? 'del? l' : 'del'}
                              </text>
                            </box>
                          </Show>
                        </box>
                      </box>
                    )
                  }}
                </For>
              </box>
            </Show>

            {/* Worktrees integradas dentro do Git */}
            <SectionTitle
              tone={props.tone}
              color={props.tone.brand}
              icon={ICON.trees}
              title="Worktrees"
              badge={String(props.repo.worktrees.length)}
              badgeColor={props.tone.dim}
            />
            <box flexDirection="row" onMouseDown={() => props.onCreateWorktree()}>
              <Cursor id="wt-new" />
              <text fg={props.tone.brand}>{`${ICON.plus} nova worktree`}</text>
            </box>
            <For each={props.repo.worktrees}>
              {tree => {
                const key = `wt-rm:${tree.path}`
                const isArmed = () => props.view.armed === `wt:${tree.path}`

                return (
                  <box flexDirection="column">
                    <box flexDirection="row" justifyContent="space-between">
                      <box flexDirection="row" flexShrink={1}>
                        <text fg={tree.isCurrent ? props.tone.ok : props.tone.git} flexShrink={0}>
                          <b>{`${tree.isCurrent ? ICON.check : ICON.trees} `}</b>
                        </text>
                        <text fg={tree.isCurrent ? props.tone.ok : props.tone.fg}>
                          <b>{truncate(tree.branch, Math.max(10, props.width - 13))}</b>
                        </text>
                      </box>
                      <Show when={tree.isMain}>
                        <text fg={props.tone.dim} flexShrink={0}>
                          principal
                        </text>
                      </Show>
                      <Show when={!tree.isMain && !tree.isCurrent}>
                        <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onRemoveWorktree(tree)}>
                          <Cursor id={key} />
                          <text fg={isArmed() ? props.tone.warn : props.tone.bad}>
                            {isArmed() ? <b>{`${ICON.trash} z?`}</b> : ICON.trash}
                          </text>
                        </box>
                      </Show>
                    </box>
                    <text fg={props.tone.dim}>{`  ${compactHomePath(tree.path, Math.max(12, props.width - 2))}`}</text>
                  </box>
                )
              }}
            </For>
          </box>
        </Show>
      </box>
    </Show>
  )
}
