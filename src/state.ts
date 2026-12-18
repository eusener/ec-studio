// state.ts: pure navigation, cursor, filter, sorting, artifact and reconcile helpers for ec-studio.
import { isConflict } from './git.ts'
import { isRunning } from './openspec.ts'
import { join } from './paths.ts'
import type {
  Activity,
  Change,
  Repo,
  SpecChange,
  SpecDoc,
  SpecProject,
  SpecSubTab,
  Tab,
  View,
} from './types.ts'
import type { ToneName } from './ui-kit.ts'

export const statusMark = (change: Change): string =>
  isConflict(change) ? '!' : change.x === '?' ? '?' : (change.x !== ' ' ? change.x : change.y)

export const statusTone = (change: Change): ToneName => {
  if (isConflict(change)) return 'bad'
  const mark = statusMark(change)

  return mark === '?' || mark === 'A' ? 'ok' : mark === 'D' ? 'bad' : 'warn'
}

export const filterMatches = (needle: string, text: string): boolean => {
  const clean = needle.trim().toLowerCase()

  return clean === '' || text.toLowerCase().includes(clean)
}

export const resolveCursor = (rows: readonly { key: string }[], current: string): { key: string; index: number } => {
  if (rows.length === 0) return { key: '', index: -1 }
  const index = rows.findIndex(row => row.key === current)

  return index >= 0 ? { key: current, index } : { key: rows[0]!.key, index: 0 }
}

export const stepCursor = (rows: readonly { key: string }[], current: string, delta: 1 | -1): string => {
  if (rows.length === 0) return ''
  const { index } = resolveCursor(rows, current)
  const next = (Math.max(0, index) + delta + rows.length) % rows.length

  return rows[next]?.key ?? ''
}

export const toggleEnds = (rows: readonly { key: string }[], current: string): string => {
  if (rows.length === 0) return ''
  const { index } = resolveCursor(rows, current)

  return rows[index === 0 ? rows.length - 1 : 0]?.key ?? ''
}

