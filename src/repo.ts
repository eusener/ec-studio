// repo.ts: lê o estado do repositório e o conteúdo dos arquivos para o painel.
import { isMissing } from './exec.ts'
import {
  EMPTY_TREE, MAX_BRANCHES, gitIn, parseNumstat, parseStatus, parseWorktrees, readCommits, readOperation,
} from './git.ts'
import type { System } from './host.ts'
import { join } from './paths.ts'
import type { Change, Entry, Repo } from './types.ts'

export const REFRESH_MS = 6000
export const MAX_ENTRIES = 1000
export const MAX_PREVIEW_BYTES = 1024 * 1024
/** Quantos arquivos não rastreados têm as linhas contadas. */
const MAX_COUNTED = 200

export const EMPTY_REPO: Repo = {
  root: '', isRepo: false, branch: '', hasUpstream: false, ahead: 0, behind: 0, changes: [], ignored: [],
  worktrees: [], branches: [], mergedBranches: [], stashes: 0, commits: [], operation: '', gitError: '', base: 'HEAD',
}

const lines = (text: string): string[] => text.split('\n').filter(line => line !== '')

/** Um NUL nos primeiros 8000 caracteres, como o git decide. */
export const isBinaryText = (text: string): boolean => text.slice(0, 8000).includes('\0')

const countLines = async (system: System, path: string): Promise<number> => {
  try {
    if ((await system.fs.size(path)) > MAX_PREVIEW_BYTES) return 0
    const text = await system.fs.read(path)

    return isBinaryText(text) || text === '' ? 0 : text.replace(/\n$/, '').split('\n').length
  } catch {
    return 0
  }
}

export const readRepoState = async (system: System, cwd: string): Promise<Repo> => {
  const top = await gitIn(system, cwd)(['rev-parse', '--show-toplevel'])
  const root = top.stdout.trim()

  if (top.exitCode !== 0 || root === '') {
    return { ...EMPTY_REPO, root: cwd, gitError: isMissing(top) ? 'missing' : 'not-repo' }
  }
  const git = gitIn(system, root)
  // Sem nenhum commit ainda, a comparação é com a árvore vazia.
  const base = (await git(['rev-parse', '--verify', '--quiet', 'HEAD'])).exitCode === 0 ? 'HEAD' : EMPTY_TREE
  const [status, numstat, ignored, trees, heads, merged, stashes, commits, operation] = await Promise.all([
    git(['status', '--porcelain=v1', '-b', '-z', '-uall']),
    git(['diff', '--numstat', '--no-renames', '-z', base]),
    git(['ls-files', '--others', '--ignored', '--exclude-standard', '--directory', '-z']),
    git(['worktree', 'list', '--porcelain']),
    git(['for-each-ref', '--sort=-committerdate', '--format=%(refname:short)', 'refs/heads']),
    git(['for-each-ref', '--merged', 'HEAD', '--format=%(refname:short)', 'refs/heads']),
    git(['stash', 'list', '--format=%gd']),
    readCommits(git, 8),
    readOperation(git, system.fs.exists, root),
  ])
  const told = parseStatus(status.stdout)
  const counts = parseNumstat(numstat.stdout)
  const isOther = (name: string) => name !== told.branch
  const changes = await Promise.all(
    told.changes.map(async (change, at): Promise<Change> => {
      const [added, removed] = counts.get(change.path) ?? [0, 0]

      return change.x === '?'
        ? { ...change, added: at < MAX_COUNTED ? await countLines(system, join(root, change.path)) : 0 }
        : { ...change, added, removed }
    }),
  )

  return {
    ...EMPTY_REPO,
    ...told,
    root,
    base,
    isRepo: true,
    changes,
    ignored: ignored.exitCode === 0 ? ignored.stdout.split('\0').filter(Boolean) : [],
    worktrees: parseWorktrees(trees.stdout, root),
    branches: lines(heads.stdout).filter(isOther).slice(0, MAX_BRANCHES),
    mergedBranches: merged.exitCode === 0 ? lines(merged.stdout).filter(isOther) : [],
    stashes: stashes.exitCode === 0 ? lines(stashes.stdout).length : 0,
    commits,
    operation,
  }
}

/** Pastas primeiro, depois arquivos, em ordem alfabética. Undefined quando a pasta não pode ser lida. */
export const listEntries = async (system: System, folder: string): Promise<Entry[] | undefined> => {
  try {
    return (await system.fs.list(folder))
      .map(entry => ({ name: entry.name, isDir: entry.kind === 'dir' }))
      .sort((one, other) => (one.isDir === other.isDir ? one.name.localeCompare(other.name) : one.isDir ? -1 : 1))
      .slice(0, MAX_ENTRIES)
  } catch {
    return undefined
  }
}

export type Preview = { path: string; kind: 'text' | 'binary' | 'large' | 'missing'; size: number; lines: string[] }

/** `1,5 KiB`, `2,0 MiB`. */
export const sizeText = (bytes: number): string =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1).replace('.', ',')} KiB`
      : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MiB`

export const readPreview = async (system: System, root: string, path: string): Promise<Preview> => {
  try {
    const size = await system.fs.size(join(root, path))

    if (size > MAX_PREVIEW_BYTES) return { path, kind: 'large', size, lines: [] }
    const text = await system.fs.read(join(root, path))

    return isBinaryText(text)
      ? { path, kind: 'binary', size, lines: [] }
      : { path, kind: 'text', size, lines: text.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n') }
  } catch {
    return { path, kind: 'missing', size: 0, lines: [] }
  }
}
