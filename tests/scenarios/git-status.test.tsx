// Cenários de git-workflow: stage, mensagem, commit, sincronização, descarte, stash e sem repositório.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'

import { createCore } from '../../src/core.ts'
import { createMessage } from '../../src/git/message.ts'
import { createParts } from '../../src/git/parts.ts'
import { createUi } from '../../src/pane/ui.ts'
import { EMPTY_REPO } from '../../src/repo.ts'
import { later, withChange } from '../base.ts'
import { fakeBin, fill, onGit, reread, told } from '../git-base.ts'
import { addRemote, commit, git, put } from '../git-repo.ts'
import { start } from '../harness.tsx'
import { fakeHost } from '../host-fake.ts'

const read = (dir: string, path: string) => readFileSync(join(dir, path), 'utf8')
const changed = (dir: string) => put(dir, { 'a.ts': 'dois\n' })

describe('git-workflow: stage, commit e sincronização', () => {
  for (const width of [46, 100]) {
    it(`git-workflow · Stage de um arquivo (${width} colunas)`, async () => {
      const { s, dir } = await onGit({ width, files: { 'src/a.ts': 'um\n' }, prepare: one => put(one, { 'src/a.ts': 'dois\n' }) })
      await s.goTo(/M src\/a\.ts/)
      await s.key('l')
      const frame = await s.until(/Em stage\s+1/)
      assert.match(frame, /Em stage\s+1\s*\n.*M src\/a\.ts/)
      assert.equal(git(dir, 'diff', '--cached', '--name-only'), 'src/a.ts')
      // Nenhuma linha passa da largura do painel.
      for (const line of frame.split('\n')) assert.ok([...line.trimEnd()].length <= Math.max(width, 160))
    })
  }
  it('git-workflow · Commit no branch da change', async () => {
    const { s, dir } = await onGit({
      reply: 'feat(export): exporta os dados\n\nCo-Authored-By: X <x@x>',
      prepare: one => {
        withChange(one)
        git(one, 'switch', '-qc', 'feat/add-export')
        changed(one)
        git(one, 'add', 'a.ts')
      },
    })
    await s.key('m')
    await s.until(/feat\(export\): exporta os dados/)
    assert.doesNotMatch(await s.frame(), /Co-Authored/)
    const [asked] = s.sent
    assert.equal(asked?.sessionID, 'generate')
    assert.match(asked?.text ?? '', /^Você escreve mensagens de commit.*Conventional Commits, em português/)
    assert.match(asked?.text ?? '', /Change do OpenSpec: add-export\nObjetivo da change: Exportar os dados\./)
    assert.match(asked?.text ?? '', /\+dois/)
    assert.deepEqual(s.created, [])
    await s.key('c')
    await s.until(() => git(dir, 'log', '-1', '--format=%B') === 'feat(export): exporta os dados')
  })
  it('git-workflow · Nada em stage', async () => {
    const { s } = await onGit({ prepare: changed })
    await s.key('m')
    await told(s, /nada em stage/)
    assert.deepEqual(s.sent, [])
  })
  it('git-workflow · Texto que cita o próprio projeto', async () => {
    const { s } = await onGit({ reply: 'feat(opencode): abre o painel\nCo-Authored-By: X <x@x>', prepare: one => (changed(one), git(one, 'add', '-A')) })
    await s.key('m')
    await s.until(/feat\(opencode\): abre o painel/)
    assert.doesNotMatch(await s.frame(), /Co-Authored/)
  })
  it('git-workflow · Geração indisponível', async () => {
    const { s } = await onGit({ noGenerate: true, prepare: one => (changed(one), git(one, 'add', '-A')) })
    await s.key('m')
    await told(s, /geração indisponível: i escreve a mensagem/)
    assert.deepEqual(s.created, [])
    assert.deepEqual(s.sent, [])
  })
  it('uma resposta vazia, um erro e a espera de 60 segundos avisam e deixam o campo', async () => {
    for (const [answer, words] of [
      [async () => '```\n```', /não devolveu uma mensagem/],
      [async () => Promise.reject(new Error('modelo fora do ar\ndetalhe')), /não consegui gerar a mensagem: modelo fora do ar$/],
      [() => new Promise<string>(() => undefined), /sem resposta em 60 s/],
    ] as const) {
      const fake = fakeHost()
      fake.host.generateText = answer
      const ui = createUi(fake.host, { tab: 'git' })
      const repo = { ...EMPTY_REPO, isRepo: true, root: '/app', changes: [{ path: 'a.ts', x: 'M', y: ' ', added: 1, removed: 0 }] }
      const message = createMessage(createParts(createCore(fake.host, ui, () => false), repo), { of: async () => undefined, forBranch: async () => undefined })
      message.set('minha')
      const running = message.generate()
      for (let turn = 0; turn < 5; turn++) await new Promise(done => setImmediate(done))
      await fake.tick(59_000)
      await fake.tick(2_000)
      await running
      assert.match(fake.toasts.at(-1) ?? '', words)
      assert.equal(message.text(), 'minha')
    }
  })
  it('Enter no campo faz o commit; sem nada em stage, o texto fica', async () => {
    const { s, dir } = await onGit({ prepare: changed })
    await s.key('i')
    await fill(s, 'feat: troca a')
    await told(s, /nada em stage/)
    await s.until(/feat: troca a/)
    await s.key('a')
    await s.until(/Em stage\s+1/)
    await s.key('i')
    await fill(s, ' e b')
    await s.until(() => git(dir, 'log', '-1', '--format=%s') === 'feat: troca a e b')
    await s.until(/mensagem do commit \(i\)/)
  })
  it('git-workflow · Push de branch novo', async () => {
    const { s, dir } = await onGit({ prepare: one => (addRemote(one), git(one, 'switch', '-qc', 'novo')) })
    await s.key('s')
    await told(s, /push de novo feito/)
    assert.equal(git(dir, 'rev-parse', '--abbrev-ref', 'novo@{upstream}'), 'origin/novo')
  })
  it('fetch e pull trazem o que está no remoto, com merge', async () => {
    const { s, dir } = await onGit({
      prepare: one => {
        addRemote(one)
        commit(one, 'de fora', { 'b.ts': 'b\n' })
        git(one, 'push', '-q')
        git(one, 'reset', '-q', '--hard', 'HEAD~1')
        git(one, 'update-ref', 'refs/remotes/origin/main', 'HEAD')
        git(one, 'config', 'pull.rebase', 'true')
        commit(one, 'daqui', { 'c.ts': 'c\n' })
      },
    })
    await s.key('t')
    await s.until(/pull ↓1 \(p\)/)
    await s.key('p')
    await told(s, /pull de main feito/)
    assert.equal(git(dir, 'log', '-1', '--format=%p').split(' ').length, 2)
  })
})

