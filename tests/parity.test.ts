// tests/parity.test.ts: a conferência de paridade com o ec-studio do Claude Code, contra uma referência de mentira.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, it } from 'node:test'

import { acceptedIn, compare, ours, reference, requirementsIn } from '../scripts/check-parity.ts'

const top = mkdtempSync(join(tmpdir(), 'ec-parity-'))
after(() => rmSync(top, { recursive: true, force: true }))

/** Uma referência com o `tabs.ts` dado e um requisito. */
const theirs = (tabs: string, name = 'a') => {
  const root = join(top, name)
  mkdirSync(join(root, 'mods/ec-studio/hooks'), { recursive: true })
  mkdirSync(join(root, 'openspec/specs/git-workflow'), { recursive: true })
  writeFileSync(join(root, 'mods/ec-studio/hooks/tabs.ts'), `import type { Tab } from '../types'\ntype KeyDef = { readonly key: string }\n${tabs}`)
  writeFileSync(join(root, 'openspec/specs/git-workflow/spec.md'), '# git\n\n### Requirement: Commit\nSHALL.\n\n### Requirement: Push\nSHALL.\n')

  return root
}
const TABS = `export const CHORDS: Record<string, string> = { 'ctrl+x 1': 'a' }
export const COMMON_KEYS: readonly KeyDef[] = [{ key: 'j' }, { key: '1' }]
export const TAB_KEYS: Record<Tab | 'issues', readonly KeyDef[]> = { git: [{ key: 'c' }, { key: 'K' }], issues: [{ key: 'e' }, { key: 'l' }] }
`
const mine = () => ({ keys: ours(), requirements: new Set(['git-workflow/Commit']) })

describe('check-parity', () => {
  it('lista a tecla e o requisito que faltam, e aceita os da tabela com motivo', async () => {
    const ref = await reference(theirs(TABS))
    const report = compare(ref, mine(), new Map())
    assert.deepEqual(report.missing, ['tecla prompt:ctrl+x 1', 'tecla git:K', 'requisito git-workflow/Push'])
    assert.deepEqual(report.problems, [])
    assert.match(report.counts[0] ?? '', /referência: 7 teclas, 2 requisitos/)
    const { accepted, problems } = acceptedIn('| tipo | nome | motivo |\n| --- | --- | --- |\n| tecla | `git:K` | não faz sentido aqui |\n| requisito | `git-workflow/Push` |  |\n| tecla | `prompt:ctrl+x 1` | outro atalho |\n')
    assert.deepEqual(problems, ['docs/diferencas.md: requisito git-workflow/Push sem motivo'])
    assert.deepEqual(compare(ref, mine(), accepted).missing, ['requisito git-workflow/Push'])
  })
  it('acusa uma diferença aceita que deixou de existir', async () => {
    const report = compare(await reference(theirs(TABS, 'b')), mine(), new Map([['tecla git:c', 'velha']]))
    assert.deepEqual(report.problems, ['docs/diferencas.md: tecla git:c não é mais uma diferença'])
  })
  it('uma fonte vazia é erro, não "sem pendências"', async () => {
    const empty = await reference(theirs('export const CHORDS = {}\nexport const COMMON_KEYS = []\nexport const TAB_KEYS = {}\n', 'c'))
    const report = compare({ ...empty, requirements: new Set() }, mine(), new Map())
    assert.deepEqual(report.missing, [])
    assert.deepEqual(report.problems, ['referência: nenhum requisito lido', 'referência: nenhuma tecla lida em prompt', 'referência: nenhuma tecla lida em comum', 'referência: só 2 áreas de teclas lidas'])
  })
  it('sem a referência, explica onde ela deveria estar', async () => {
    await assert.rejects(reference(join(top, 'nada')), /não achei .*tabs\.ts: diga onde está o ec-studio do Claude Code/)
    const ran = (() => {
      try {
        return execFileSync(process.execPath, ['scripts/check-parity.ts', join(top, 'nada')], { encoding: 'utf8', stdio: 'pipe' })
      } catch (error) {
        return String((error as { stderr: string }).stderr)
      }
    })()
    assert.match(ran, /✘ não achei/)
  })
  it('as teclas daqui seguem o mapa: o e lê a issue, e as Issues não herdam as da aba Specs', () => {
    const issues = ours().get('issues') ?? new Set()
    assert.ok(issues.has('e') && issues.has('m') && issues.has('i'))
    assert.ok(!issues.has('s') && !issues.has('z'))
  })
  it('conta os requisitos que uma change ativa acrescenta', () => {
    const root = theirs(TABS, 'd')
    mkdirSync(join(root, 'openspec/changes/nova/specs/git-workflow'), { recursive: true })
    writeFileSync(join(root, 'openspec/changes/nova/specs/git-workflow/spec.md'), '## ADDED Requirements\n\n### Requirement: Rebase\nSHALL.\n\n## REMOVED Requirements\n\n### Requirement: Velho\n')
    assert.deepEqual([...requirementsIn(root)], ['git-workflow/Commit', 'git-workflow/Push'])
    assert.deepEqual([...requirementsIn(root, true)], ['git-workflow/Commit', 'git-workflow/Push', 'git-workflow/Rebase'])
  })
})
