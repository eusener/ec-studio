// Cenários de file-browser e diff-review.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'

import { createCore } from '../../src/core.ts'
import { createHelix } from '../../src/helix.ts'
import { createUi } from '../../src/pane/ui.ts'
import { conflicted, docked, workbench } from '../base.ts'
import { git, put } from '../harness.tsx'
import { fakeHost } from '../host-fake.ts'
import type { FakeOptions } from '../host-fake.ts'

const helix = (opts: FakeOptions = {}) => {
  const fake = fakeHost(opts)

  return { ...fake, open: createHelix(createCore(fake.host, createUi(fake.host, { tab: 'files' }), () => false)) }
}

describe('file-browser', () => {
  it('file-browser · Subir na raiz', async () => {
    const { s } = await docked({ files: { 'src/fundo/a.ts': 'x\n', 'b.ts': 'x\n' } })
    const before = await s.frame()
    await s.key('h')
    assert.equal(await s.frame(), before)
    await s.goTo(/src/)
    await s.key('l')
    await s.until(/fundo/)
    await s.key('h')
    await s.until(/❯ .*src/)
  })
  it('file-browser · Arquivo em conflito', async () => {
    const { s } = await docked({ files: { 'src/a.ts': 'x\n' }, prepare: conflicted('src/a.ts') })
    await s.until(/src\s+!/)
    await s.goTo(/src/)
    await s.key('l')
    await s.until(/a\.ts\s+!/)
    assert.equal(await s.colorOf('!'), '#f87171')
  })
  it('mostra um badge por estado, e a pasta fica com o mais grave', async () => {
    const { s } = await docked({
      files: { 'mod.ts': 'x\n', 'stage.ts': 'x\n', '.gitignore': 'fora.log\n', 'pasta/some.ts': 'x\n', 'pasta/muda.ts': 'x\n' },
      prepare: dir => {
        put(dir, { 'mod.ts': 'y\n', 'stage.ts': 'y\n', 'novo.ts': 'x\n', 'fora.log': 'x\n', 'pasta/muda.ts': 'y\n' })
        git(dir, 'add', 'stage.ts')
        git(dir, 'rm', '-q', 'pasta/some.ts')
      },
    })
    const frame = await s.until(/pasta\s+D/)
    for (const [name, badge] of [['mod.ts', 'M'], ['stage.ts', 'S'], ['novo.ts', 'N'], ['fora.log', 'I']]) assert.match(frame, new RegExp(`${name}\\s+${badge}`))
  })
  it('file-browser · Filtrar por extensão', async () => {
    const { s } = await docked({ files: { 'README.md': 'x\n', 'index.ts': 'x\n' } })
    await s.key('f')
    await s.until(/Enter confirma/)
    await s.type('MD')
    await s.key('return')
    assert.doesNotMatch(await s.until(/filtro: MD ×/), /index\.ts/)
    await s.click('×')
    await s.until(/index\.ts/)
  })
  it('file-browser · Arquivo binário', async () => {
    const { s } = await workbench({ prepare: dir => writeFileSync(join(dir, 'foto.png'), Buffer.from([0x89, 0x50, 0, 0, 1, 2])) })
    await s.goTo(/foto\.png/)
    const frame = await s.until(/bin[áa]rio/)
    assert.match(frame, /6 B/)
  })
  it('um arquivo acima de 1 MiB mostra só o tamanho, e um de texto vem numerado', async () => {
    const { s, dir } = await docked({ files: { 'a.ts': 'primeira\nsegunda\n' }, prepare: one => put(one, { 'grande.txt': 'x'.repeat(1024 * 1024 + 1) }) })
    await s.goTo(/a\.ts/)
    await s.key('l')
    await s.until(/1 primeira[^]*2 segunda/)
    put(dir, { 'a.ts': 'mudou\n' })
    await s.key('r')
    await s.until(/1 mudou/)
    await s.key('h')
    await s.goTo(/grande/)
    await s.key('l')
    const frame = await s.until(/1[.,]0 MiB|1 MiB/)
    assert.doesNotMatch(frame, /xxxx/)
  })
  it('file-browser · Fora do herdr', async () => {
    const { open, spawned, toasts, tick } = helix()
    await open('/app', 'src/a.ts')
    assert.deepEqual(spawned[0]?.argv, ['xdg-terminal-exec', 'hx', '/app/src/a.ts'])
    await open('/app', 'src/a.ts')
    assert.equal(spawned.length, 1)
    assert.match(toasts[0] ?? '', /já está aberto/)
    spawned[0]?.exit()
    await tick(1)
    await open('/app', 'src/a.ts')
    assert.equal(spawned.length, 2)
  })
  it('dentro do herdr, abre num pane em zoom e percebe quando ele fecha', async () => {
    let alive = true
    let closed = 0
    const { open, ran, spawned, tick } = helix({
      env: { HERDR_PANE_ID: 'p1' },
      run: argv => (argv[2] === 'split' ? { stdout: '{"pane_id":"p2"}' } : argv[2] === 'get' && !alive ? { exitCode: 1 } : undefined),
    })
    await open('/app', "it's.ts", async () => void closed++)
    assert.equal(spawned.length, 0)
    assert.deepEqual(ran.find(argv => argv[2] === 'zoom'), ['herdr', 'pane', 'zoom', 'p2', '--on'])
    assert.match(ran.find(argv => argv[2] === 'run')?.[4] ?? '', /^hx '.*'; exit$/)
    await tick(3000)
    assert.equal(closed, 0)
    alive = false
    await tick(3000)
    assert.equal(closed, 1)
  })
  it('sem hx, diz que o Helix não foi encontrado', async () => {
    const { open, toasts, spawned } = helix({ run: () => ({ exitCode: -1 }) })
    await open('/app', 'a.ts')
    assert.match(toasts[0] ?? '', /Helix não encontrado/)
    assert.equal(spawned.length, 0)
  })
  it('file-browser · Referência no prompt', async () => {
    const { s } = await docked({ files: { 'src/git.ts': 'x\n' } })
    await s.goTo(/src/)
    await s.key('l')
    await s.goTo(/git\.ts/)
    await s.key('@')
    await s.until(() => s.prompt.text === '@src/git.ts ')
    assert.equal(s.focused(), false)
    assert.deepEqual(s.sent, [])
  })
})

