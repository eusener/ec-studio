// Cenários de test-management e studio-modal-keyboard: a execução, com o
// qualidade.py de verdade e um runner de mentira.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'

import { SCRIPT } from '../../src/tests-tab/script.ts'
import { docked, later } from '../base.ts'
import { put, start } from '../harness.tsx'
import { onTests, plan, ranIn, record, recordsOf, withPest } from '../tests-base.ts'

const LOGIN = 'tests/Feature/LoginTest.php'
const two = [{ name: 'soma' }, { file: LOGIN, name: 'login (com) senha.', state: 'fail' as const, message: 'esperava 200, veio 500' }, { file: LOGIN, name: 'sai' }]

describe('test-management · execução', () => {
  it('test-management · Rodar todos', async () => {
    const { s } = await onTests(withPest({ tests: two, sleep: 0.4 }))
    await s.key('t')
    await s.until(/rodando pest…/)
    await s.until(/2 passaram · 1 falharam · 0 pulados · \d/)
    assert.doesNotMatch(await s.frame(), /rodando/)
    assert.ok(s.toasts.some(one => one.includes('testes: 2 passaram · 1 falharam')))
  })
  it('test-management · Rodar o arquivo do cursor', async () => {
    const { s, dir } = await onTests(withPest({ tests: two }))
    await s.key('t')
    await s.until(/❯ ▸ tests\/Feature\/LoginTest\.php/)
    await s.key('a')
    await s.until(/1 passaram · 1 falharam/)
    assert.equal(ranIn(dir).at(-1)?.at(-1), LOGIN)
    // Num teste do arquivo vale o mesmo.
    await s.key('l')
    await s.goTo(/✓ sai/)
    await s.key('a')
    await s.until(() => recordsOf(dir).length === 3)
    assert.equal(ranIn(dir).at(-1)?.at(-1), LOGIN)
  })
  it('test-management · a fora de um arquivo de teste', async () => {
    const { s, dir } = await onTests(dir => {
      withPest({ tests: two })(dir)
      record(dir, 1, { tipo: 'cobertura', cobertura: { total: 50, arquivos: [{ arquivo: 'app/A.php', pct: 50, sem_cobertura: [] }], dica: null } })
    })
    for (const step of [']', ']', ']']) {
      await s.key(step)
      if ((await s.frame()).includes('Os mais lentos')) continue
      await s.key('a')
      await s.until(/a roda o arquivo de teste do cursor, nas sub-abas Execução e Lentos/)
      await s.key('r')
      await s.until(() => s.frame().then(frame => !frame.includes('a roda o arquivo')))
    }
    assert.deepEqual(ranIn(dir), [])
  })
  it('a numa linha cujo resultado não diz o arquivo avisa, sem rodar', async () => {
    const { s, dir } = await onTests(dir => {
      withPest({ tests: two })(dir)
      record(dir, 1, { testes: [{ arquivo: '', nome: 'solto' }] })
    })
    await s.until(/\(sem arquivo\)/)
    await s.key('a')
    await s.until(/não há arquivo de teste no cursor/)
    assert.deepEqual(ranIn(dir), [])
  })
  it('test-management · Só os que falharam', async () => {
    const tests = [...two, { name: 'login xcomx senhaX', state: 'fail' as const }, { name: 'login com senha' }]
    const { s, dir } = await onTests(withPest({ tests }))
    await s.key('t')
    await s.until(/3 passaram · 2 falharam/)
    await s.key('x')
    await s.until(/0 passaram · 2 falharam/)
    // Os nomes são texto literal: os parênteses e o ponto não viram expressão.
    assert.match(ranIn(dir).at(-1)?.at(-1) ?? '', /^--filter=.*login\\ \\\(com\\\)\\ senha\\\./)
  })
  it('test-management · x sem falhas', async () => {
    const { s, dir } = await onTests(withPest({ tests: [{ name: 'soma' }] }))
    await s.key('t')
    await s.until(/1 passaram/)
    await s.key('x')
    await s.until(/nenhum teste falhou na última execução/)
    assert.equal(ranIn(dir).length, 1)
  })
  it('test-management · Runner que só roda tudo', async () => {
    const bun = 'print("a.test.ts:\\n(pass) um [1.00ms]\\n(fail) dois [1.00ms]")\n'
    const { s, dir } = await onTests(one => put(one, { 'suite.py': `open("ran.log","a").write("[]\\n")\n${bun}`, 'qualidade/config.json': JSON.stringify({ runner: 'claude-plugin', formato: 'bun-texto', comando: ['python3', 'suite.py'] }) }))
    await s.key('t')
    await s.until(/novo\s+confirma/)
    await s.key('t')
    await s.until(/1 passaram · 1 falharam/)
    for (const key of ['a', 'x']) {
      const before = ranIn(dir).length
      await s.key(key)
      await s.until(() => ranIn(dir).length === before + 1)
      await s.until(/o claude plugin test roda a suíte inteira/)
      await s.until(async () => !(await s.frame()).includes('rodando'))
      assert.match(await s.frame(), /1 passaram · 1 falharam/)
    }
  })
  it('test-management · Tecla durante uma execução', async () => {
    const { s, dir } = await onTests(withPest({ tests: two, sleep: 0.5 }))
    await s.key('t')
    await s.until(/rodando pest…/)
    for (const key of ['t', 'c', 'x', 'a']) await s.key(key)
    assert.ok(s.toasts.some(one => one.includes('os testes já estão rodando')))
    await s.until(/2 passaram/)
    await s.pause(150)
    assert.equal(ranIn(dir).length, 1)
  })
  /** O mesmo script e a mesma trava rodam fora deste painel. */
  const elsewhere = async () => {
    const { s, dir } = await onTests(withPest({ tests: two, sleep: 1.2 }))
    spawn('python3', [SCRIPT, 'rodar', '--tipo', 'todos', '--raiz', dir], { stdio: 'ignore' })
    await s.until(() => ranIn(dir).length === 1)
    await s.key('t')
    await s.until(/outra execução em andamento neste projeto/)
    await s.until(/rodando pest…/)
    await s.until(() => recordsOf(dir).length === 1)
    assert.equal(ranIn(dir).length, 1)
  }
  it('test-management · Execução de outra sessão', elsewhere)
  // O script do Claude Code usa a mesma trava (skills/ORIGEM.md).
  it('test-management · Claude Code e OpenCode juntos', elsewhere)
  it('test-management · Painel fechado durante a execução', async () => {
    const { s, dir } = await onTests(withPest({ tests: two, sleep: 0.5 }))
    await s.key('t')
    await s.until(/rodando pest…/)
    await s.key('-')
    assert.equal(s.panel(), undefined)
    await s.until(() => recordsOf(dir).length === 1)
    await s.until(() => s.toasts.some(one => one.includes('2 passaram')))
    await s.key('<leader>j')
    await s.until(/2 passaram · 1 falharam/)
  })
  it('test-management · Tempo esgotado', async () => {
    process.env.QUALIDADE_LIMITE_S = '1'
    later(() => delete process.env.QUALIDADE_LIMITE_S)
    const { s, dir } = await onTests(withPest({ tests: two, sleep: 60, child: true }))
    await s.key('t')
    await s.until(/a execução passou de 10 minutos/, 15_000)
    await s.until(/2 passaram · 1 falharam/)
    const pid = Number(readFileSync(join(dir, 'child.pid'), 'utf8'))
    await s.until(() => {
      // Morto de vez, ou só à espera de quem o recolha.
      const state = existsSync(`/proc/${pid}/stat`) ? readFileSync(`/proc/${pid}/stat`, 'utf8') : ' Z '
      return / Z /.test(state)
    })
  })
  it('test-management · Trava de processo morto', async () => {
    const dead = spawnSync('true').pid
    const { s } = await onTests(withPest({ tests: two }, { 'qualidade/tmp/rodando.lock': JSON.stringify({ pid: dead, argv: [], desde: 0 }) }))
    assert.doesNotMatch(await s.frame(), /rodando/)
    await s.key('t')
    await s.until(/2 passaram/)
  })
  it('test-management · Script morto sem gravar', async () => {
    const { s, dir } = await onTests(withPest({ tests: two }))
    await s.key('t')
    await s.until(/2 passaram/)
    plan(dir, { tests: [], sleep: 3 })
    await s.key('t')
    await s.until(() => ranIn(dir).length === 2)
    const { pid } = JSON.parse(readFileSync(join(dir, 'qualidade/tmp/rodando.lock'), 'utf8'))
    process.kill(pid, 'SIGKILL')
    const frame = await s.until(/a execução não terminou/)
    assert.match(frame, /2 passaram · 1 falharam/)
    plan(dir, { tests: [{ name: 'soma' }] })
    await s.key('t')
    await s.until(/1 passaram · 0 falharam/)
  })
  it('uma execução continua quando o OpenCode fecha, e aparece na volta', async () => {
    const { s, dir } = await onTests(withPest({ tests: two, sleep: 0.6 }))
    await s.key('t')
    await s.until(() => ranIn(dir).length === 1)
    await s.stop()
    const again = await start({ dir, terminal: 240, width: 90, saved: { prefs: { tab: 'tests' } } })
    later(again.stop)
    await again.key('<leader>j')
    await again.until(/rodando pest…/)
    await again.until(() => recordsOf(dir).length === 1)
    await again.key('r')
    await again.until(/2 passaram · 1 falharam/)
  })
  it('sem o python3, a aba diz o que instalar', async () => {
    const path = process.env.PATH
    later(() => (process.env.PATH = path))
    const { s, dir } = await docked({ width: 90, prepare: withPest({}) })
    mkdirSync(join(dir, 'vazio'))
    process.env.PATH = join(dir, 'vazio')
    await s.key('6')
    await s.until(/precisa do python3/)
  })
})

