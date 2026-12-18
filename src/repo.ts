// repo.ts: reads git repository state, directory entries, file previews and current diff for ec-studio.
import { readFile, readdir } from 'node:fs/promises'

import { pathExists } from './exec.ts'
import { MAX_BRANCHES, git, gitIn, parseStatus, parseWorktrees, readCommits, readDiff, readOperation } from './git.ts'
import { join } from './paths.ts'
import type { Entry, Repo, View } from './types.ts'

export const PLUGIN_ID = 'ec-studio'
export const TITLE = 'ec-studio'
export const VERSION = '1.0.0'
export const REFRESH_MS = 6000
export const MAX_ENTRIES = 300
export const MAX_PREVIEW_LINES = 180
export const MAX_PREVIEW_BYTES = 32_000

export const EMPTY_VIEW: View = {
  tab: 'files',
  dir: '',
  diffPath: '',
  message: '',
  busy: '',
  armed: '',
  cursor: '',
  help: false,
  filter: '',
  specSub: 'changes',
  specSelected: '',
  specFile: '',
  specEditing: false,
  specEditBase: '',
  specEditConflict: false,
  specDraft: '',
  reconcile: {},
}

export const EMPTY_REPO: Repo = {
  root: '',
  isRepo: false,
  branch: '',
  hasUpstream: false,
  ahead: 0,
  behind: 0,
  changes: [],
  worktrees: [],
  entries: [],
  diff: '',
  branches: [],
  mergedBranches: [],
  stashes: 0,
  commits: [],
  operation: '',
  gitError: '',
}

export const listEntries = async (folder: string): Promise<Entry[]> => {
  try {
    const listed = await readdir(folder, { withFileTypes: true })

    return listed
      .filter(entry => entry.name !== '.git')
      .map(entry => ({ name: entry.name, isDir: entry.isDirectory() }))
      .sort((a, b) => (a.isDir === b.isDir ? a.name.localeCompare(b.name) : a.isDir ? -1 : 1))
      .slice(0, MAX_ENTRIES)
  } catch {
    return []
  }
}

export const readRepoState = async (cwd: string, dir: string, diffPath: string): Promise<Repo> => {
  const top = await git(cwd, ['rev-parse', '--show-toplevel'])
  const isRepo = top.exitCode === 0 && top.stdout.trim() !== ''
  const root = isRepo ? top.stdout.trim() : cwd
  const fresh: Repo = { ...EMPTY_REPO, root, isRepo }
  fresh.gitError = isRepo ? '' : top.exitCode === -1 || top.exitCode === 127 ? 'missing' : 'not-repo'

  if (isRepo) {
    const [status, numstat, trees, heads, mergedHeads, stashList, commits, operation] = await Promise.all([
      git(root, ['status', '--porcelain=v1', '-b', '-z', '-uall']),
      git(root, ['diff', '--numstat', 'HEAD']),
      git(root, ['worktree', 'list', '--porcelain']),
      git(root, ['for-each-ref', '--sort=-committerdate', '--format=%(refname:short)', 'refs/heads']),
      git(root, ['for-each-ref', '--merged', 'HEAD', '--format=%(refname:short)', 'refs/heads']),
      git(root, ['stash', 'list', '--format=%gd']),
      readCommits(gitIn(root), 8),
      readOperation(gitIn(root), pathExists, root),
    ])
    Object.assign(fresh, parseStatus(status.stdout))
    fresh.operation = operation
    fresh.branches = heads.stdout
      .split('\n')
      .filter(name => name !== '' && name !== fresh.branch)
      .slice(0, MAX_BRANCHES)
    fresh.mergedBranches =
      mergedHeads.exitCode === 0
        ? mergedHeads.stdout.split('\n').filter(name => name !== '' && name !== fresh.branch)
        : []
    fresh.stashes = stashList.exitCode === 0 ? stashList.stdout.split('\n').filter(Boolean).length : 0
    fresh.commits = commits
    const counts = new Map<string, readonly [number, number]>()

    for (const line of numstat.stdout.split('\n')) {
      const [added, removed, path] = line.split('\t')

      if (path !== undefined) {
        counts.set(path, [Number(added) || 0, Number(removed) || 0])
      }
    }
    fresh.changes = fresh.changes.map(change => {
      const [added, removed] = counts.get(change.path) ?? [0, 0]

      return { ...change, added, removed }
    })
    fresh.worktrees = parseWorktrees(trees.stdout, root)
    fresh.diff = await readDiff(
      gitIn(root),
      fresh.changes.find(change => change.path === diffPath),
      diffPath,
    )
  }
  fresh.entries = await listEntries(join(root, dir))

  return fresh
}

export type FilePreview = {
  path: string
  lines: string[]
  totalLines: number
  isBinary: boolean
  truncated: boolean
}

export const readFilePreview = async (root: string, relPath: string): Promise<FilePreview | null> => {
  if (relPath === '') return null

  try {
    const buf = await readFile(join(root, relPath))
    const slice = buf.subarray(0, MAX_PREVIEW_BYTES)

    if (slice.includes(0)) {
      return { path: relPath, lines: [], totalLines: 0, isBinary: true, truncated: false }
    }
    const text = slice.toString('utf8').replace(/\r\n/g, '\n')
    const allLines = text.split('\n')
    const truncated = buf.length > MAX_PREVIEW_BYTES || allLines.length > MAX_PREVIEW_LINES

    return {
      path: relPath,
      lines: allLines.slice(0, MAX_PREVIEW_LINES),
      totalLines: allLines.length,
      isBinary: false,
      truncated,
    }
  } catch {
    return null
  }
}
