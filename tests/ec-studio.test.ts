import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { extensionForSkill } from '../src/extensions.ts'
import {
  addWorktree,
  buildPrompt,
  cleanMessage,
  createBranch,
  deleteBranch,
  discardChange,
  hasConflictMarkers,
  isConflict,
  isStaged,
  isUnstaged,
  keepSide,
  merge,
  parseAllBranches,
  parseCommits,
  parseStashes,
  parseStatus,
  parseWorktrees,
  proceed,
  push,
  readOperation,
  rebase,
  renameBranch,
  skip,
  stashApply,
  stashDrop,
  stashPop,
  stashPush,
  switchBranch,
  trackBranch,
} from '../src/git.ts'
import type { Git, Ran } from '../src/git.ts'
import {
  EMPTY_SPEC_PROJECT,
  bar,
  blockersOf,
  buildOrder,
  changeOfCall,
  classifyFailure,
  depState,
  fileLabel,
  forField,
  hashText,
  parseDependsOn,
  parseIntent,
  parseReview,
  parseTasks,
  planningFiles,
  resolveSpecFile,
  toSave,
} from '../src/openspec.ts'
import { age, languages, shortRemote, summary } from '../src/project.ts'
import { EMPTY_REPO, EMPTY_VIEW, readFilePreview } from '../src/repo.ts'
import {
  addReconcileFile,
  clearReconcileChange,
  cursorBranch,
  cursorFile,
  cursorUnstagedPath,
  filesOfArtifact,
  pruneReconcile,
  resolveCursor,
  rowKeysForTab,
  sortSpecChanges,
  stepCursor,
  switchTabState,
  toggleEnds,
} from '../src/state.ts'
import { ENTER_CHORD, SIDEBAR_CHORD, SPEC_SUBS, TABS, WORKBENCH_CHORD, formatChord } from '../src/tabs.ts'
import type { SpecChange } from '../src/types.ts'
import {
  DEFAULT_TONE,
  chip,
  compactHomePath,
  modeLabel,
  resolveTone,
  tabLabel,
  truncate,
  truncatePath,
} from '../src/ui-kit.ts'

const ok = (stdout = ''): Ran => ({ exitCode: 0, stdout, stderr: '' })
const fail = (stderr = 'err', exitCode = 1): Ran => ({ exitCode, stdout: '', stderr })

const makeSpecChange = (overrides: Partial<SpecChange>): SpecChange => ({
  name: 'alpha',
  completedTasks: 1,
  totalTasks: 3,
  lastModified: '2026-01-01T00:00:00Z',
  status: 'in-progress',
  schema: 'spec-driven',
  root: '/repo/openspec/changes/alpha',
  isPlanningComplete: true,
  artifacts: [
    { id: 'proposal', status: 'done', requires: [] },
    { id: 'specs', status: 'done', requires: ['proposal'] },
    { id: 'design', status: 'done', requires: ['proposal'] },
    { id: 'tasks', status: 'ready', requires: ['specs', 'design'] },
  ],
  capabilities: ['auth'],
  hasIntent: true,
  intent: 'Entregar login seguro',
  dependsOn: [],
  review: { exists: false, open: 0, answered: 0, openQuestions: [] },
  tasks: [],
  files: ['INTENT.md', 'proposal.md', 'specs/auth/spec.md', 'design.md', 'tasks.md'],
  ...overrides,
})

