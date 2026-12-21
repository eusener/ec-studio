// tests/spec-base.ts: changes de mentira, a atividade do agente e programas no lugar dos de verdade.
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { later } from './base.ts'
import { dirs, git, put } from './harness.tsx'
import type { Studio } from './harness.tsx'

export type ChangeFiles = Partial<Record<'intent' | 'proposal' | 'design' | 'tasks' | 'review', string>> & {
  /** Linhas a mais no frontmatter do INTENT.md. */
  head?: string
  specs?: Record<string, string>
  /** O INTENT.md não existe. */
  bare?: boolean
}
export const SPEC = '## ADDED Requirements\n\n### Requirement: Um\nO sistema SHALL fazer.\n\n#### Scenario: Caso\n- **WHEN** algo\n- **THEN** outro\n'
export const TASKS = '## 1. Base\n\n- [x] 1.1 Um\n- [ ] 1.2 Dois\n'

export const changeFiles = (name: string, one: ChangeFiles = {}): Record<string, string> => {
  const at = (file: string) => `openspec/changes/${name}/${file}`
  const made: Record<string, string> = {
    'openspec/config.yaml': 'schema: spec-driven\n',
    [at('.openspec.yaml')]: 'schema: spec-driven\ncreated: 2026-01-01\n',
  }
  if (one.bare !== true) made[at('INTENT.md')] = `---\nchange: ${name}\n${one.head ?? 'depends_on: []'}\n---\n# Intent: ${name}\n\n## Objetivo\n\n${one.intent ?? `Objetivo de ${name}.`}\n`
  if (one.proposal !== undefined) made[at('proposal.md')] = one.proposal
  if (one.design !== undefined) made[at('design.md')] = one.design
  if (one.tasks !== undefined) made[at('tasks.md')] = one.tasks
  if (one.review !== undefined) made[at('REVIEW.md')] = one.review
  for (const [capability, text] of Object.entries(one.specs ?? {})) made[at(`specs/${capability}/spec.md`)] = text

  return made
}
export const FULL: ChangeFiles = { proposal: '# Proposta\n\nTexto **forte**.\n', design: '# Design\n', tasks: TASKS, specs: { accounts: SPEC }, review: '- [x] Respondida\n' }

/** Um repositório com estas changes, já com commit. */
export const withChanges = (changes: Record<string, ChangeFiles>) => (dir: string): void => {
  put(dir, { 'openspec/config.yaml': 'schema: spec-driven\n', 'openspec/changes/.gitkeep': '' })
  for (const [name, one] of Object.entries(changes)) put(dir, changeFiles(name, one))
  git(dir, 'add', '-A')
  git(dir, 'commit', '-qm', 'specs')
}

/** O que a parte servidor grava quando o agente mexe numa change. */
export const activity = (change: string, what: string, ago = 0, session = 's1'): void => {
  const dir = join(dirs.runtime, 'opencode-ec-studio', session)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'activity.json'), JSON.stringify({ change, what, at: Date.now() - ago }))
  later(() => rmSync(join(dir, 'activity.json'), { force: true }))
}

/** Põe programas de mentira na frente do PATH; com `only`, só eles e os dados. */
export const programs = (scripts: Record<string, string>, only = false): string => {
  const dir = mkdtempSync(join(tmpdir(), 'ec-bin-'))
  const was = process.env.PATH
  for (const [name, script] of Object.entries(scripts)) {
    writeFileSync(join(dir, name), `#!/bin/sh\n${script}\n`)
    chmodSync(join(dir, name), 0o755)
  }
  process.env.PATH = only ? dir : `${dir}:${was}`
  later(() => {
    process.env.PATH = was
    rmSync(dir, { recursive: true, force: true })
  })

  return dir
}

/** Vai à aba Specs e espera as changes. */
export const specs = async (s: Studio, ready: RegExp = /❯ [^\n]*\S/): Promise<string> => {
  await s.key('4')
  await s.until(/Changes\s+Detalhe/)

  return s.until(ready)
}