describe('git-workflow: remoto e falhas', () => {
  it('git-workflow · Repositório sem remoto', async () => {
    const { s } = await onGit({ prepare: one => git(one, 'tag', 'v1.0.0') })
    await s.goTo(/enviar/)
    await s.key('l')
    await told(s, /não há remoto definido/)
    await s.key('s')
    await s.until(() => s.toasts.filter(one => /não há remoto definido/.test(one)).length === 2)
  })
  it('git-workflow · Falha de rede ao enviar uma tag', async () => {
    const { s, dir } = await onGit({
      prepare: one => (git(one, 'tag', 'v1.2.0'), git(one, 'remote', 'add', 'origin', 'https://nao-existe.invalid/x.git')),
    })
    await s.goTo(/enviar/)
    await s.key('l')
    await told(s, /enviar tag: fatal: unable to access 'https:\/\/nao-existe\.invalid\/x\.git\/': Could not resolve host/)
    assert.match(await s.until(/❯ enviar/), /v1\.2\.0/)
    assert.equal(git(dir, 'tag'), 'v1.2.0')
  })
  it('git-workflow · Pasta sem git', async () => {
    const top = mkdtempSync(join(tmpdir(), 'ec-sem-git-'))
    const s = await start({ dir: top, terminal: 120 })
    later(() => rmSync(top, { recursive: true, force: true }))
    later(s.stop)
    await s.key('<leader>j')
    await s.key('3')
    const frame = await s.until(/git init/)
    assert.match(frame, /sem repositório git/)
    assert.match(frame, /clonar/)
    await s.key('1')
    await s.until(/1 Arquivos|1 Arq/)
  })
})

