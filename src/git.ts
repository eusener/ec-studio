// git.ts: everything the pane asks of git, and what it reads back.
// Pure functions and runner-injected operations, tested directly.
import type { Ran } from './exec.ts'
import type { System } from './host.ts'
import { join } from './paths.ts'
import type { Change, CommitEntry, MergeMode, Operation, Repo, StashEntry, Worktree } from './types.ts'

export type { Ran }

export const MAX_BRANCHES = 12
export const MAX_PROMPT_DIFF = 14_000

/** Runs `git <args>` in one folder. */
export type Git = (args: readonly string[], timeoutMs?: number) => Promise<Ran>
/** Whether a path exists. */
export type Exists = (path: string) => Promise<boolean>

export const gitIn = (system: System, root: string): Git => (args, timeoutMs) =>
  system.process.run(['git', ...args], root, timeoutMs)

/** A árvore vazia: a base da comparação num repositório ainda sem commits. */
export const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904'

/** As contagens de `git diff --numstat -z`, por caminho; de um binário, zero. */
export const parseNumstat = (stdout: string): Map<string, readonly [number, number]> =>
  new Map(
    stdout.split('\0').flatMap(line => {
      const [added, removed, path] = line.split('\t')

      return path === undefined ? [] : [[path, [Number(added) || 0, Number(removed) || 0] as const] as const]
    }),
  )

export const isStaged = (change: Change): boolean => change.x !== ' ' && change.x !== '?'
export const isUnstaged = (change: Change): boolean => change.y !== ' '
export const CONFLICT_PAIRS = new Set(['DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU'])
export const isConflict = (change: Change): boolean => CONFLICT_PAIRS.has(change.x + change.y)
export const hasConflictMarkers = (text: string): boolean => /^(<{7}|>{7})( |$)/m.test(text)

export const parseStatus = (
  stdout: string,
): Pick<Repo, 'branch' | 'hasUpstream' | 'ahead' | 'behind' | 'changes'> => {
  const parsed = { branch: '', hasUpstream: false, ahead: 0, behind: 0, changes: [] as Change[] }
  const parts = stdout.split('\0')

  for (let index = 0; index < parts.length; index++) {
    const part = parts[index] ?? ''

    if (part.startsWith('## ')) {
      const head = part.slice(3)
      const name = head.replace(/^No commits yet on /, '').split('...')[0] ?? ''
      parsed.branch = (name.split(' ')[0] ?? '') === 'HEAD' ? 'HEAD solto' : name.split(' ')[0] ?? ''
      parsed.hasUpstream = head.includes('...')
      parsed.ahead = Number(/ahead (\d+)/.exec(head)?.[1] ?? 0)
      parsed.behind = Number(/behind (\d+)/.exec(head)?.[1] ?? 0)
    } else if (part.length > 3) {
      const x = part[0] ?? ' '
      const y = part[1] ?? ' '
      parsed.changes.push({ path: part.slice(3), x, y, added: 0, removed: 0 })

      if (x === 'R' || x === 'C') {
        index++
      }
    }
  }

  return parsed
}

