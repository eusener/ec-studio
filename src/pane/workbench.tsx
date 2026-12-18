// src/pane/workbench.tsx: Workbench em 2 colunas unificado do ec-studio (todas as 5 abas).
import { For, Show } from 'solid-js'

import { isConflict, isStaged, isUnstaged } from '../git.ts'
import { FILE_ICONS, ICON } from '../icons.ts'
import { MAX_DOC_CHARS, fileLabel, forField } from '../openspec.ts'
import type { FilePreview } from '../repo.ts'
import { TITLE, VERSION } from '../repo.ts'
import { statusMark, statusTone } from '../state.ts'
import { SPEC_SUBS, TABS } from '../tabs.ts'
import type {
  Activity,
  Change,
  ModeName,
  Overview,
  Repo,
  SpecChange,
  SpecDoc,
  SpecProject,
  SpecSubTab,
  Tab,
  View,
  Worktree,
} from '../types.ts'
import { ICON as KIT, compactHomePath, truncate, truncatePath } from '../ui-kit.ts'
import type { ToneMap } from '../ui-kit.ts'
import { Divider, HelpView, SectionTitle } from './chrome.tsx'
import type { KeyHint } from './chrome.tsx'
import { NoRepoMessage } from './diff.tsx'
import { FilesTab } from './files.tsx'
import { SpecChangesList, SpecDepsView, SpecDetailView } from './spec.tsx'

const codeLineColor = (line: string, tone: ToneMap): string => {
  const trimmed = line.trimStart()

  if (trimmed.startsWith('//') || trimmed.startsWith('# ') || trimmed.startsWith('/*') || trimmed.startsWith('*')) {
    return tone.dim
  }
  if (/^(import|export|from|const|let|var|function|class|type|interface|return|async|await|if|else|for|while|switch|def|fn|pub|struct|enum|use)\b/.test(trimmed)) {
    return tone.link
  }
  if (trimmed.startsWith('#') || trimmed.startsWith('@')) return tone.brand

  return tone.fg
}

const diffLineColor = (line: string, tone: ToneMap): string => {
  if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('diff ') || line.startsWith('index ')) {
    return tone.dim
  }
  if (line.startsWith('@@')) return tone.link
  if (line.startsWith('+')) return tone.ok
  if (line.startsWith('-')) return tone.bad

  return tone.fg
}

const mdLineColor = (line: string, tone: ToneMap): string => {
  if (line.startsWith('#')) return tone.brand
  if (line.startsWith('>')) return tone.note
  if (/^\s*- \[x\]/i.test(line)) return tone.ok
  if (/^\s*- \[ \]/.test(line)) return tone.warn
  if (line.startsWith('```') || line.startsWith('---')) return tone.dim

  return tone.fg
}

