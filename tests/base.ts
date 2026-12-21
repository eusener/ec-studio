// tests/base.ts: abre o plugin simulado num repositório e o fecha ao fim de cada teste.
import { afterEach } from 'node:test'

import { git, makeRepo, put, start } from './harness.tsx'
import type { StartOptions, Studio } from './harness.tsx'

let undo: (() => unknown)[] = []
afterEach(async () => {
  for (const one of undo.reverse()) await one()
  undo = []
})
export const later = (one: () => unknown): void => void undo.push(one)

export type Given = Partial<StartOptions> & { files?: Record<string, string>; prepare?: (dir: string) => void }

/** Só liga o plugin: o painel fica como o OpenCode o deixar. */
export const boot = async ({ files, prepare, ...more }: Given = {}): Promise<{ s: Studio; dir: string }> => {
  const repo = makeRepo(files)
  prepare?.(repo.dir)
  const s = await start({ dir: repo.dir, terminal: 120, ...more })
  undo.push(repo.remove, s.stop)

  return { s, dir: repo.dir }
}

/** Com o painel aberto ao lado da conversa, em CODE. */
export const docked = async (given: Given = {}): Promise<{ s: Studio; dir: string }> => {
  const made = await boot(given)
  await made.s.key('<leader>j')
  await made.s.until(/CODE/)
  await made.s.until(/❯|git init/)

  return made
}

/** Com o Workbench aberto. */
export const workbench = async (given: Given = {}): Promise<{ s: Studio; dir: string }> => {
  const made = await boot({ terminal: 150, height: 60, ...given })
  await made.s.slash('ec-workbench')
  await made.s.until(/CODE/)
  await made.s.until(/❯|nenhum |sem |limpa/)

  return made
}

export const CHANGE = {
  'openspec/config.yaml': 'schema: spec-driven\n',
  'openspec/changes/add-export/.openspec.yaml': 'schema: spec-driven\ncreated: 2026-01-01\n',
  'openspec/changes/add-export/INTENT.md': '---\nchange: add-export\ndepends_on: []\n---\n# Intent: Exportar\n\n## Objetivo\n\nExportar os dados.\n',
  'openspec/changes/add-export/proposal.md': '# Proposal\n\nTexto da proposta.\n',
  'openspec/changes/add-export/tasks.md': '## 1. Base\n\n- [x] 1.1 Um\n- [ ] 1.2 Dois\n',
}
/** Põe uma change no repositório, já com commit. */
export const withChange = (dir: string): void => {
  put(dir, CHANGE)
  git(dir, 'add', '-A')
  git(dir, 'commit', '-qm', 'specs')
}
/** Deixa o merge de `outra` parado num conflito em `path`. */
export const conflicted = (path = 'a.ts') => (dir: string): void => {
  git(dir, 'switch', '-qc', 'outra')
  put(dir, { [path]: 'deles\n' })
  git(dir, 'commit', '-qam', 'deles')
  git(dir, 'switch', '-q', 'main')
  put(dir, { [path]: 'nosso\n' })
  git(dir, 'commit', '-qam', 'nosso')
  try {
    git(dir, 'merge', 'outra')
  } catch {
    // O conflito é o que o teste quer.
  }
}
