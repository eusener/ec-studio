// tests/tests-tab.test.ts: a aba Testes com o relógio na mão do teste; a execução destacada; e a skill
// ec-studio-qualidade: a origem dos arquivos, o texto, e a troca de histórico com o Claude Code.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, globSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { describe, it } from 'node:test'

import { createRoot, createSignal } from 'solid-js'
import { createStore } from 'solid-js/store'

import { createAgent } from '../src/agent.ts'
import { createCore } from '../src/core.ts'
import { nodeSystem } from '../src/exec.ts'
import type { Ran } from '../src/exec.ts'
import type { Host } from '../src/host.ts'
import { createUi } from '../src/pane/ui.ts'
import { MAX_APPROVED, createApproval } from '../src/tests-tab/approval.ts'
import { SCRIPT } from '../src/tests-tab/script.ts'
import { POLL_MS, createTests } from '../src/tests-tab/state.ts'
import { argvText, durationText, ppText, rangesText, stampText } from '../src/tests-tab/words.ts'
import type { Repo } from '../src/types.ts'
import { later } from './base.ts'
import { makeRepo, put } from './git-repo.ts'
import { fakeHost } from './host-fake.ts'
import { ranIn, recordsOf, script, withPest } from './tests-base.ts'

const nodeSleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
const settle = async () => {
  for (let step = 0; step < 20; step++) await new Promise(done => setImmediate(done))
}
const EMPTY = { config_erro: null, detectado: null, rodando: null, ultima: null, cobertura: null, lentos: null, instaveis: [], specs: { existe: false, completa: false, linhas: [] } }

/** A aba com um script de mentira: `at` é o que ele tem agora. */
const tab = async (more: { store?: Host['store']; saved?: Record<string, object> } = {}) => {
  const at = { hash: 'h1', argv: ['pest'], rodando: null as object | null }
  const fake = fakeHost({
    ...(more.saved === undefined ? {} : { saved: more.saved }),
    run: argv => {
      const raiz = argv[argv.indexOf('--raiz') + 1]
      if (argv.includes('painel')) return { stdout: JSON.stringify({ ...EMPTY, raiz, config: { runner: 'pest', comando: ['pest'] }, rodando: at.rodando }) }
      if (argv.includes('--so-argv')) return { stdout: JSON.stringify({ argv: at.argv, hash: at.hash }) }

      return undefined
    },
  })
  const host = more.store === undefined ? fake.host : { ...fake.host, store: more.store }
  const ui = createUi(host, { tab: 'tests' })
  const [isShown, setIsShown] = createSignal(true)
  const [repo, setRepo] = createStore({ root: '/app' } as Repo)
  const made = createRoot(() => {
    const core = createCore(host, ui, () => false)

    return createTests(core, repo, createAgent(core, async () => undefined), async () => undefined, isShown)
  })
  await settle()
  const press = async (key: 't' | 'x') => {
    ui.press(key, made.actions[key === 't' ? 'all' : 'failed'].run)
    await settle()
  }
  const reads = () => fake.ran.filter(argv => argv.includes('painel')).length

  return { ...fake, at, ui, tests: made, press, reads, setIsShown, setRepo }
}
const done = (more: object = {}): Partial<Ran> => ({ stdout: JSON.stringify({ testes: [{ estado: 'passou' }], sem_resultado: false, tempo_esgotado: false, aviso: null, saida: 0, ...more }) })

