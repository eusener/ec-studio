// types.ts: tipos unificados do ec-studio (Arquivos, Diffs, Git & Worktrees, OpenSpec, Projeto e Testes).
/** As abas principais do ec-studio. */
export type Tab = 'files' | 'diff' | 'git' | 'spec' | 'project' | 'tests'

/** As sub-abas da aba Specs. */
export type SpecSubTab = 'changes' | 'detail' | 'docs' | 'deps' | 'issues'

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
  /** Com mudanças ou arquivos não rastreados. */
  isDirty: boolean
}

export type Entry = { name: string; isDir: boolean }

export type Operation = '' | 'merge' | 'rebase' | 'cherry-pick' | 'revert'

export type MergeMode = 'default' | 'no-ff' | 'squash' | 'ff-only' | 'no-commit'

export type StashEntry = {
  ref: string
  hash: string
  message: string
}

export type CommitEntry = {
  hash: string
  age: string
  subject: string
}

export type TagEntry = { name: string; age: string }

/** Um branch que a limpeza oferece apagar, e por quê. */
export type CleanupEntry = { branch: string; reason: string }

export type Repo = {
  root: string
  isRepo: boolean
  branch: string
  hasUpstream: boolean
  ahead: number
  behind: number
  changes: Change[]
  /** Os caminhos que o git ignora; uma pasta termina em `/`. */
  ignored: string[]
  worktrees: Worktree[]
  /** Os outros branches locais, e os remotos sem um local do mesmo nome, do mais recente. */
  branches: string[]
  remotes: string[]
  mergedBranches: string[]
  /** Os locais cujo upstream não existe mais no remoto. */
  gone: string[]
  /** O branch principal; vazio quando não dá para dizer qual é. */
  mainBranch: string
  remoteNames: string[]
  upstream: string
  upstreamRemote: string
  stashes: StashEntry[]
  commits: CommitEntry[]
  /** Os hashes dos commits à mostra que o upstream ainda não tem. */
  unpushed: string[]
  tags: TagEntry[]
  /** O commit do HEAD. */
  head: string
  operation: Operation
  gitError: '' | 'missing' | 'not-repo'
  /** Contra o que os diffs comparam: HEAD, ou a árvore vazia antes do primeiro commit. */
  base: string
}

// ── OpenSpec ────────────────────────────────────────────────────────────────

export type ArtifactStatus = 'done' | 'ready' | 'blocked' | 'skipped'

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
  /** As issues e os alertas de segurança que o INTENT.md liga, e o que ele traz fora do formato. */
  issues: number[]
  badIssues: string[]
  alerts: string[]
  badAlerts: string[]
  review: Review
  tasks: SpecTask[]
  files: string[]
}

/** Uma change arquivada: o nome sem a data, a data da pasta e as issues e os alertas que o INTENT.md dela ligava. */
export type ArchivedChange = { name: string; date: string; issues: number[]; alerts: string[] }

export type SpecProject = {
  isProject: boolean
  root: string
  changes: SpecChange[]
  archived: ArchivedChange[]
  error: string
  errorKind: '' | 'missing' | 'failed'
}

export type Activity = {
  change: string
  what: string
  at: number
}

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
  /** Se o `git status` respondeu: sem ele, os números acima não dizem nada. */
  isStatusRead: boolean
  remote?: string
  /** Os últimos, do mais novo ao mais antigo. */
  commits: CommitEntry[]
  langs: OverviewLang[]
  stack: string[]
}