export function Workbench(props: {
  tone: ToneMap
  view: View
  repo: Repo
  overview: Overview | null
  specProject: SpecProject
  specDoc: SpecDoc
  specActivity: Activity
  specAll: readonly SpecChange[]
  specVisible: readonly SpecChange[]
  specCurrent: SpecChange | undefined
  isSpecDocOpen: boolean
  pendingReconcile: readonly string[]
  mode: ModeName
  width: number
  cursorKey: string
  isCode: boolean
  hints: readonly KeyHint[]
  preview: FilePreview | null
  liveDiffPath: string
  liveDiffText: string
  onEnter: () => void
  onRefresh: () => void
  onClose: () => void
  onTab: (tab: Tab) => void
  onSpecSub: (sub: SpecSubTab) => void
  onHelp: () => void
  onAskAgent: (targetPath?: string) => void
  // Files
  onDirUp: () => void
  onOpenDir: (relPath: string) => void
  onOpenFile: (relPath: string) => void
  onClearFilter: () => void
  // Diff
  onOpenDiff: (path: string) => void
  // Git & Worktrees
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
  // OpenSpec
  onSpecOpenDetail: (change: SpecChange) => void
  onSpecApply: () => void
  onSpecReview: () => void
  onSpecValidate: () => void
  onSpecArchive: () => void
  onSpecBranch: () => void
  onSpecNewChange: () => void
  onSpecOpenArtifact: (id: string) => void
  onSpecOpenFile: (file: string) => void
  onSpecHelix: () => void
  onSpecQuickEdit: () => void
  onSpecOverwrite: () => void
  onSpecReload: () => void
  onSpecCancelConflict: () => void
  onSpecReconcile: () => void
}) {
  const innerWidth = () => Math.max(48, props.width - 4)
  const twoCols = () => innerWidth() >= 76
  const leftWidth = () => (twoCols() ? Math.max(32, Math.min(44, Math.floor(innerWidth() * 0.36))) : innerWidth())
  const rightWidth = () => (twoCols() ? Math.max(36, innerWidth() - leftWidth() - 4) : innerWidth())

  const conflicts = () => props.repo.changes.filter(isConflict)
  const staged = () => props.repo.changes.filter(change => !isConflict(change) && isStaged(change))
  const unstaged = () => props.repo.changes.filter(change => !isConflict(change) && isUnstaged(change))
  const hasChanges = () => props.repo.changes.length > 0
  const canRenameCurrent = () => props.repo.branch !== '' && props.repo.branch !== 'HEAD solto'
  const canSkip = () => props.repo.operation === 'rebase' || props.repo.operation === 'cherry-pick'
  const isSpecLong = () => props.specDoc.text.length > MAX_DOC_CHARS
  const specBodyLines = () =>
    forField(isSpecLong() ? props.specDoc.text.slice(0, MAX_DOC_CHARS) : props.specDoc.text)
      .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
      .split('\n')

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

  const DiffViewer = (dProps: { path: string; text: string; width: number; maxLines?: number }) => {
    const lines = () => {
      if (dProps.text.trim() === '') return []
      const all = dProps.text.split('\n')

      return dProps.maxLines !== undefined ? all.slice(0, dProps.maxLines) : all
    }
    const change = () => props.repo.changes.find(one => one.path === dProps.path)

    return (
      <box flexDirection="column">
        <box flexDirection="row" justifyContent="space-between">
          <box flexDirection="row" flexShrink={1}>
            <text fg={props.tone.warn} flexShrink={0}>
              <b>{`${ICON.diff} `}</b>
            </text>
            <text fg={props.tone.fg}>
              <b>{truncatePath(dProps.path, Math.max(14, dProps.width - 28))}</b>
            </text>
          </box>
          <box flexDirection="row" gap={2} flexShrink={0}>
            <Show when={change()}>
              {ch => (
                <box flexDirection="row" flexShrink={0}>
                  <text fg={props.tone.ok}>{`+${ch().added}`}</text>
                  <text fg={props.tone.dim}> </text>
                  <text fg={props.tone.bad}>{`-${ch().removed}`}</text>
                </box>
              )}
            </Show>
            <box flexShrink={0} onMouseDown={() => props.onOpenFile(dProps.path)}>
              <text fg={props.tone.brand}>
                <b>{`${ICON.edit} helix (e)`}</b>
              </text>
            </box>
            <box flexShrink={0} onMouseDown={() => props.onAskAgent(dProps.path)}>
              <text fg={props.tone.git}>
                <b>{`${ICON.agent} agente (y)`}</b>
              </text>
            </box>
          </box>
        </box>
        <Divider tone={props.tone} width={dProps.width} />
        <Show
          when={lines().length > 0}
          fallback={
            <box marginTop={1}>
              <text fg={props.tone.dim}>
                <i>Sem diferenças visíveis para este arquivo.</i>
              </text>
            </box>
          }
        >
          <box flexDirection="column" marginTop={1}>
            <For each={lines()}>
              {line => <text fg={diffLineColor(line, props.tone)}>{truncate(line, dProps.width)}</text>}
            </For>
          </box>
        </Show>
      </box>
    )
  }

  const CommitHistory = (hProps: { width: number }) => (
    <box flexDirection="column">
      <SectionTitle
        tone={props.tone}
        color={props.tone.link}
        icon={ICON.commit}
        title="Últimos commits"
        badge={String(props.repo.commits.length)}
      />
      <Show
        when={props.repo.commits.length > 0}
        fallback={
          <text fg={props.tone.dim}>
            <i>Nenhum commit ainda.</i>
          </text>
        }
      >
        <For each={props.repo.commits}>
          {commit => (
            <box flexDirection="row" justifyContent="space-between">
              <box flexDirection="row" flexShrink={1}>
                <text fg={props.tone.link} flexShrink={0}>
                  <b>{`${commit.hash} `}</b>
                </text>
                <text fg={props.tone.fg}>
                  {truncate(commit.subject, Math.max(12, hProps.width - commit.hash.length - commit.age.length - 3))}
                </text>
              </box>
              <text fg={props.tone.dim} flexShrink={0}>
                {` ${commit.age}`}
              </text>
            </box>
          )}
        </For>
      </Show>
    </box>
  )

  const FileInspector = (fProps: { width: number }) => {
    const preview = () => props.preview
    const ext = () => {
      const p = preview()?.path ?? ''

      return p.includes('.') ? (p.split('.').pop() ?? '') : ''
    }
    const iconInfo = () => FILE_ICONS[ext().toLowerCase()] ?? ([ICON.file, 'dim'] as const)

    return (
      <Show
        when={preview()}
        fallback={
          <box flexDirection="column">
            <SectionTitle tone={props.tone} color={props.tone.brand} icon={ICON.file} title="Preview" marginTop={0} />
            <Divider tone={props.tone} width={fProps.width} />
            <box marginTop={1} flexDirection="column">
              <text fg={props.tone.dim}>
                <i>Navegue com j/k sobre um arquivo para pré-visualizar aqui.</i>
              </text>
              <text fg={props.tone.dim}>
                <i>Use l/e para Helix ou y para enviar ao agente.</i>
              </text>
            </box>
          </box>
        }
      >
        {doc => {
          const lineNumWidth = () => String(Math.max(1, doc().lines.length)).length
          const codeWidth = () => Math.max(16, fProps.width - lineNumWidth() - 3)

          return (
            <box flexDirection="column">
              <box flexDirection="row" justifyContent="space-between">
                <box flexDirection="row" flexShrink={1}>
                  <text fg={props.tone[iconInfo()[1]]} flexShrink={0}>{`${iconInfo()[0]} `}</text>
                  <text fg={props.tone.fg}>
                    <b>{truncatePath(doc().path, Math.max(14, fProps.width - 30))}</b>
                  </text>
                  <text fg={props.tone.dim} flexShrink={0}>{` · ${doc().totalLines}L`}</text>
                </box>
                <box flexDirection="row" gap={2} flexShrink={0}>
                  <box flexShrink={0} onMouseDown={() => props.onOpenFile(doc().path)}>
                    <text fg={props.tone.brand}>
                      <b>{`${ICON.edit} helix (e)`}</b>
                    </text>
                  </box>
                  <box flexShrink={0} onMouseDown={() => props.onAskAgent(doc().path)}>
                    <text fg={props.tone.git}>
                      <b>{`${ICON.agent} agente (y)`}</b>
                    </text>
                  </box>
                </box>
              </box>
              <Divider tone={props.tone} width={fProps.width} />
              <Show
                when={!doc().isBinary}
                fallback={
                  <box marginTop={1}>
                    <text fg={props.tone.dim}>
                      <i>Arquivo binário.</i>
                    </text>
                  </box>
                }
              >
                <box flexDirection="column" marginTop={1}>
                  <For each={doc().lines}>
                    {(line, idx) => (
                      <box flexDirection="row">
                        <text fg={props.tone.border} flexShrink={0}>
                          {`${String(idx() + 1).padStart(lineNumWidth())} │ `}
                        </text>
                        <text fg={codeLineColor(line, props.tone)}>{truncate(line, codeWidth())}</text>
                      </box>
                    )}
                  </For>
                  <Show when={doc().truncated}>
                    <text fg={props.tone.dim}>
                      <i>… arquivo truncado no preview · pressione e para abrir completo no Helix</i>
                    </text>
                  </Show>
                </box>
              </Show>
            </box>
          )
        }}
      </Show>
    )
  }

  return (
    <box width="100%" height="100%" flexDirection="column" paddingLeft={1} paddingRight={2} overflow="hidden">
      {/* Pinned Header: Top IDE Bar + 5-Tab Strip + Divider (nunca encolhe/some entre abas) */}
      <box flexDirection="column" flexShrink={0}>
        {/* Top IDE Bar */}
        <box flexDirection="row" justifyContent="space-between" height={1} flexShrink={0} marginTop={1}>
          <box flexDirection="row" gap={2} flexShrink={0}>
            <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onEnter()}>
              <text fg={props.tone.brand}>
                <b>{`${ICON.logo} ${TITLE}`}</b>
              </text>
              <text fg={props.tone.dim}>{` v${VERSION}`}</text>
            </box>
            <Show when={props.repo.isRepo}>
              <box flexDirection="row" gap={1} flexShrink={0}>
                <text fg={props.tone.git}>
                  <b>{`${ICON.branch} ${truncate(props.repo.branch || 'HEAD', 22)}`}</b>
                </text>
                <Show when={props.repo.hasUpstream}>
                  <text fg={props.repo.ahead > 0 ? props.tone.ok : props.tone.dim}>{`↑${props.repo.ahead}`}</text>
                  <text fg={props.repo.behind > 0 ? props.tone.warn : props.tone.dim}>{`↓${props.repo.behind}`}</text>
                </Show>
                <Show when={props.repo.stashes > 0}>
                  <text fg={props.tone.note}>{`${ICON.stash} ${props.repo.stashes}`}</text>
                </Show>
              </box>
            </Show>
            <Show when={props.specProject.isProject && props.specCurrent}>
              <text fg={props.tone.ok} flexShrink={0}>
                <b>{`${ICON.spec} ${truncate(props.specCurrent!.name, 20)}`}</b>
              </text>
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
            <box flexShrink={0} onMouseDown={() => props.onRefresh()}>
              <text fg={props.tone.brand}>{`${ICON.refresh} atualizar`}</text>
            </box>
            <box flexShrink={0} onMouseDown={() => props.onClose()}>
              <text fg={props.tone.dim}>{`[${ICON.close} voltar (q/esc)]`}</text>
            </box>
          </box>
        </box>

        {/* 5-Tab Strip */}
        <box flexDirection="row" justifyContent="space-between" height={1} flexShrink={0} marginTop={1}>
          <box flexDirection="row" gap={2} flexShrink={0}>
            <For each={TABS}>
              {(def, idx) => {
                const active = () => props.view.tab === def.tab

                return (
                  <box flexShrink={0} onMouseDown={() => props.onTab(def.tab)}>
                    <Show
                      when={active()}
                      fallback={
                        <box flexDirection="row" flexShrink={0}>
                          <text fg={props.tone.fg}>{`${idx() + 1}`}</text>
                          <text fg={props.tone.dim}>{` ${def.label}`}</text>
                        </box>
                      }
                    >
                      <text fg={props.tone.onBrand} bg={props.tone.brand} flexShrink={0}>
                        <b>{` ${idx() + 1} ${def.label} `}</b>
                      </text>
                    </Show>
                  </box>
                )
              }}
            </For>
          </box>

          <Show when={props.view.busy !== ''}>
            <text fg={props.tone.warn} flexShrink={0}>
              <b>{`${ICON.spin} ${props.view.busy}`}</b>
            </text>
          </Show>
        </box>

        <box flexShrink={0} height={1}>
          <Divider tone={props.tone} width={innerWidth()} />
        </box>
      </box>

      {/* Main 2-Column Body */}
      <box flexDirection="column" flexGrow={1} flexShrink={1} minHeight={0} overflow="hidden" marginTop={1}>
        <Show
          when={!props.view.help}
          fallback={
            <scrollbox flexDirection="column" flexGrow={1} flexShrink={1} minHeight={0}>
              <HelpView tone={props.tone} tabKeys={props.hints} />
            </scrollbox>
          }
        >
          {/* TAB 1: ARQUIVOS */}
          <Show when={props.view.tab === 'files'}>
            <box flexDirection={twoCols() ? 'row' : 'column'} gap={2} flexGrow={1} flexShrink={1} minHeight={0} overflow="hidden">
              <scrollbox flexDirection="column" width={leftWidth()} flexShrink={0} height={twoCols() ? '100%' : undefined} minHeight={0}>
                <FilesTab
                  tone={props.tone}
                  view={props.view}
                  repo={props.repo}
                  width={leftWidth()}
                  cursorKey={props.cursorKey}
                  isCode={props.isCode}
                  onDirUp={props.onDirUp}
                  onOpenDir={props.onOpenDir}
                  onOpenFile={props.onOpenFile}
                  onClearFilter={props.onClearFilter}
                />
              </scrollbox>
              <scrollbox flexDirection="column" flexGrow={1} flexShrink={1} height={twoCols() ? '100%' : undefined} minHeight={0}>
                <FileInspector width={rightWidth()} />
              </scrollbox>
            </box>
          </Show>

          {/* TAB 2: DIFFS */}
          <Show when={props.view.tab === 'diff'}>
            <Show when={props.repo.isRepo} fallback={<NoRepoMessage tone={props.tone} gitError={props.repo.gitError} />}>
              <box flexDirection={twoCols() ? 'row' : 'column'} gap={2} flexGrow={1} flexShrink={1} minHeight={0} overflow="hidden">
                <scrollbox flexDirection="column" width={leftWidth()} flexShrink={0} height={twoCols() ? '100%' : undefined} minHeight={0}>
                  <SectionTitle
                    tone={props.tone}
                    color={props.tone.warn}
                    icon={ICON.diff}
                    title="Arquivos alterados"
                    badge={String(props.repo.changes.length)}
                    marginTop={0}
                  />
                  <Show when={props.repo.changes.length === 0}>
                    <text fg={props.tone.ok}>{`${ICON.check} Árvore limpa, nenhum diff.`}</text>
                  </Show>
                  <For each={props.repo.changes}>
                    {change => {
                      const key = `diff:${change.path}`
                      const color = props.tone[statusTone(change)]
                      const stats = `+${change.added} -${change.removed}`

                      return (
                        <box
                          flexDirection="row"
                          justifyContent="space-between"
                          onMouseDown={() => props.onOpenDiff(change.path)}
                        >
                          <box flexDirection="row" flexShrink={1}>
                            <Cursor id={key} />
                            <text fg={color} flexShrink={0}>
                              <b>{`${statusMark(change)} `}</b>
                            </text>
                            <text fg={props.liveDiffPath === change.path ? props.tone.brand : props.tone.fg}>
                              {truncatePath(change.path, Math.max(10, leftWidth() - stats.length - 5))}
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
                </scrollbox>

                <scrollbox flexDirection="column" flexGrow={1} flexShrink={1} height={twoCols() ? '100%' : undefined} minHeight={0}>
                  <Show
                    when={props.liveDiffPath !== ''}
                    fallback={
                      <text fg={props.tone.dim}>
                        <i>Selecione um arquivo alterado à esquerda para inspecionar o diff.</i>
                      </text>
                    }
                  >
                    <DiffViewer path={props.liveDiffPath} text={props.liveDiffText} width={rightWidth()} />
                  </Show>
                </scrollbox>
              </box>
            </Show>
          </Show>

          {/* TAB 3: GIT & WORKTREES STUDIO */}
          <Show when={props.view.tab === 'git'}>
            <Show when={props.repo.isRepo} fallback={<NoRepoMessage tone={props.tone} gitError={props.repo.gitError} />}>
              <box flexDirection={twoCols() ? 'row' : 'column'} gap={2} flexGrow={1} flexShrink={1} minHeight={0} overflow="hidden">
                <scrollbox flexDirection="column" width={leftWidth()} flexShrink={0} height={twoCols() ? '100%' : undefined} minHeight={0}>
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
                      <For each={conflicts()}>
                        {ch => {
                          const oursKey = `ours:${ch.path}`
                          const theirsKey = `theirs:${ch.path}`

                          return (
                            <box flexDirection="column" marginBottom={1}>
                              <box flexDirection="row">
                                <text fg={props.tone.bad} flexShrink={0}>
                                  <b>{`${ICON.warn} ${ch.x}${ch.y} `}</b>
                                </text>
                                <text fg={props.tone.fg}>
                                  <b>{truncatePath(ch.path, Math.max(12, leftWidth() - 7))}</b>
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
                                <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onAskAgent(ch.path)}>
                                  <text fg={props.tone.git}>{`${ICON.agent} agente`}</text>
                                </box>
                              </box>
                            </box>
                          )
                        }}
                      </For>
                      <box flexDirection="row" flexWrap="wrap" gap={1}>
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
                        <text fg={props.tone.fg}>{truncatePath(change.path, Math.max(14, leftWidth() - 7))}</text>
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
                            <text fg={props.tone.fg}>{truncatePath(change.path, Math.max(14, leftWidth() - 7))}</text>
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
                      <text fg={props.tone.ok}>{`${ICON.plus} tudo (a)`}</text>
                    </box>
                    <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onUnstageAll()}>
                      <Cursor id="unstage-all" />
                      <text fg={props.tone.note}>{`${ICON.minus} nada (u)`}</text>
                    </box>
                    <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onEditMessage()}>
                      <text fg={props.tone.brand}>{`${ICON.edit} msg (i)`}</text>
                    </box>
                  </box>

                  <Divider tone={props.tone} width={leftWidth()} />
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
                        <b>{`${ICON.magic} gerar (m)`}</b>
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
                        <b>{`${ICON.push} push${props.repo.ahead > 0 ? ` ↑${props.repo.ahead}` : ''} (s)`}</b>
                      </text>
                    </box>
                  </box>
                </scrollbox>

                <scrollbox flexDirection="column" flexGrow={1} flexShrink={1} height={twoCols() ? '100%' : undefined} minHeight={0}>
                  <Show when={props.liveDiffPath !== ''}>
                    <box flexDirection="column" marginBottom={1}>
                      <DiffViewer path={props.liveDiffPath} text={props.liveDiffText} width={rightWidth()} maxLines={16} />
                    </box>
                  </Show>

                  <SectionTitle
                    tone={props.tone}
                    color={props.tone.link}
                    icon={ICON.fetch}
                    title="Sincronizar e Stash"
                    badge={props.repo.stashes > 0 ? `${ICON.stash} ${props.repo.stashes}` : undefined}
                    badgeColor={props.tone.note}
                    marginTop={props.liveDiffPath !== '' ? 1 : 0}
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
                        badge={`${props.repo.branches.length + 1} locais`}
                      />
                      <box flexDirection="row" flexWrap="wrap" gap={2} marginBottom={1}>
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

                      <For each={props.repo.branches}>
                        {branch => {
                          const isMerged = () => props.repo.mergedBranches.includes(branch)
                          const inWorktree = () =>
                            props.repo.worktrees.some(wt => !wt.isCurrent && wt.branch === branch)
                          const isMergeArmed = () => props.view.armed === `merge:${branch}`
                          const isDelArmed = () => props.view.armed === `del:${branch}`
                          const isDelForceArmed = () => props.view.armed === `del-force:${branch}`

                          return (
                            <box flexDirection="row" justifyContent="space-between">
                              <box flexDirection="row" flexShrink={1}>
                                <text fg={props.tone.git} flexShrink={0}>
                                  <b>{`${ICON.branch} `}</b>
                                </text>
                                <text fg={props.tone.fg}>
                                  <b>{truncate(branch, Math.max(12, rightWidth() - 36))}</b>
                                </text>
                                <Show when={isMerged()}>
                                  <text fg={props.tone.ok} flexShrink={0}>{` ${ICON.check}`}</text>
                                </Show>
                                <Show when={inWorktree()}>
                                  <text fg={props.tone.dim} flexShrink={0}> (wt)</text>
                                </Show>
                              </box>

                              <box flexDirection="row" gap={1} flexShrink={0}>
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

                      <SectionTitle
                        tone={props.tone}
                        color={props.tone.brand}
                        icon={ICON.trees}
                        title="Worktrees"
                        badge={String(props.repo.worktrees.length)}
                      />
                      <box flexDirection="row" onMouseDown={() => props.onCreateWorktree()}>
                        <Cursor id="wt-new" />
                        <text fg={props.tone.brand}>{`${ICON.plus} nova worktree`}</text>
                      </box>
                      <For each={props.repo.worktrees}>
                        {tree => {
                          const isArmed = () => props.view.armed === `wt:${tree.path}`

                          return (
                            <box flexDirection="row" justifyContent="space-between">
                              <box flexDirection="row" flexShrink={1}>
                                <text fg={tree.isCurrent ? props.tone.ok : props.tone.git} flexShrink={0}>
                                  <b>{`${tree.isCurrent ? ICON.check : ICON.trees} ${tree.branch}`}</b>
                                </text>
                                <text fg={props.tone.dim}>
                                  {` · ${compactHomePath(tree.path, Math.max(12, rightWidth() - tree.branch.length - 14))}`}
                                </text>
                              </box>
                              <Show when={!tree.isMain && !tree.isCurrent}>
                                <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onRemoveWorktree(tree)}>
                                  <Cursor id={`wt-rm:${tree.path}`} />
                                  <text fg={isArmed() ? props.tone.warn : props.tone.bad}>
                                    {isArmed() ? 'remover? z' : `${ICON.trash} del`}
                                  </text>
                                </box>
                              </Show>
                            </box>
                          )
                        }}
                      </For>
                    </box>
                  </Show>

                  <CommitHistory width={rightWidth()} />
                </scrollbox>
              </box>
            </Show>
          </Show>

          {/* TAB 4: OPENSPEC (2 colunas: Changes + Detail / Docs / Deps) */}
          <Show when={props.view.tab === 'spec'}>
            <Show
              when={props.specProject.isProject}
              fallback={
                <box flexDirection="column">
                  <text fg={props.tone.fg}>Esta pasta ainda não usa OpenSpec.</text>
                  <text fg={props.tone.dim}>Rode `openspec init` para ativar changes, INTENT.md e revisão elephant-goldfish.</text>
                </box>
              }
            >
              <box flexDirection="column" flexGrow={1} flexShrink={1} minHeight={0} overflow="hidden">
                <box flexDirection="row" gap={2} height={1} flexShrink={0} marginBottom={1}>
                  <For each={SPEC_SUBS}>
                    {def => {
                      const active = () => props.view.specSub === def.sub

                      return (
                        <box flexShrink={0} onMouseDown={() => props.onSpecSub(def.sub)}>
                          <text
                            fg={active() ? props.tone.brand : props.tone.dim}
                            bg={active() ? props.tone.surface : undefined}
                          >
                            {active() ? <b>{` ${def.label} `}</b> : def.label}
                          </text>
                        </box>
                      )
                    }}
                  </For>
                  <text fg={props.tone.dim}>([ / ] alternar)</text>
                </box>

                <Show when={props.view.specSub === 'changes' || props.view.specSub === 'detail'}>
                  <box flexDirection={twoCols() ? 'row' : 'column'} gap={2} flexGrow={1} flexShrink={1} minHeight={0} overflow="hidden">
                    <scrollbox flexDirection="column" width={leftWidth()} flexShrink={0} height={twoCols() ? '100%' : undefined} minHeight={0}>
                      <SpecChangesList
                        tone={props.tone}
                        view={props.view}
                        project={props.specProject}
                        activity={props.specActivity}
                        allChanges={props.specAll}
                        visible={props.specVisible}
                        current={props.specCurrent}
                        width={leftWidth()}
                        isGitRepo={props.repo.isRepo}
                        onOpenDetail={props.onSpecOpenDetail}
                        onClearFilter={props.onClearFilter}
                        onApply={props.onSpecApply}
                        onReview={props.onSpecReview}
                        onValidate={props.onSpecValidate}
                        onArchive={props.onSpecArchive}
                        onSpecBranch={props.onSpecBranch}
                        onNewChange={props.onSpecNewChange}
                      />
                    </scrollbox>
                    <scrollbox flexDirection="column" flexGrow={1} flexShrink={1} height={twoCols() ? '100%' : undefined} minHeight={0}>
                      <SpecDetailView
                        tone={props.tone}
                        view={props.view}
                        project={props.specProject}
                        activity={props.specActivity}
                        current={props.specCurrent}
                        width={rightWidth()}
                        cursorKey={props.cursorKey}
                        isCode={props.isCode}
                        isGitRepo={props.repo.isRepo}
                        pendingReconcile={props.pendingReconcile}
                        onOpenArtifact={props.onSpecOpenArtifact}
                        onApply={props.onSpecApply}
                        onReview={props.onSpecReview}
                        onValidate={props.onSpecValidate}
                        onArchive={props.onSpecArchive}
                        onSpecBranch={props.onSpecBranch}
                        onReconcile={props.onSpecReconcile}
                      />
                    </scrollbox>
                  </box>
                </Show>

                <Show when={props.view.specSub === 'docs'}>
                  <Show
                    when={props.specCurrent}
                    fallback={
                      <text fg={props.tone.dim}>
                        <i>Nenhuma change ativa.</i>
                      </text>
                    }
                  >
                    {cur => (
                      <box flexDirection={twoCols() ? 'row' : 'column'} gap={2} flexGrow={1} flexShrink={1} minHeight={0} overflow="hidden">
                        <scrollbox flexDirection="column" width={leftWidth()} flexShrink={0} height={twoCols() ? '100%' : undefined} minHeight={0}>
                          <SectionTitle
                            tone={props.tone}
                            color={props.tone.brand}
                            icon={ICON.changes}
                            title={truncate(cur().name, leftWidth() - 6)}
                            badge={String(cur().files.length)}
                            marginTop={0}
                          />
                          <For each={cur().files}>
                            {file => (
                              <box flexDirection="row" onMouseDown={() => props.onSpecOpenFile(file)}>
                                <Cursor id={`spec-file:${file}`} />
                                <text fg={file === 'INTENT.md' ? props.tone.note : props.tone.brand} flexShrink={0}>
                                  {`${ICON.file} `}
                                </text>
                                <text
                                  fg={
                                    props.view.specFile === file
                                      ? props.tone.brand
                                      : file === 'INTENT.md'
                                        ? props.tone.note
                                        : props.tone.fg
                                  }
                                >
                                  {truncate(fileLabel(file), Math.max(12, leftWidth() - 5))}
                                </text>
                              </box>
                            )}
                          </For>
                        </scrollbox>
                        <scrollbox flexDirection="column" flexGrow={1} flexShrink={1} height={twoCols() ? '100%' : undefined} minHeight={0}>
                          <Show
                            when={props.isSpecDocOpen}
                            fallback={
                              <text fg={props.tone.dim}>
                                <i>Selecione um documento à esquerda (l) para visualizar aqui.</i>
                              </text>
                            }
                          >
                            <box flexDirection="column">
                              <box flexDirection="row" justifyContent="space-between">
                                <text fg={props.tone.brand}>
                                  <b>{`${ICON.file} ${fileLabel(props.view.specFile)}`}</b>
                                </text>
                                <box flexDirection="row" gap={2} flexShrink={0}>
                                  <box flexShrink={0} onMouseDown={() => props.onSpecHelix()}>
                                    <text fg={props.tone.brand}>
                                      <b>{`${ICON.edit} helix (e)`}</b>
                                    </text>
                                  </box>
                                  <Show when={!isSpecLong()}>
                                    <box flexShrink={0} onMouseDown={() => props.onSpecQuickEdit()}>
                                      <text fg={props.tone.fg}>{`${ICON.edit} editar (i)`}</text>
                                    </box>
                                  </Show>
                                </box>
                              </box>
                              <Divider tone={props.tone} width={rightWidth()} />
                              <Show when={props.view.specEditConflict}>
                                <box flexDirection="row" gap={2} marginTop={1}>
                                  <text fg={props.tone.warn}>{`${ICON.warn} mudou no disco:`}</text>
                                  <box onMouseDown={() => props.onSpecOverwrite()}>
                                    <text fg={props.tone.bad}>
                                      <b>sobrescrever</b>
                                    </text>
                                  </box>
                                  <box onMouseDown={() => props.onSpecReload()}>
                                    <text fg={props.tone.fg}>recarregar</text>
                                  </box>
                                  <box onMouseDown={() => props.onSpecCancelConflict()}>
                                    <text fg={props.tone.dim}>cancelar</text>
                                  </box>
                                </box>
                              </Show>
                              <box flexDirection="column" marginTop={1}>
                                <For each={specBodyLines()}>
                                  {line => (
                                    <text fg={mdLineColor(line, props.tone)}>
                                      {line === '' ? ' ' : truncate(line, rightWidth())}
                                    </text>
                                  )}
                                </For>
                              </box>
                            </box>
                          </Show>
                        </scrollbox>
                      </box>
                    )}
                  </Show>
                </Show>

                <Show when={props.view.specSub === 'deps'}>
                  <box flexDirection={twoCols() ? 'row' : 'column'} gap={2} flexGrow={1} flexShrink={1} minHeight={0} overflow="hidden">
                    <scrollbox flexDirection="column" width={leftWidth()} flexShrink={0} height={twoCols() ? '100%' : undefined} minHeight={0}>
                      <SpecChangesList
                        tone={props.tone}
                        view={props.view}
                        project={props.specProject}
                        activity={props.specActivity}
                        allChanges={props.specAll}
                        visible={props.specVisible}
                        current={props.specCurrent}
                        width={leftWidth()}
                        isGitRepo={props.repo.isRepo}
                        onOpenDetail={props.onSpecOpenDetail}
                        onClearFilter={props.onClearFilter}
                        onApply={props.onSpecApply}
                        onReview={props.onSpecReview}
                        onValidate={props.onSpecValidate}
                        onArchive={props.onSpecArchive}
                        onSpecBranch={props.onSpecBranch}
                        onNewChange={props.onSpecNewChange}
                      />
                    </scrollbox>
                    <scrollbox flexDirection="column" flexGrow={1} flexShrink={1} height={twoCols() ? '100%' : undefined} minHeight={0}>
                      <SpecDepsView
                        tone={props.tone}
                        project={props.specProject}
                        changes={props.specAll}
                        current={props.specCurrent}
                        width={rightWidth()}
                      />
                    </scrollbox>
                  </box>
                </Show>
              </box>
            </Show>
          </Show>

          {/* TAB 5: PROJETO DASHBOARD */}
          <Show when={props.view.tab === 'project'}>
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
                const barSegments = () => {
                  const langs = g().langs
                  const totalWidth = Math.max(18, rightWidth())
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
                  <box flexDirection={twoCols() ? 'row' : 'column'} gap={2} flexGrow={1} flexShrink={1} minHeight={0} overflow="hidden">
                    <scrollbox flexDirection="column" width={leftWidth()} flexShrink={0} height={twoCols() ? '100%' : undefined} minHeight={0}>
                      <box flexDirection="row" justifyContent="space-between">
                        <box flexDirection="row" flexShrink={1}>
                          <text fg={props.tone.brand} flexShrink={0}>
                            <b>{`${KIT.identity} `}</b>
                          </text>
                          <text fg={props.tone.fg}>
                            <b>{g().name}</b>
                          </text>
                        </box>
                        <Show when={g().version !== undefined}>
                          <text fg={props.tone.dim} flexShrink={0}>{`v${g().version}`}</text>
                        </Show>
                      </box>
                      <text fg={props.tone.dim}>{compactHomePath(g().root, leftWidth())}</text>
                      <Show when={g().remote !== undefined}>
                        <box flexDirection="row">
                          <text fg={props.tone.link} flexShrink={0}>{`${KIT.remote} `}</text>
                          <text fg={props.tone.dim}>{g().remote}</text>
                        </box>
                      </Show>

                      <SectionTitle tone={props.tone} color={props.tone.note} title="Estado Git" />
                      <Show when={g().isRepo} fallback={<text fg={props.tone.dim}>sem git nesta pasta</text>}>
                        <box flexDirection="row" justifyContent="space-between">
                          <text fg={props.tone.git}>
                            <b>{`${KIT.branch} ${g().branch ?? 'HEAD'}`}</b>
                          </text>
                          <Show when={g().hasUpstream} fallback={<text fg={props.tone.dim}>local</text>}>
                            <box flexDirection="row">
                              <text fg={g().ahead > 0 ? props.tone.ok : props.tone.dim}>{`↑${g().ahead}`}</text>
                              <text fg={props.tone.dim}> </text>
                              <text fg={g().behind > 0 ? props.tone.warn : props.tone.dim}>{`↓${g().behind}`}</text>
                            </box>
                          </Show>
                        </box>
                        <box flexDirection="row" flexWrap="wrap" gap={2} marginTop={1}>
                          <text fg={props.tone.ok}>{`● ${g().staged} staged`}</text>
                          <text fg={props.tone.warn}>{`Δ ${g().modified} mod`}</text>
                          <text fg={props.tone.dim}>{`? ${g().untracked} novos`}</text>
                          <Show when={g().conflicts > 0}>
                            <text fg={props.tone.bad}>{`✕ ${g().conflicts} conflitos`}</text>
                          </Show>
                        </box>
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
                    </scrollbox>

                    <scrollbox flexDirection="column" flexGrow={1} flexShrink={1} height={twoCols() ? '100%' : undefined} minHeight={0}>
                      <SectionTitle tone={props.tone} color={props.tone.note} title="Linguagens" marginTop={0} />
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
                            const filled = Math.max(1, Math.round(lang.share * 14))
                            const miniBar = `${'█'.repeat(Math.min(14, filled))}${'░'.repeat(Math.max(0, 14 - filled))}`

                            return (
                              <box flexDirection="row" justifyContent="space-between">
                                <box flexDirection="row" flexShrink={1}>
                                  <text fg={lang.color} flexShrink={0}>
                                    {'● '}
                                  </text>
                                  <text fg={props.tone.fg}>{lang.name}</text>
                                </box>
                                <box flexDirection="row" gap={1} flexShrink={0}>
                                  <text fg={lang.color}>{miniBar}</text>
                                  <text fg={props.tone.dim}>{pct.padStart(4)}</text>
                                </box>
                              </box>
                            )
                          }}
                        </For>
                      </Show>
                      <Show when={props.repo.isRepo}>
                        <CommitHistory width={rightWidth()} />
                      </Show>
                    </scrollbox>
                  </box>
                )
              }}
            </Show>
          </Show>
        </Show>
      </box>

      {/* Bottom Status Bar (sempre fixo no rodapé) */}
      <box flexDirection="column" flexShrink={0} marginTop={1}>
        <Divider tone={props.tone} width={innerWidth()} />
        <box flexDirection="row" justifyContent="space-between">
          <box flexDirection="row" flexWrap="wrap" gap={2} flexShrink={1}>
            <For each={props.hints.slice(0, 8)}>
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

          <box flexDirection="row" gap={2} flexShrink={0}>
            <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onHelp()}>
              <text fg={props.tone.brand}>
                <b>0</b>
              </text>
              <text fg={props.tone.dim}>{props.view.help ? ' fechar' : ' ajuda'}</text>
            </box>
            <box flexDirection="row" flexShrink={0} onMouseDown={() => props.onClose()}>
              <text fg={props.tone.brand}>
                <b>q/esc</b>
              </text>
              <text fg={props.tone.dim}> voltar</text>
            </box>
          </box>
        </box>
      </box>
    </box>
  )
}