describe('aba Testes · aprovação e relógio', () => {
  it('test-management · Confirmação expirada', async () => {
    const one = await tab()
    await one.press('t')
    assert.equal(one.tests.question(), 'rodar pest? t de novo confirma')
    await one.tick(5001)
    assert.equal(one.tests.question(), '')
    await one.press('t')
    assert.equal(one.detached.length, 0)
    assert.equal(one.tests.question(), 'rodar pest? t de novo confirma')
    await one.press('t')
    assert.equal(one.detached.length, 1)
  })
  it('test-management · Config mudou depois da confirmação', async () => {
    const one = await tab()
    await one.press('t')
    await one.press('t')
    // O script recebe o hash aprovado, e é ele quem recusa.
    assert.deepEqual(one.detached[0]?.argv.slice(2, 7), ['rodar', '--tipo', 'todos', '--hash', 'h1'])
    one.at.hash = 'h2'
    one.detached[0]?.end({ stdout: JSON.stringify({ erro: 'o config mudou desde a confirmação', motivo: 'config-mudou' }) })
    await settle()
    assert.equal(one.tests.notice(), 'o config mudou desde a confirmação')
    await one.press('t')
    assert.match(one.tests.question(), /de novo confirma/)
    assert.equal(one.detached.length, 1)
  })
  it('outra tecla no meio não aprova', async () => {
    const one = await tab()
    await one.press('t')
    await one.press('x')
    assert.equal(one.tests.question(), 'rodar pest? x de novo confirma')
    await one.press('t')
    assert.equal(one.detached.length, 0)
  })
  it('o 21º hash tira o mais antigo, por projeto', async () => {
    const { host } = fakeHost()
    const approval = createApproval(host)
    await approval.add('/outro', 'h0')
    for (let at = 0; at <= MAX_APPROVED; at++) await approval.add('/app', `h${at}`)
    assert.equal(approval.has('/app', 'h0'), false)
    assert.equal(approval.has('/app', 'h1'), true)
    assert.equal(approval.has('/app', `h${MAX_APPROVED}`), true)
    assert.equal(approval.has('/outro', 'h0'), true)
    assert.equal(approval.has('/app', ''), false)
  })
  it('sem armazenamento, ou com ele ilegível, nada conta como aprovado, e ainda se roda com dois toques', async () => {
    const broken = () => {
      throw new Error('sem disco')
    }
    for (const more of [{ store: broken as unknown as Host['store'] }, { store: (() => [{}, broken]) as unknown as Host['store'] }, { saved: { tests: { approved: 'lixo' } } }, { saved: { tests: { approved: { '/app': 'h1' } } } }]) {
      const one = await tab(more)
      await one.press('t')
      assert.equal(one.detached.length, 0)
      await one.press('t')
      assert.equal(one.detached.length, 1)
    }
  })
  it('com a trava de outra sessão, relê a cada 5 s, só com a aba à mostra', async () => {
    const one = await tab()
    const first = one.reads()
    await one.tick(POLL_MS * 3)
    assert.equal(one.reads(), first, 'sem trava, não há releitura')
    one.at.rodando = { argv: [] }
    one.setIsShown(false)
    one.setIsShown(true)
    await settle()
    assert.equal(one.tests.running(), 'rodando pest…')
    const seen = one.reads()
    await one.tick(POLL_MS)
    await settle()
    assert.equal(one.reads(), seen + 1)
    one.at.rodando = null
    await one.tick(POLL_MS)
    await settle()
    assert.equal(one.tests.running(), '')
    const last = one.reads()
    await one.tick(POLL_MS * 3)
    assert.equal(one.reads(), last)
  })
  it('a espera de 10 minutos acaba com o aviso', async () => {
    const one = await tab({ saved: { tests: { approved: { '/app': ['h1'] } } } })
    await one.press('t')
    one.detached[0]?.end({ exitCode: 1, isLate: true })
    await settle()
    assert.equal(one.tests.notice(), 'a execução passou de 10 minutos')
    assert.equal(one.tests.running(), '')
  })
  it('trocar de projeto no meio da execução não mistura os dois', async () => {
    const one = await tab({ saved: { tests: { approved: { '/app': ['h1'], '/b': ['h1'] } } } })
    await one.press('t')
    one.tests.restart()
    one.setRepo('root', '/b')
    await settle()
    assert.equal(one.tests.panel()?.raiz, '/b')
    assert.equal(one.tests.running(), '')
    one.detached[0]?.end(done({ aviso: 'só do outro' }))
    await settle()
    assert.equal(one.tests.notice(), '')
    assert.ok(one.toasts.some(text => text.includes('1 passaram')))
    await one.press('t')
    assert.equal(one.detached.length, 2, 'cada projeto roda o seu')
  })
  it('o comando a confirmar mostra o que não se vê', () => {
    assert.equal(argvText(['pest', 'com espaço', 'a\nb', '']), 'pest "com espaço" "a\\nb" ""')
    assert.equal(argvText(['ok\u202erm']), '"ok\\u{202e}rm"')
  })
  it('os números saem em português', () => {
    assert.deepEqual([850, 4200, 59_960, 125_000].map(durationText), ['850 ms', '4,2 s', '1 min 00 s', '2 min 05 s'])
    assert.deepEqual([1.2, -0.8, 0].map(ppText), ['+1,2 pp', '-0,8 pp', '+0,0 pp'])
    assert.equal(rangesText([[13, 13], [20, 25]]), '13, 20–25')
    assert.equal(stampText('2026-12-21T10-11-12-123'), '2026-12-21 10:11')
  })
})

describe('programa destacado', () => {
  const run = (code: string, ms = 5000) => nodeSystem.process.detached(['python3', '-c', code], tmpdir(), ms)
  it('devolve a saída, o código e o fim forçado, e tem sessão própria', async () => {
    const [good, bad, killed, missing, session] = await Promise.all([
      run('print("oi")'),
      run('import sys; print("erro", file=sys.stderr); sys.exit(3)'),
      run('import os; os.kill(os.getpid(), 9)'),
      nodeSystem.process.detached(['nao-existe-mesmo'], tmpdir(), 5000),
      run('import os; print(os.getsid(0) == os.getpid())'),
    ])
    assert.deepEqual([good.exitCode, good.stdout], [0, 'oi\n'])
    assert.deepEqual([bad.exitCode, bad.stderr], [3, 'erro\n'])
    assert.match(killed.stderr, /SIGKILL/)
    assert.notEqual(killed.exitCode, 0)
    assert.equal(missing.exitCode, -1)
    assert.equal(session.stdout, 'True\n')
  })
  it('o limite encerra a espera, não o programa', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ec-solto-'))
    later(() => rmSync(dir, { recursive: true, force: true }))
    const file = join(dir, 'fim')
    const ran = await run(`import time; time.sleep(0.6); open(${JSON.stringify(file)}, "w").write("x")`, 100)
    assert.equal(ran.isLate, true)
    assert.equal(existsSync(file), false)
    const limit = Date.now() + 5000
    while (!existsSync(file) && Date.now() < limit) await nodeSleep(50)
    assert.ok(existsSync(file))
  })
})

