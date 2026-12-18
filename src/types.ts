// types.ts: tipos unificados do ec-studio (Arquivos, Diffs, Git & Worktrees, OpenSpec e Projeto).
import type { ModeName } from './ui-kit.ts'

export type { ModeName }

/** As 5 abas principais do ec-studio. */
export type Tab = 'files' | 'diff' | 'git' | 'spec' | 'project'

/** Sub-visões dentro da aba OpenSpec (na sidebar; no Workbench aparecem em 2 colunas). */
export type SpecSubTab = 'changes' | 'detail' | 'docs' | 'deps'

// ── Git & Repo ──────────────────────────────────────────────────────────────

/** One changed path, as `git status` tells it: `x` the index, `y` the tree. */
export type Change = {
  path: string
  x: string
  y: string
  added: number
  removed: number
}

export type Worktree = {
  path: string
  branch: string
  isCurrent: boolean
  isMain: boolean
}

export type Entry = { name: string; isDir: boolean }

export type Operation = '' | 'merge' | 'rebase' | 'cherry-pick' | 'revert'

export type MergeMode = 'default' | 'no-ff' | 'squash' | 'ff-only'

export type StashEntry = {
  ref: string
  message: string
}

export type CommitEntry = {
  hash: string
  age: string
  subject: string
}

export type Repo = {
  root: string
  isRepo: boolean
  branch: string
  hasUpstream: boolean
  ahead: number
  behind: number
  changes: Change[]
  worktrees: Worktree[]
  entries: Entry[]
  diff: string
  branches: string[]
  mergedBranches: string[]
  stashes: number
  commits: CommitEntry[]
  operation: Operation
  gitError: '' | 'missing' | 'not-repo'
}

// ── OpenSpec ────────────────────────────────────────────────────────────────

export type ArtifactStatus = 'done' | 'ready' | 'blocked'

export type Artifact = {
  id: string
  status: ArtifactStatus
  requires: string[]
}

export type Review = {
  exists: boolean
  open: number
  answered: number
  openQuestions: string[]
}

export type SpecTask = {
  text: string
  isDone: boolean
  isHeading: boolean
}

export type SpecChange = {
  name: string
  completedTasks: number
  totalTasks: number
  lastModified: string
  status: string
  schema: string
  root: string
  isPlanningComplete: boolean
  artifacts: Artifact[]
  capabilities: string[]
  hasIntent: boolean
  intent: string
  dependsOn: string[]
  review: Review
  tasks: SpecTask[]
  files: string[]
}

export type SpecProject = {
  isProject: boolean
  root: string
  changes: SpecChange[]
  archived: string[]
  error: string
  errorKind: '' | 'missing' | 'failed'
}

export type SpecDoc = {
  change: string
  file: string
  text: string
  hash: string
}

export type Activity = {
  change: string
  what: string
  at: number
}

export type ReconcileMap = Record<string, string[]>

// ── Project Overview ────────────────────────────────────────────────────────

export type OverviewLang = { name: string; share: number; color: string }

export type Overview = {
  name: string
  root: string
  version?: string
  isRepo: boolean
  branch?: string
  isDetached: boolean
  hasUpstream: boolean
  ahead: number
  behind: number
  staged: number
  modified: number
  untracked: number
  conflicts: number
  stashes: number
  remote?: string
  commit?: { hash: string; subject: string; age: string }
  langs: OverviewLang[]
  stack: string[]
}

// ── Unified View State ──────────────────────────────────────────────────────

export type View = {
  tab: Tab
  /** Relative folder shown in Arquivos; '' is root. */
  dir: string
  /** Open file in Diffs (sidebar mode); '' shows list. */
  diffPath: string
  /** Commit message draft. */
  message: string
  /** Active spinner status line; '' when idle. */
  busy: string
  /** Action key waiting for double-press confirmation; '' when none. */
  armed: string
  /** Active cursor row key; '' when none. */
  cursor: string
  /** Help overlay (`0`). */
  help: boolean
  /** Case-insensitive filter for Arquivos, Diffs, and OpenSpec changes. */
  filter: string
  // OpenSpec state
  specSub: SpecSubTab
  specSelected: string
  specFile: string
  specEditing: boolean
  specEditBase: string
  specEditConflict: boolean
  specDraft: string
  reconcile: ReconcileMap
}
