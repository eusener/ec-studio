// tests/behavior.test.tsx: o que as ações das abas fazem no repositório, dirigidas por teclas.
// Escritos contra a versão 1.0.0, antes da divisão do tui.tsx, e mantidos depois dela; só as teclas,
// os campos no lugar das janelas e os textos mudaram.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, it } from 'node:test'

import { git, makeRepo, put, start } from './harness.tsx'
import type { Studio } from './harness.tsx'

let undo: (() => unknown)[] = []
afterEach(async () => {
  for (const one of undo.reverse()) await one()
  undo = []
})

const open = async (files?: Record<string, string>, prepare?: (dir: string) => void, extra = {}): Promise<{ s: Studio; dir: string }> => {
  const repo = makeRepo(files)
  prepare?.(repo.dir)
  const s = await start({ dir: repo.dir, terminal: 150, height: 80, ...extra })
  undo.push(repo.remove, s.stop)
  await s.slash('ec-workbench')
  await s.until(/main/)

  return { s, dir: repo.dir }
}

/** Abre um campo, troca o texto dele e confirma. */
const answer = async (s: Studio, press: string, text: string) => {
  await s.key(press)
  await s.until(/Enter confirma/)
  await s.type(text)
  await s.key('return')
}

describe('Arquivos e Diffs', () => {
  it('entra na pasta, sobe e filtra', async () => {
    const { s } = await open({ 'src/a.ts': 'um\n', 'README.md': 'x\n', 'index.ts': 'y\n' })
    await s.key('1')
    await s.until(/README\.md/)
    await s.goTo(/src/)
    await s.key('l')
    await s.until(/a\.ts/)
    await s.key('h')
    await s.until(/README\.md/)
    await answer(s, 'f', 'md')
    const now = await s.until(() => s.frame().then(text => text.includes('README.md') && !text.includes('index.ts')))
    assert.match(now, /filtro: md/)
  })

  it('mostra o diff do arquivo do cursor', async () => {
    const { s } = await open(undefined, dir => put(dir, { 'a.ts': 'dois\n' }))
    await s.key('2')
    const now = await s.until(/\+dois/)
    assert.match(now, /-um/)
  })
})