export const parseWorktrees = (stdout: string, root: string): Worktree[] =>
  stdout
    .split('\n\n')
    .map(block => block.trim())
    .filter(block => block.startsWith('worktree '))
    .map((block, index) => {
      const lines = block.split('\n')
      const path = (lines[0] ?? '').slice('worktree '.length)
      const branchLine = lines.find(line => line.startsWith('branch '))
      const branch =
        branchLine === undefined
          ? lines.includes('bare')
            ? 'bare'
            : 'HEAD solto'
          : branchLine.slice('branch '.length).replace(/^refs\/heads\//, '')

      return { path, branch, isCurrent: path === root, isMain: index === 0 }
    })

export const OPERATION_MARKS: readonly (readonly [string, Exclude<Operation, ''>])[] = [
  ['MERGE_HEAD', 'merge'],
  ['rebase-merge', 'rebase'],
  ['rebase-apply', 'rebase'],
  ['CHERRY_PICK_HEAD', 'cherry-pick'],
  ['REVERT_HEAD', 'revert'],
]

export const readOperation = async (runGit: Git, exists: Exists, root: string): Promise<Operation> => {
  const ran = await runGit(['rev-parse', ...OPERATION_MARKS.flatMap(([mark]) => ['--git-path', mark])])
  const paths = ran.exitCode === 0 ? ran.stdout.split('\n').filter(Boolean) : []

  for (const [index, [, operation]] of OPERATION_MARKS.entries()) {
    const path = paths[index]
    const isThere =
      path !== undefined && (await exists(path.startsWith('/') ? path : join(root, path)).catch(() => false))

    if (isThere) {
      return operation
    }
  }

  return ''
}

/** O diff de um arquivo contra o último commit; de um não rastreado, contra nada. */
export const readDiff = async (runGit: Git, base: string, change: Change): Promise<string[]> => {
  const ran = await runGit(
    change.x === '?'
      ? ['diff', '--no-color', '--no-index', '--', '/dev/null', change.path]
      : ['diff', '--no-color', base, '--', change.path],
  )

  return ran.stdout === '' ? [] : ran.stdout.replace(/\n$/, '').split('\n')
}

// ── Commit message ──────────────────────────────────────────────────────────

export const SYSTEM = [
  'Você escreve mensagens de commit no padrão Conventional Commits, em português do Brasil.',
  'Responda somente com a mensagem, nada antes nem depois.',
  'Primeira linha: tipo(escopo opcional): resumo, no imperativo, em minúsculas, sem ponto final, com até 72 caracteres.',
  'Tipos: feat, fix, refactor, docs, style, test, chore, perf, build, ci.',
  'Só quando a mudança pedir, uma linha em branco e até três tópicos curtos iniciados por "- ".',
  'Sem cercas de código, sem aspas em volta, sem trailers, sem Co-Authored-By e sem citar IA ou ferramentas.',
].join('\n')

export const readStaged = async (runGit: Git): Promise<{ stat: string; diff: string }> => {
  const [stat, diff] = await Promise.all([
    runGit(['diff', '--cached', '--stat']),
    runGit(['diff', '--cached', '--no-color']),
  ])

  return { stat: stat.stdout, diff: diff.stdout }
}

export const buildPrompt = (stat: string, diff: string, specContext?: string): string => {
  const body = diff.length > MAX_PROMPT_DIFF ? `${diff.slice(0, MAX_PROMPT_DIFF)}\n[diff cortado]` : diff
  const ctx = specContext && specContext.trim() !== '' ? `Change OpenSpec ativa: ${specContext.trim()}\n` : ''

  return `${ctx}Resumo:\n${stat}\nDiff staged:\n${body}`
}

export const cleanMessage = (text: string): string =>
  text
    .replace(/^```[a-z]*\n?/i, '')
    .replace(/\n?```\s*$/, '')
    .split('\n')
    .filter(line => !/^\s*co-authored-by:/i.test(line))
    .join('\n')
    .trim()

// ── Operations ──────────────────────────────────────────────────────────────

export const stage = (runGit: Git, path: string): Promise<Ran> => runGit(['add', '--', path])
export const unstage = (runGit: Git, path: string): Promise<Ran> => runGit(['restore', '--staged', '--', path])
export const stageAll = (runGit: Git): Promise<Ran> => runGit(['add', '-A'])
export const unstageAll = (runGit: Git): Promise<Ran> => runGit(['restore', '--staged', '--', '.'])
export const commit = (runGit: Git, message: string): Promise<Ran> => runGit(['commit', '-m', message], 60_000)

export const push = (runGit: Git, on: { hasUpstream: boolean; branch: string }): Promise<Ran> =>
  runGit(on.hasUpstream ? ['push'] : ['push', '-u', 'origin', on.branch], 120_000)

export const fetchAll = (runGit: Git): Promise<Ran> => runGit(['fetch', '--all', '--prune'], 120_000)
export const pull = (runGit: Git): Promise<Ran> => runGit(['pull', '--no-rebase', '--no-edit'], 120_000)

export const merge = (runGit: Git, branch: string, mode: MergeMode = 'default'): Promise<Ran> => {
  const args =
    mode === 'no-ff'
      ? ['merge', '--no-ff', '--no-edit', branch]
      : mode === 'squash'
        ? ['merge', '--squash', branch]
        : mode === 'ff-only'
          ? ['merge', '--ff-only', branch]
          : ['merge', '--no-edit', branch]

  return runGit(args, 120_000)
}

export const rebase = (runGit: Git, branch: string): Promise<Ran> => runGit(['rebase', branch], 120_000)

export const proceed = (runGit: Git, operation: Operation): Promise<Ran> =>
  runGit(operation === 'merge' ? ['commit', '--no-edit'] : ['-c', 'core.editor=true', operation, '--continue'], 120_000)

export const skip = (runGit: Git, operation: Operation): Promise<Ran> =>
  runGit(['-c', 'core.editor=true', operation, '--skip'], 120_000)

export const abort = (runGit: Git, operation: Operation): Promise<Ran> => runGit([operation, '--abort'], 60_000)

// ── Branches ────────────────────────────────────────────────────────────────

export const switchBranch = (runGit: Git, branch: string): Promise<Ran> => runGit(['switch', branch], 60_000)

export const trackBranch = (runGit: Git, remoteRef: string): Promise<Ran> =>
  runGit(['switch', '--track', remoteRef], 60_000)

export type BranchCreated =
  | { kind: 'invalid' }
  | { kind: 'exists' }
  | { kind: 'failed'; ran: Ran }
  | { kind: 'done'; branch: string }

export const createBranch = async (runGit: Git, name: string, startPoint?: string): Promise<BranchCreated> => {
  const valid = await runGit(['check-ref-format', '--branch', name])

  if (valid.exitCode !== 0) {
    return { kind: 'invalid' }
  }
  const exists = await runGit(['show-ref', '--verify', '--quiet', `refs/heads/${name}`])

  if (exists.exitCode === 0) {
    return { kind: 'exists' }
  }
  const args = startPoint && startPoint !== '' ? ['switch', '-c', name, startPoint] : ['switch', '-c', name]
  const created = await runGit(args, 60_000)

  return created.exitCode === 0 ? { kind: 'done', branch: name } : { kind: 'failed', ran: created }
}

export type BranchRenamed =
  | { kind: 'invalid' }
  | { kind: 'failed'; ran: Ran }
  | { kind: 'done'; branch: string }

export const renameBranch = async (runGit: Git, oldName: string, newName: string): Promise<BranchRenamed> => {
  const valid = await runGit(['check-ref-format', '--branch', newName])

  if (valid.exitCode !== 0) {
    return { kind: 'invalid' }
  }
  const renamed = await runGit(['branch', '-m', oldName, newName], 60_000)

  return renamed.exitCode === 0 ? { kind: 'done', branch: newName } : { kind: 'failed', ran: renamed }
}

export const isBranchMerged = async (runGit: Git, branch: string): Promise<boolean> => {
  const check = await runGit(['merge-base', '--is-ancestor', branch, 'HEAD'])

  return check.exitCode === 0
}

export type BranchDeleted = { kind: 'done' } | { kind: 'unmerged'; ran: Ran } | { kind: 'failed'; ran: Ran }

export const deleteBranch = async (runGit: Git, branch: string, force = false): Promise<BranchDeleted> => {
  const ran = await runGit(['branch', force ? '-D' : '-d', branch], 60_000)

  if (ran.exitCode === 0) {
    return { kind: 'done' }
  }
  if (!force && !(await isBranchMerged(runGit, branch))) {
    return { kind: 'unmerged', ran }
  }

  return { kind: 'failed', ran }
}

export const parseAllBranches = (stdout: string, currentBranch: string): { local: string[]; remote: string[] } => {
  const local: string[] = []
  const remote: string[] = []

  for (const line of stdout.split('\n')) {
    const [full, short] = line.split('\t')

    if (!full || !short) continue
    if (full.startsWith('refs/heads/')) {
      if (short !== currentBranch) local.push(short)
    } else if (full.startsWith('refs/remotes/')) {
      if (!short.endsWith('/HEAD') && short.includes('/')) {
        remote.push(short)
      }
    }
  }

  return { local, remote }
}

export const listAllBranches = async (
  runGit: Git,
  currentBranch: string,
): Promise<{ local: string[]; remote: string[] }> => {
  const ran = await runGit([
    'for-each-ref',
    '--sort=-committerdate',
    '--format=%(refname)\t%(refname:short)',
    'refs/heads',
    'refs/remotes',
  ])

  return ran.exitCode === 0 ? parseAllBranches(ran.stdout, currentBranch) : { local: [], remote: [] }
}

// ── Stash & discard ─────────────────────────────────────────────────────────

export const parseStashes = (stdout: string): StashEntry[] =>
  stdout
    .split('\n')
    .filter(line => line.trim() !== '')
    .map(line => {
      const tab = line.indexOf('\t')

      return tab === -1
        ? { ref: line.trim(), message: '' }
        : { ref: line.slice(0, tab).trim(), message: line.slice(tab + 1).trim() }
    })

export const listStashes = async (runGit: Git): Promise<StashEntry[]> => {
  const ran = await runGit(['stash', 'list', '--format=%gd\t%gs'])

  return ran.exitCode === 0 ? parseStashes(ran.stdout) : []
}

export const stashPush = (runGit: Git, message?: string): Promise<Ran> => {
  const trimmed = message?.trim() ?? ''

  return runGit(trimmed !== '' ? ['stash', 'push', '-u', '-m', trimmed] : ['stash', 'push', '-u'], 60_000)
}

export const stashPop = (runGit: Git, ref?: string): Promise<Ran> =>
  runGit(ref ? ['stash', 'pop', ref] : ['stash', 'pop'], 60_000)

export const stashApply = (runGit: Git, ref: string): Promise<Ran> => runGit(['stash', 'apply', ref], 60_000)
export const stashDrop = (runGit: Git, ref: string): Promise<Ran> => runGit(['stash', 'drop', ref], 60_000)

export const discardChange = (runGit: Git, change: Change): Promise<Ran> =>
  change.x === '?'
    ? runGit(['clean', '-f', '--', change.path], 30_000)
    : runGit(['restore', '--worktree', '--', change.path], 30_000)

export const parseCommits = (stdout: string): CommitEntry[] =>
  stdout
    .split('\n')
    .filter(line => line.trim() !== '')
    .map(line => {
      const [hash = '', age = '', ...rest] = line.split('\t')

      return { hash: hash.trim(), age: age.trim(), subject: rest.join('\t').trim() }
    })
    .filter(entry => entry.hash !== '')

export const readCommits = async (runGit: Git, limit = 8): Promise<CommitEntry[]> => {
  const ran = await runGit(['log', `-n`, String(limit), '--format=%h\t%ar\t%s'])

  return ran.exitCode === 0 ? parseCommits(ran.stdout) : []
}

export const keepSide = async (
  runGit: Git,
  change: Change,
  side: 'ours' | 'theirs',
): Promise<{ step: 'rm' | 'checkout' | 'add'; ran: Ran }> => {
  const isDeleted = side === 'ours' ? change.x === 'D' : change.y === 'D'

  if (isDeleted) {
    return { step: 'rm', ran: await runGit(['rm', '--quiet', '--', change.path]) }
  }
  const checkedOut = await runGit(['checkout', `--${side}`, '--', change.path])

  if (checkedOut.exitCode !== 0) {
    return { step: 'checkout', ran: checkedOut }
  }

  return { step: 'add', ran: await runGit(['add', '--', change.path]) }
}

export const markResolved = (runGit: Git, path: string): Promise<Ran> => runGit(['add', '-A', '--', path])

export type Added = { kind: 'invalid' } | { kind: 'failed'; ran: Ran } | { kind: 'done'; target: string }

export const addWorktree = async (runGit: Git, on: { main: string; branch: string }): Promise<Added> => {
  const { main, branch } = on
  const valid = await runGit(['check-ref-format', '--branch', branch])

  if (valid.exitCode !== 0) {
    return { kind: 'invalid' }
  }
  const target = `${main}-${branch.replaceAll('/', '-')}`
  const exists = await runGit(['show-ref', '--verify', '--quiet', `refs/heads/${branch}`])
  const added = await runGit(
    exists.exitCode === 0 ? ['worktree', 'add', target, branch] : ['worktree', 'add', '-b', branch, target],
    120_000,
  )

  return added.exitCode === 0 ? { kind: 'done', target } : { kind: 'failed', ran: added }
}

export const removeWorktree = (runGit: Git, path: string): Promise<Ran> => runGit(['worktree', 'remove', path], 60_000)