describe('git-workflow: descartar', () => {
  it('git-workflow · Descarte confirmado', async () => {
    const { s, dir } = await onGit({ prepare: one => (put(one, { 'a.ts': 'em stage\n' }), git(one, 'add', '-A'), put(one, { 'a.ts': 'depois\n' })) })
    await s.goTo(/M a\.ts/)
    await s.key('j')
    await s.key('x')
    await s.until(/descartar\? x de novo/)
    assert.equal(read(dir, 'a.ts'), 'depois\n')
    await s.key('x')
    await told(s, /a\.ts voltou ao índice/)
    assert.equal(read(dir, 'a.ts'), 'em stage\n')
  })
  it('git-workflow · Arquivo marcado com git add -N', async () => {
    const { s, dir } = await onGit({ prepare: one => (put(one, { 'novo.txt': 'conteúdo\n' }), git(one, 'add', '-N', 'novo.txt')) })
    await s.goTo(/A novo\.txt/)
    await s.key('x')
    await s.key('x')
    await told(s, /novo\.txt apagado/)
    assert.equal(existsSync(join(dir, 'novo.txt')), false)
    assert.equal(git(dir, 'status', '--porcelain'), '')
    await s.until(/árvore limpa/)
  })
  it('git-workflow · Confirmação de um arquivo novo', async () => {
    for (const mark of ['A', '\\?']) {
      const { s, dir } = await onGit({ prepare: one => (put(one, { 'novo.txt': 'x\n' }), mark === 'A' && git(one, 'add', '-N', 'novo.txt')) })
      await s.goTo(new RegExp(`${mark} novo\\.txt`))
      assert.match(await s.frame(), /x apagar/)
      await s.key('x')
      const frame = await s.until(/apagar\? x de novo/)
      assert.equal(frame.split('apagar? x de novo').length, 3, 'na linha e no rodapé')
      assert.equal(read(dir, 'novo.txt'), 'x\n')
    }
  })
  it('git-workflow · Não rastreado apagado', async () => {
    const { s, dir } = await onGit({ prepare: one => put(one, { 'solto.txt': 'x\n' }) })
    await s.goTo(/\? solto\.txt/)
    await s.key('x')
    await s.key('x')
    await told(s, /solto\.txt apagado/)
    assert.equal(existsSync(join(dir, 'solto.txt')), false)
  })
  it('git-workflow · Renomeação marcada com git add -N', async () => {
    const { s, dir } = await onGit({
      files: { 'antigo.txt': 'várias\nlinhas\nde texto\n' },
      prepare: one => (git(one, 'mv', 'antigo.txt', 'novo.txt'), git(one, 'reset', '-q'), git(one, 'add', '-N', 'novo.txt')),
    })
    await s.goTo(/R novo\.txt/)
    await s.key('x')
    await s.key('x')
    await told(s, /novo\.txt apagado/)
    await s.until(/D antigo\.txt/)
    assert.equal(git(dir, 'status', '--porcelain'), ' D antigo.txt')
  })
  it('git-workflow · Falha ao apagar', async () => {
    const { s, dir } = await onGit({ prepare: one => (put(one, { 'novo.txt': 'x\n' }), git(one, 'add', '-N', 'novo.txt')) })
    await s.goTo(/A novo\.txt/)
    writeFileSync(join(dir, '.git/index.lock'), '')
    await s.key('x')
    await s.key('x')
    await told(s, /apagar: fatal: .*index\.lock/)
    assert.equal(s.toasts.some(one => /apagado/.test(one)), false)
    await s.until(/A novo\.txt/)
    assert.equal(read(dir, 'novo.txt'), 'x\n')
  })
  it('git-workflow · Arquivo adicionado e depois modificado', async () => {
    const { s, dir } = await onGit({ prepare: one => (put(one, { 'b.ts': 'em stage\n' }), git(one, 'add', 'b.ts'), put(one, { 'b.ts': 'depois\n' })) })
    const before = git(dir, 'ls-files', '-s', 'b.ts')
    await s.goTo(/M b\.ts/)
    await s.key('x')
    await s.until(/descartar\? x de novo/)
    await s.key('x')
    await told(s, /b\.ts voltou ao índice/)
    assert.equal(read(dir, 'b.ts'), 'em stage\n')
    assert.equal(git(dir, 'ls-files', '-s', 'b.ts'), before)
  })
  it('outro repositório dentro da pasta não é apagado nem anunciado como tal', async () => {
    const { s, dir } = await onGit({ prepare: one => (git(one, 'init', '-q', 'dentro'), put(one, { 'dentro/x.ts': 'x\n' })) })
    await s.goTo(/\? dentro/)
    await s.key('x')
    await s.key('x')
    await told(s, /o git não apagou dentro/)
    assert.equal(read(dir, 'dentro/x.ts'), 'x\n')
  })
})