describe('studio-modal-keyboard · aba Testes', () => {
  it('studio-modal-keyboard · t na aba Testes', async () => {
    const { s, dir } = await onTests(withPest({ tests: two }))
    await s.key('t')
    await s.until(/2 passaram/)
    assert.equal(ranIn(dir).length, 1)
  })
  it('studio-modal-keyboard · Tecla 6 no CODE', async () => {
    const { s } = await docked({ width: 90, prepare: withPest({}) })
    await s.key('3')
    await s.until(/Em stage/)
    await s.key('6')
    const frame = await s.until(/Testes · pest/)
    assert.match(frame, /CODE/)
    assert.match(frame, / Execução .*Cobertura.*Lentos.*Specs/)
  })
  it('studio-modal-keyboard · Teclas na ajuda', async () => {
    const { s } = await onTests(withPest({}))
    await s.key('0')
    const frame = await s.until(/Aba Testes/)
    const own = frame.slice(frame.indexOf('Aba Testes'), frame.indexOf('Em todas as abas'))
    const common = frame.slice(frame.indexOf('Em todas as abas'))
    for (const line of [/ t +roda todos os testes/, / a +roda os testes do arquivo/, / x +roda só os que falharam/, / c +roda todos os testes com cobertura/, / f +filtra/, / e +abre no Helix/, / y @ +põe no prompt/]) assert.match(own, line)
    for (const line of [/ l → Enter +aciona/, / r +atualiza/, / \[ +sub-aba anterior/, / \] +próxima sub-aba/, / 1-6 +troca de aba/]) assert.match(common, line)
  })
})