describe('Git', () => {
  it('põe em stage, tira, e faz o commit com a mensagem digitada', async () => {
    const { s, dir } = await open(undefined, dir => put(dir, { 'a.ts': 'dois\n', 'novo.ts': 'n\n' }))
    await s.key('3')
    await s.until(/novo\.ts/)
    await s.key('a')
    await s.until(() => git(dir, 'diff', '--cached', '--name-only') === 'a.ts\nnovo.ts')
    await s.until(/Em stage\s+2/)
    await s.key('u')
    await s.until(() => git(dir, 'diff', '--cached', '--name-only') === '')
    await s.until(/Em stage\s+0/)
    await s.goTo(/M a\.ts/)
    await s.key('l')
    await s.until(() => git(dir, 'diff', '--cached', '--name-only') === 'a.ts')
    await s.until(/Em stage\s+1/)
    await answer(s, 'i', 'feat: troca a')
    await s.until(/feat: troca a/)
    await s.key('c')
    await s.until(() => git(dir, 'log', '-1', '--format=%s') === 'feat: troca a')
  })

  it('descarta só no segundo toque', async () => {
    const { s, dir } = await open(undefined, dir => put(dir, { 'a.ts': 'dois\n' }))
    await s.key('3')
    await s.until(/a\.ts/)
    await s.goTo(/M a\.ts/)
    await s.key('x')
    await s.until(/descartar\?/)
    assert.equal(git(dir, 'diff', '--name-only'), 'a.ts')
    await s.key('x')
    await s.until(() => git(dir, 'diff', '--name-only') === '')
  })

  it('cria branch, volta, mescla com dois toques e deleta com dois toques', async () => {
    const { s, dir } = await open()
    await s.key('3')
    await s.until(/Branches/)
    await answer(s, 'n', 'feat/x')
    await s.until(() => git(dir, 'branch', '--show-current') === 'feat/x')
    git(dir, 'commit', '-qm', 'da branch', '--allow-empty')
    git(dir, 'switch', '-q', 'main')
    await s.key('r')
    await s.until(/feat\/x/)
    await s.goTo(/merge/)
    await s.key('l')
    await s.until(/merge\?/)
    assert.equal(git(dir, 'log', '-1', '--format=%s'), 'inicial')
    await s.key('l')
    await s.until(() => git(dir, 'log', '-1', '--format=%s') === 'da branch')
    await s.goTo(/deletar/)
    await s.key('d')
    await s.pause(50)
    assert.match(git(dir, 'branch'), /feat\/x/)
    await s.key('d')
    await s.until(() => !git(dir, 'branch').includes('feat/x'))
  })

  it('guarda e restaura o stash, e cria uma worktree', async () => {
    const { s, dir } = await open(undefined, dir => put(dir, { 'a.ts': 'dois\n' }))
    await s.key('3')
    await s.until(/a\.ts/)
    await s.key('w')
    await s.until(() => git(dir, 'stash', 'list') !== '' && git(dir, 'status', '--porcelain') === '')
    await s.until(/árvore limpa/)
    await s.until(/restaurar \(1\)/)
    await s.key('w')
    await s.until(() => git(dir, 'stash', 'list') === '' && git(dir, 'status', '--porcelain') === ' M a.ts')
    await s.goTo(/nova worktree/)
    await answer(s, 'l', 'feat/wt')
    await s.until(() => existsSync(join(dir, '../app-feat-wt/a.ts')))
  })

  it('resolve um conflito pelo nosso lado, continua, e aborta com dois toques', async () => {
    const conflict = (dir: string) => {
      git(dir, 'switch', '-qc', 'outra')
      put(dir, { 'a.ts': 'deles\n' })
      git(dir, 'commit', '-qam', 'deles')
      git(dir, 'switch', '-q', 'main')
      put(dir, { 'a.ts': 'nosso\n' })
      git(dir, 'commit', '-qam', 'nosso')
      try {
        git(dir, 'merge', 'outra')
      } catch {
        // O conflito é o que o teste quer.
      }
    }
    const { s, dir } = await open(undefined, conflict)
    await s.key('3')
    await s.until(/continuar/)
    await s.goTo(/nosso/)
    await s.key('l')
    await s.until(/nosso\?/)
    await s.key('l')
    await s.until(() => git(dir, 'diff', '--name-only', '--diff-filter=U') === '')
    await s.until(/pronto/)
    await s.key('z')
    await s.until(/abortar\?/)
    assert.equal(existsSync(join(dir, '.git/MERGE_HEAD')), true)
    await s.key('j')
    await s.key('o')
    await s.until(() => !existsSync(join(dir, '.git/MERGE_HEAD')))
    assert.equal(git(dir, 'show', 'HEAD:a.ts'), 'nosso')
  })
})

describe('Specs', () => {
  const change = (dir: string) => {
    put(dir, {
      'openspec/config.yaml': 'schema: spec-driven\n',
      'openspec/changes/add-export/.openspec.yaml': 'schema: spec-driven\ncreated: 2026-01-01\n',
      'openspec/changes/add-export/INTENT.md': '---\nchange: add-export\ndepends_on: []\n---\n# Intent: Exportar\n\n## Objetivo\n\nExportar os dados.\n',
      'openspec/changes/add-export/proposal.md': '# Proposal\n\nTexto da proposta.\n',
      'openspec/changes/add-export/tasks.md': '## 1. Base\n\n- [x] 1.1 Um\n- [ ] 1.2 Dois\n',
    })
    git(dir, 'add', '-A')
    git(dir, 'commit', '-qm', 'specs')
  }

  it('executa e revisa pela sessão, arquiva só no segundo toque e cria a branch', async () => {
    const { s, dir } = await open(undefined, change)
    await s.key('4')
    await s.until(/add-export/)
    await s.until(/1\/2/)
    await s.key('x')
    await s.until(() => s.sent.some(one => one.text.includes('openspec-apply-change') && one.text.includes('"add-export"')))
    await s.slash('ec-workbench')
    await s.until(/add-export/)
    await s.key('v')
    await s.until(() => s.sent.some(one => one.text.includes('ec-spec-review')))
    await s.slash('ec-workbench')
    await s.until(/add-export/)
    await s.key('z')
    await s.until(/arquivar\?/)
    assert.equal(s.sent.some(one => one.text.includes('openspec-archive-change')), false)
    await s.key('z')
    await s.until(() => s.sent.some(one => one.text.includes('openspec-archive-change')))
    await s.slash('ec-workbench')
    await s.until(/add-export/)
    await s.key('b')
    await s.until(/Enter confirma/)
    await s.key('return')
    await s.until(() => git(dir, 'branch', '--show-current') === 'feat/add-export')
  })
})