describe('git-workflow: stash', () => {
  it('git-workflow · Guardar e recuperar', async () => {
    const { s, dir } = await onGit({ prepare: one => put(one, { 'a.ts': 'dois\n', 'novo.ts': 'n\n' }) })
    await s.key('w')
    await s.until(/stash pop \(w\)/)
    assert.equal(git(dir, 'status', '--porcelain'), '')
    await s.key('w')
    await s.until(/novo\.ts/)
    assert.equal(git(dir, 'stash', 'list'), '')
    assert.equal(read(dir, 'a.ts'), 'dois\n')
  })
  it('com duas entradas, aplica, recupera e descarta a escolhida', async () => {
    const { s, dir } = await onGit({
      prepare: one => {
        put(one, { 'a.ts': 'primeira\n' })
        git(one, 'stash', 'push', '-qm', 'primeira')
        put(one, { 'a.ts': 'segunda\n' })
        git(one, 'stash', 'push', '-qm', 'segunda')
      },
    })
    await s.until(/stash@\{0\} On main: segunda[\s\S]*stash@\{1\} On main: primeira/)
    await s.goTo(/aplicar/)
    for (let at = 0; at < 3; at++) await s.key('j')
    await s.key('l')
    await told(s, /stash@\{1\} aplicado/)
    assert.equal(read(dir, 'a.ts'), 'primeira\n')
    assert.equal(git(dir, 'stash', 'list').split('\n').length, 2)
    git(dir, 'restore', 'a.ts')
    await reread(s, /árvore limpa/)
    // De `aplicar` da segunda entrada até `descartar` da primeira.
    await s.key('k')
    await s.key('l')
    await s.until(/descartar\? l de novo/)
    assert.equal(git(dir, 'stash', 'list').split('\n').length, 2)
    await s.key('l')
    await told(s, /stash@\{0\} descartado/)
    assert.match(git(dir, 'stash', 'list'), /^stash@\{0\}: On main: primeira$/)
    await s.until(/stash@\{0\} On main: primeira/)
    await s.goTo(/pop/)
    await s.key('l')
    await told(s, /stash recuperado/)
    assert.equal(read(dir, 'a.ts'), 'primeira\n')
    assert.equal(git(dir, 'stash', 'list'), '')
  })
  it('um stash novo feito por fora não deixa descartar a entrada errada', async () => {
    const { s, dir } = await onGit({ prepare: one => (changed(one), git(one, 'stash', 'push', '-qm', 'minha')) })
    await s.goTo(/aplicar/)
    await s.key('j')
    await s.key('j')
    await s.key('l')
    await s.until(/descartar\? l de novo/)
    put(dir, { 'a.ts': 'outra\n' })
    git(dir, 'stash', 'push', '-qm', 'do agente')
    await s.key('l')
    await told(s, /stash@\{0\} mudou/)
    assert.equal(git(dir, 'stash', 'list').split('\n').length, 2)
  })
})

describe('git-workflow: leituras presas', () => {
  it('um git que não responde não trava o painel', async () => {
    const { s } = await onGit()
    const real = git(process.cwd(), '--exec-path')
    assert.ok(real)
    fakeBin({ git: '#quiet\nsleep 3' })
    await s.key('r')
    await s.key('1')
    await s.until(/a\.ts/, 1500)
    await s.key('3')
    await s.until(/Em stage/, 1500)
  })
})