describe('diff-review', () => {
  it('diff-review · Dois arquivos modificados', async () => {
    const { s, dir } = await docked({
      files: { 'a.ts': 'um\ndois\n', 'b.ts': 'x\n' },
      prepare: at => put(at, { 'a.ts': 'um\ntres\nquatro\ncinco\n', 'b.ts': 'y\n', 'novo.ts': '1\n2\n' }),
    })
    await s.key('2')
    await s.until(/a\.ts\s+\+3 -1/)
    await s.until(/novo\.ts\s+\+2/)
    await s.key('3')
    git(dir, 'checkout', '-q', '.')
    git(dir, 'clean', '-fdq')
    await s.key('r')
    await s.until(/árvore limpa/)
    await s.key('2')
    await s.until(/diffs?/i)
  })
  it('diff-review · Diff no Workbench', async () => {
    const { s } = await workbench({ files: { 'a.ts': 'x\n', 'b.ts': 'x\n' }, prepare: dir => put(dir, { 'a.ts': 'novo a\n', 'b.ts': 'novo b\n' }) })
    await s.key('2')
    await s.goTo(/.*a\.ts/)
    await s.until(/\+novo a/)
    assert.equal(await s.colorOf('+novo a'), '#4ade80')
    assert.equal(await s.colorOf('-x'), '#f87171')
    await s.key('j')
    assert.doesNotMatch(await s.until(/\+novo b/), /novo a/)
  })
  it('na doca, o diff toma o lugar da lista, e h volta', async () => {
    const { s, dir } = await docked({ files: { 'a.ts': 'x\n', 'b.ts': 'x\n' }, prepare: one => put(one, { 'a.ts': 'novo a\n', 'b.ts': 'novo b\n' }) })
    await s.key('2')
    await s.goTo(/.*b\.ts/)
    await s.key('l')
    assert.doesNotMatch(await s.until(/\+novo b/), /a\.ts/)
    put(dir, { 'b.ts': 'outro b\n' })
    await s.key('r')
    await s.until(/\+outro b/)
    await s.key('h')
    await s.until(/❯ .*b\.ts/)
  })
  it('diff-review · Filtrar por pasta', async () => {
    const { s } = await docked({ files: { 'tests/a.ts': 'x\n', 'src/b.ts': 'x\n' }, prepare: dir => put(dir, { 'tests/a.ts': 'y\n', 'src/b.ts': 'y\n' }) })
    await s.key('2')
    await s.until(/src\/b\.ts/)
    await s.key('f')
    await s.until(/Enter confirma/)
    await s.type('tests/')
    await s.key('return')
    assert.doesNotMatch(await s.until(/filtro: tests\//), /src\/b\.ts/)
  })
  it('diff-review · Revisar com o agente', async () => {
    const { s } = await docked({ files: { 'src/a.ts': 'x\n' }, prepare: dir => put(dir, { 'src/a.ts': 'y\n' }) })
    await s.key('2')
    await s.goTo(/.*src\/a\.ts/)
    await s.key('l')
    await s.until(/\+y/)
    await s.key('y')
    await s.until(() => s.prompt.text.includes('revis') || s.prompt.text.includes('Revise'))
    assert.match(s.prompt.text, /@src\/a\.ts /)
    assert.equal(s.focused(), false)
  })
})