describe('ec-studio git, branches, worktrees, stash and previews', () => {
  it('parses status, worktrees, commits, stashes and operations', async () => {
    const raw = [
      '## main...origin/main [ahead 2, behind 1]',
      'M  src/a.ts',
      ' M src/b.ts',
      '?? new.txt',
      'UU conflict.ts',
      '',
    ].join('\0')
    const parsed = parseStatus(raw)

    assert.equal(parsed.branch, 'main')
    assert.equal(parsed.hasUpstream, true)
    assert.equal(parsed.ahead, 2)
    assert.equal(parsed.behind, 1)
    assert.equal(isStaged(parsed.changes[0]!), true)
    assert.equal(isUnstaged(parsed.changes[1]!), true)
    assert.equal(isConflict(parsed.changes[3]!), true)
    assert.equal(hasConflictMarkers('<<<<<<< HEAD\na\n=======\nb\n>>>>>>> feat\n'), true)

    const trees = parseWorktrees(
      'worktree /repo\nHEAD abc\nbranch refs/heads/main\n\nworktree /repo-wt\nHEAD def\nbranch refs/heads/feat/x',
      '/repo',
    )
    assert.equal(trees.length, 2)
    assert.equal(trees[0]!.isMain, true)
    assert.equal(trees[1]!.branch, 'feat/x')

    const commits = parseCommits('abc1234\t2h\tfeat(studio): unifica plugins\n')
    assert.deepEqual(commits, [{ hash: 'abc1234', age: '2h', subject: 'feat(studio): unifica plugins' }])

    const stashes = parseStashes('stash@{0}\tWIP on main\n')
    assert.deepEqual(stashes, [{ ref: 'stash@{0}', message: 'WIP on main' }])

    const fakeGit: Git = async () => ok('.git/MERGE_HEAD\n.git/rebase-merge\n.git/rebase-apply\n.git/CHERRY_PICK_HEAD\n.git/REVERT_HEAD\n')
    assert.equal(await readOperation(fakeGit, async p => p.endsWith('MERGE_HEAD'), '/repo'), 'merge')
  })

  it('runs merge modes, rebase, skip, branch ops, stash, discard and spec-aware commit prompt', async () => {
    const calls: string[][] = []
    const fakeGit: Git = async args => {
      calls.push([...args])
      if (args[0] === 'show-ref') return fail('', 1)
      return ok()
    }

    await push(fakeGit, { hasUpstream: false, branch: 'feat' })
    await merge(fakeGit, 'dev', 'no-ff')
    await merge(fakeGit, 'dev', 'squash')
    await merge(fakeGit, 'dev', 'ff-only')
    await rebase(fakeGit, 'main')
    await proceed(fakeGit, 'rebase')
    await skip(fakeGit, 'rebase')
    await switchBranch(fakeGit, 'dev')
    await trackBranch(fakeGit, 'origin/dev')
    await keepSide(fakeGit, { path: 'x.ts', x: 'D', y: 'U', added: 0, removed: 0 }, 'ours')
    const created = await createBranch(fakeGit, 'feat/spec')
    const renamed = await renameBranch(fakeGit, 'old', 'new')
    const wt = await addWorktree(fakeGit, { main: '/repo', branch: 'feat/wt' })
    await stashPush(fakeGit, 'wip')
    await stashPop(fakeGit, 'stash@{0}')
    await stashApply(fakeGit, 'stash@{0}')
    await stashDrop(fakeGit, 'stash@{0}')
    await discardChange(fakeGit, { path: 'a.ts', x: ' ', y: 'M', added: 1, removed: 0 })
    await discardChange(fakeGit, { path: 'u.ts', x: '?', y: '?', added: 0, removed: 0 })

    assert.deepEqual(calls[0], ['push', '-u', 'origin', 'feat'])
    assert.deepEqual(calls[1], ['merge', '--no-ff', '--no-edit', 'dev'])
    assert.deepEqual(calls[2], ['merge', '--squash', 'dev'])
    assert.deepEqual(calls[3], ['merge', '--ff-only', 'dev'])
    assert.deepEqual(calls[4], ['rebase', 'main'])
    assert.deepEqual(created, { kind: 'done', branch: 'feat/spec' })
    assert.deepEqual(renamed, { kind: 'done', branch: 'new' })
    assert.deepEqual(wt, { kind: 'done', target: '/repo-feat-wt' })

    const unmergedGit: Git = async args => {
      if (args[0] === 'branch' && args[1] === '-d') return fail('not merged', 1)
      if (args[0] === 'merge-base') return fail('', 1)
      return ok()
    }
    assert.equal((await deleteBranch(unmergedGit, 'wip', false)).kind, 'unmerged')
    assert.equal((await deleteBranch(unmergedGit, 'wip', true)).kind, 'done')

    const prompt = buildPrompt('1 file changed', '+ok', 'login-oauth (Entregar OAuth)')
    assert.ok(prompt.includes('Change OpenSpec ativa: login-oauth'))
    assert.equal(cleanMessage('```\nfeat: ok\nCo-Authored-By: X\n```'), 'feat: ok')

    const all = parseAllBranches('refs/heads/main\tmain\nrefs/heads/dev\tdev\nrefs/remotes/origin/HEAD\torigin/HEAD\nrefs/remotes/origin/dev\torigin/dev', 'main')
    assert.deepEqual(all, { local: ['dev'], remote: ['origin/dev'] })
  })

  it('reads text and binary file previews safely', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ec-studio-prev-'))
    try {
      await writeFile(join(dir, 'code.ts'), 'export const ok = true\n')
      await writeFile(join(dir, 'img.bin'), Buffer.from([0x00, 0xff]))

      const text = await readFilePreview(dir, 'code.ts')
      assert.equal(text?.isBinary, false)
      assert.equal(text?.lines[0], 'export const ok = true')

      const bin = await readFilePreview(dir, 'img.bin')
      assert.equal(bin?.isBinary, true)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

describe('ec-studio openspec, 5-tab navigation, overview and ui-kit', () => {
  it('parses OpenSpec intent, depends_on, review, tasks, order and extensions', () => {
    const intent = '---\ndepends_on: [base, "auth"]\n---\n# Intent\n## Objetivo\nUnificar plugins.\n'
    assert.deepEqual(parseDependsOn(intent), ['base', 'auth'])
    assert.equal(parseIntent(intent), 'Unificar plugins.')

    const review = parseReview('- [x] Resolvido\n- [ ] **[bloqueante]** Falta teste?\n')
    assert.equal(review.answered, 1)
    assert.equal(review.open, 1)

    const tasks = parseTasks('## 1. Core\n- [x] Feito\n- [ ] Falta\n')
    assert.equal(tasks.length, 3)

    const a = makeSpecChange({ name: 'a', dependsOn: [] })
    const b = makeSpecChange({ name: 'b', dependsOn: ['a'] })
    assert.deepEqual(buildOrder([b, a]), { order: ['a', 'b'], cycle: [] })

    const files = planningFiles(
      [{ name: 'INTENT.md', kind: 'file' }, { name: 'specs', kind: 'dir' }, { name: 'tasks.md', kind: 'file' }],
      [{ name: 'core', kind: 'dir' }],
      { core: [{ name: 'spec.md', kind: 'file' }] },
    )
    assert.deepEqual(files, ['INTENT.md', 'specs/core/spec.md', 'tasks.md'])
    assert.equal(fileLabel('specs/core/spec.md'), 'spec · core')
    assert.equal(resolveSpecFile(makeSpecChange({ files }), 'tasks.md'), '/repo/openspec/changes/alpha/tasks.md')
    assert.equal(forField('a\r\nb'), 'a\nb')
    assert.equal(toSave('a\r\nb\r\n', 'x\ny'), 'x\r\ny\r\n')
    assert.notEqual(hashText('a'), hashText('b'))
    assert.equal(bar(5, 10), '▰▰▰▰▰▱▱▱▱▱')
    assert.equal(classifyFailure({ exitCode: 127, stdout: '', stderr: '' }).kind, 'missing')

    const sp = { ...EMPTY_SPEC_PROJECT, isProject: true, changes: [a, b], archived: ['2026-01-01-old'] }
    assert.equal(depState('old', sp), 'archived')
    assert.deepEqual(blockersOf(b, sp), ['a'])
    assert.equal(changeOfCall('edit', { filePath: '/repo/openspec/changes/alpha/tasks.md' }, 100)?.change, 'alpha')
    assert.ok(extensionForSkill('openspec-propose')?.includes('INTENT.md'))
  })

  it('enforces max 5 tabs, <leader> chords, integrated worktrees in Git, and Spec sub-tabs', () => {
    assert.equal(TABS.length, 5)
    assert.equal(SPEC_SUBS.length, 4)
    assert.equal(ENTER_CHORD, '<leader>0')
    assert.equal(WORKBENCH_CHORD, '<leader>w')
    assert.equal(SIDEBAR_CHORD, '<leader>i')
    assert.equal(formatChord('<leader>w'), '^x w')
    assert.equal(TABS.every(t => t.short.length <= 3), true)

    const repo = {
      ...EMPTY_REPO,
      isRepo: true,
      branch: 'main',
      branches: ['feat/a'],
      stashes: 1,
      worktrees: [
        { path: '/repo', branch: 'main', isCurrent: true, isMain: true },
        { path: '/repo-wt', branch: 'feat/wt', isCurrent: false, isMain: false },
      ],
      changes: [{ path: 'a.ts', x: ' ', y: 'M', added: 2, removed: 1 }],
    }
    const gitKeys = rowKeysForTab({ ...EMPTY_VIEW, tab: 'git' }, repo)
    assert.ok(gitKeys.includes('br-switch:feat/a'))
    assert.ok(gitKeys.includes('br-merge:feat/a'))
    assert.ok(gitKeys.includes('br-ops:feat/a'))
    assert.ok(gitKeys.includes('br-del:feat/a'))
    assert.ok(gitKeys.includes('wt-new'))
    assert.ok(gitKeys.includes('wt-rm:/repo-wt'))
    assert.equal(cursorBranch({ tab: 'git', cursor: 'br-merge:feat/a' }), 'feat/a')
    assert.equal(cursorFile({ tab: 'git', dir: '', diffPath: '', cursor: 'tree:a.ts' }), 'a.ts')
    assert.equal(cursorUnstagedPath({ tab: 'git', cursor: 'tree:a.ts' }), 'a.ts')

    const ch = makeSpecChange({ name: 'alpha' })
    const sp = { ...EMPTY_SPEC_PROJECT, isProject: true, changes: [ch] }
    const specKeys = rowKeysForTab({ ...EMPTY_VIEW, tab: 'spec', specSub: 'detail' }, repo, sp, [ch], ch, false)
    assert.ok(specKeys.includes('spec-artifact:intent'))
    assert.deepEqual(filesOfArtifact(ch, 'specs'), ['specs/auth/spec.md'])
    assert.equal(sortSpecChanges([ch], { change: 'alpha', what: 'editando', at: 10 }, 20)[0]!.name, 'alpha')

    let rec = addReconcileFile({}, 'alpha', 'INTENT.md')
    rec = pruneReconcile(rec, new Set(['alpha']))
    assert.deepEqual(rec.alpha, ['INTENT.md'])
    rec = clearReconcileChange(rec, 'alpha')
    assert.equal(rec.alpha, undefined)

    const rows = gitKeys.map(key => ({ key }))
    assert.equal(resolveCursor(rows, '').key, gitKeys[0])
    assert.equal(stepCursor(rows, gitKeys[0]!, -1), gitKeys[gitKeys.length - 1])
    assert.equal(toggleEnds(rows, gitKeys[0]!), gitKeys[gitKeys.length - 1])
    assert.equal(switchTabState({ ...EMPTY_VIEW, filter: 'x' }, 'spec').filter, '')
  })

  it('formats project overview and ui-kit tokens/truncation', () => {
    const tone = resolveTone({ text: { accent: '#38bdf8' }, background: { raised: '#222233' } })
    assert.equal(tone.brand, '#38bdf8')
    assert.equal(tone.surface, '#222233')
    assert.equal(tone.git, DEFAULT_TONE.git)
    assert.equal(chip(modeLabel('ec-studio', 'code')).text, ' CODE · ec-studio ')
    assert.equal(tabLabel(1, 'Arq', true).bold, true)
    assert.equal(truncate('abcdefgh', 5), 'abcd…')
    assert.equal(truncatePath('src/pane/workbench.tsx', 18), '…/workbench.tsx')
    assert.equal(compactHomePath('/home/dev/app', 20, '/home/dev'), '~/app')
    assert.equal(age(1000, 1020 * 1000), 'agora')
    assert.equal(shortRemote('git@github.com:eusener/ec-studio.git'), 'eusener/ec-studio')

    const langs = languages('800 src/a.ts\n200 src/b.css\n')
    const text = summary({
      name: 'ec-studio',
      root: '/tmp/ec-studio',
      version: '1.0.0',
      isRepo: true,
      branch: 'main',
      isDetached: false,
      hasUpstream: true,
      ahead: 1,
      behind: 0,
      staged: 1,
      modified: 0,
      untracked: 0,
      conflicts: 0,
      stashes: 0,
      langs,
      stack: ['TypeScript'],
    })
    assert.ok(text.includes('ec-studio v1.0.0'))
  })
})