/** Returns the file path under the cursor for `e` (Helix) or `y` (Agent), if any. */
export const cursorFile = (view: Pick<View, 'tab' | 'dir' | 'diffPath' | 'cursor'>): string | undefined => {
  if (view.tab === 'diff' && view.diffPath !== '') return view.diffPath
  if (view.tab === 'files' && view.cursor.startsWith('file:')) {
    return join(view.dir, view.cursor.slice('file:'.length)).replace(/^\//, '')
  }
  if (view.tab === 'diff' && view.cursor.startsWith('diff:')) {
    return view.cursor.slice('diff:'.length)
  }
  if (view.tab === 'git') {
    for (const prefix of ['staged:', 'tree:', 'c-edit:']) {
      if (view.cursor.startsWith(prefix)) return view.cursor.slice(prefix.length)
    }
  }

  return undefined
}

const BRANCH_ROW_PREFIXES = ['br-switch:', 'br-merge:', 'br-ops:', 'br-del:'] as const

export const cursorBranch = (view: Pick<View, 'tab' | 'cursor'>): string | undefined => {
  if (view.tab !== 'git') return undefined
  for (const prefix of BRANCH_ROW_PREFIXES) {
    if (view.cursor.startsWith(prefix)) return view.cursor.slice(prefix.length)
  }

  return undefined
}

export const cursorUnstagedPath = (view: Pick<View, 'tab' | 'cursor'>): string | undefined =>
  view.tab === 'git' && view.cursor.startsWith('tree:') ? view.cursor.slice('tree:'.length) : undefined

export const switchTabState = (view: View, tab: Tab): View =>
  view.tab === tab
    ? { ...view, armed: '' }
    : { ...view, tab, armed: '', cursor: '', filter: '', help: false }

// ── OpenSpec helpers ────────────────────────────────────────────────────────

export const ARTIFACT_FILES: Record<string, string> = {
  intent: 'INTENT.md',
  proposal: 'proposal.md',
  design: 'design.md',
  tasks: 'tasks.md',
  review: 'REVIEW.md',
}

export const filesOfArtifact = (change: SpecChange, id: string): string[] =>
  change.files.filter(file => (id === 'specs' ? file.startsWith('specs/') : file === ARTIFACT_FILES[id]))

export const sortSpecChanges = (changes: readonly SpecChange[], activity: Activity, nowMs = Date.now()): SpecChange[] =>
  [...changes].sort((a, b) =>
    isRunning(a.name, activity, nowMs) !== isRunning(b.name, activity, nowMs)
      ? isRunning(a.name, activity, nowMs)
        ? -1
        : 1
      : b.lastModified.localeCompare(a.lastModified),
  )

export const visibleSpecChanges = (changes: readonly SpecChange[], sub: SpecSubTab, filter: string): SpecChange[] => {
  const needle = filter.trim().toLowerCase()

  return sub === 'changes' && needle !== ''
    ? changes.filter(change => change.name.toLowerCase().includes(needle))
    : [...changes]
}

export const currentSpecChange = (visible: readonly SpecChange[], selected: string): SpecChange | undefined =>
  visible.find(change => change.name === selected) ?? visible[0]

export const isSpecDocOpen = (view: View, doc: SpecDoc, current: SpecChange | undefined): boolean =>
  current !== undefined &&
  view.specFile !== '' &&
  current.files.includes(view.specFile) &&
  doc.change === current.name &&
  doc.file === view.specFile

export const addReconcileFile = (
  reconcile: Readonly<Record<string, string[]>>,
  changeName: string,
  file: string,
): Record<string, string[]> => {
  const existing = reconcile[changeName] ?? []

  if (existing.includes(file)) return { ...reconcile }

  return { ...reconcile, [changeName]: [...existing, file] }
}

export const clearReconcileChange = (
  reconcile: Readonly<Record<string, string[]>>,
  changeName: string,
): Record<string, string[]> =>
  Object.fromEntries(Object.entries(reconcile).filter(([key]) => key !== changeName))

export const pruneReconcile = (
  reconcile: Readonly<Record<string, string[]>>,
  activeNames: ReadonlySet<string>,
): Record<string, string[]> =>
  Object.fromEntries(Object.entries(reconcile).filter(([key]) => activeNames.has(key)))

// ── Unified rowKeysForTab ───────────────────────────────────────────────────

export const rowKeysForTab = (
  view: View,
  repo: Repo,
  specProject?: SpecProject,
  specVisible: readonly SpecChange[] = [],
  specCurrent?: SpecChange,
  specDocOpen = false,
): string[] => {
  if (view.help) return []

  if (view.tab === 'files') {
    const keys: string[] = []

    if (view.dir !== '') keys.push('dir-up')
    for (const entry of repo.entries.filter(one => filterMatches(view.filter, one.name))) {
      keys.push(entry.isDir ? `dir:${entry.name}` : `file:${entry.name}`)
    }

    return keys
  }

  if (view.tab === 'diff') {
    if (!repo.isRepo) return []
    if (view.diffPath !== '') return ['diff-back', 'diff-edit']

    return repo.changes
      .filter(change => filterMatches(view.filter, change.path))
      .map(change => `diff:${change.path}`)
  }

  if (view.tab === 'git') {
    if (!repo.isRepo) return []
    const keys: string[] = []
    const conflicts = repo.changes.filter(isConflict)

    if (repo.operation !== '' || conflicts.length > 0) {
      for (const change of conflicts) {
        keys.push(`c-edit:${change.path}`, `c-ours:${change.path}`, `c-theirs:${change.path}`, `c-done:${change.path}`)
      }
    }
    if (repo.operation !== '') {
      keys.push('op-continue')
      if (repo.operation === 'rebase' || repo.operation === 'cherry-pick') {
        keys.push('op-skip')
      }
      keys.push('op-abort')
    }
    for (const change of repo.changes.filter(one => !isConflict(one) && one.x !== ' ' && one.x !== '?')) {
      keys.push(`staged:${change.path}`)
    }
    for (const change of repo.changes.filter(one => !isConflict(one) && one.y !== ' ')) {
      keys.push(`tree:${change.path}`)
    }
    keys.push('stage-all', 'unstage-all', 'generate', 'commit', 'push', 'fetch', 'pull', 'stash-push')
    if (repo.stashes > 0) {
      keys.push('stash-pop', 'stash-list')
    }
    if (repo.operation === '') {
      keys.push('br-new', 'br-pick')
      if (repo.branch !== '' && repo.branch !== 'HEAD solto') {
        keys.push('br-rename')
      }
      const worktreeBranches = new Set(repo.worktrees.filter(wt => !wt.isCurrent).map(wt => wt.branch))

      for (const branch of repo.branches) {
        const inWorktree = worktreeBranches.has(branch)

        if (!inWorktree) keys.push(`br-switch:${branch}`)
        keys.push(`br-merge:${branch}`, `br-ops:${branch}`)
        if (!inWorktree) keys.push(`br-del:${branch}`)
      }

      keys.push('wt-new')
      for (const tree of repo.worktrees) {
        if (!tree.isMain && !tree.isCurrent) {
          keys.push(`wt-rm:${tree.path}`)
        }
      }
    }

    return keys
  }

  if (view.tab === 'spec') {
    if (!specProject?.isProject || specCurrent === undefined) return []
    if (view.specSub === 'changes') {
      return specVisible.map(change => `spec-change:${change.name}`)
    }
    if (view.specSub === 'detail') {
      const keys: string[] = []

      for (const id of ['intent', ...specCurrent.artifacts.map(artifact => artifact.id), 'review']) {
        if (filesOfArtifact(specCurrent, id).length > 0) {
          keys.push(`spec-artifact:${id}`)
        }
      }

      return keys
    }
    if (view.specSub === 'docs' && !specDocOpen) {
      return specCurrent.files.map(file => `spec-file:${file}`)
    }

    return []
  }

  return []
}