describe('skill ec-studio-qualidade', () => {
  const origin = readFileSync('skills/ORIGEM.md', 'utf8')
  const rows = [...origin.matchAll(/^\| `([^`]+)` \| `[^`]+` \| `([0-9a-f]{64})` \|$/gm)].map(([, path = '', hash = '']) => ({ path, hash }))
  it('os arquivos copiados são os de skills/ORIGEM.md', () => {
    const copied = globSync('skills/{ec-studio-qualidade,ec-studio-manual-tecnico}/{scripts,tests,assets}/**/*', { withFileTypes: true }).filter(one => one.isFile()).map(one => join(relative('.', one.parentPath), one.name)).filter(path => !path.includes('__pycache__')).map(path => path.slice('skills/'.length))
    assert.deepEqual(rows.map(one => one.path).sort(), copied.sort())
    for (const { path, hash } of rows) {
      assert.equal(createHash('sha256').update(readFileSync(join('skills', path))).digest('hex'), hash, `${path} mudou: atualize skills/ORIGEM.md`)
    }
  })
  it('os testes em Python do script passam', () => {
    const ran = spawnSync('python3', ['-B', '-m', 'unittest', 'discover', '-s', 'skills/ec-studio-qualidade/tests'], { encoding: 'utf8' })
    assert.equal(ran.status, 0, ran.stderr)
    assert.match(ran.stderr, /Ran 62 tests/)
  })
  it('o texto não cita o Claude Code', () => {
    const text = readFileSync('skills/ec-studio-qualidade/SKILL.md', 'utf8')
    assert.match(text, /^---\nname: ec-studio-qualidade\ndescription: /)
    assert.doesNotMatch(text, /\/ec-studio:|ec-studio:|CLAUDE_|~\/\.claude/)
  })
  it('o plugin acha o script pelo link da instalação', () => {
    const top = mkdtempSync(join(tmpdir(), 'ec-link-'))
    later(() => rmSync(top, { recursive: true, force: true }))
    symlinkSync(resolve('.'), join(top, 'ec-studio'))
    for (const flags of [[], ['--preserve-symlinks', '--preserve-symlinks-main']]) {
      const ran = spawnSync('node', [...flags, '--input-type=module', '-e', `console.log((await import(${JSON.stringify(join(top, 'ec-studio/src/tests-tab/script.ts'))})).SCRIPT)`], { encoding: 'utf8', cwd: top })
      assert.equal(ran.status, 0, ran.stderr)
      assert.equal(readFileSync(ran.stdout.trim(), 'utf8'), readFileSync(SCRIPT, 'utf8'))
    }
  })
  const reference = resolve('../ec-studio-claude/mods/ec-studio/skills/qualidade/scripts/qualidade.py')
  it('uma execução gravada por um lado é lida pelo outro', { skip: !existsSync(reference) && 'sem o ec-studio-claude ao lado' }, () => {
    const repo = makeRepo()
    later(repo.remove)
    // A referência é só lida: roda uma cópia dela, sobre um projeto temporário.
    const copy = join(repo.dir, '..', 'claude.py')
    cpSync(reference, copy)
    const theirs = (...args: string[]) => {
      const ran = spawnSync('python3', ['-B', copy, ...args, '--raiz', repo.dir], { encoding: 'utf8' })
      assert.equal(ran.status, 0, ran.stderr)

      return JSON.parse(ran.stdout)
    }
    withPest({ tests: [{ name: 'soma' }, { name: 'quebra', state: 'fail', message: 'x' }], coverage: [['app/A.php', 4, 3]] })(repo.dir)
    assert.equal(theirs('detectar', '--gravar').gravado, true)
    theirs('rodar', '--tipo', 'cobertura')
    const mine = script(repo.dir, 'painel', '--json')
    assert.deepEqual([mine.ultima.contagem, mine.cobertura.total], [{ passou: 1, falhou: 1, pulado: 0 }, 75])
    script(repo.dir, 'rodar', '--tipo', 'falhados')
    const read = theirs('painel', '--json')
    assert.deepEqual([read.execucoes, read.ultima.tipo, read.ultima.testes.length], [2, 'falhados', 1])
    assert.deepEqual(read, script(repo.dir, 'painel', '--json'))
    assert.equal(recordsOf(repo.dir).length, 2)
    assert.equal(ranIn(repo.dir).length, 2)
    put(repo.dir, { 'qualidade/tmp/rodando.lock': JSON.stringify({ pid: process.pid, argv: [], desde: 0 }) })
    for (const side of [theirs, (...args: string[]) => script(repo.dir, ...args)]) assert.equal(side('rodar', '--tipo', 'todos').motivo, 'ocupado')
  })
})
