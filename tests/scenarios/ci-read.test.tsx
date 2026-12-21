// Cenários de ci-runs: a lista, o commit lido, o resumo, o detalhe e o log.
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'

import { E2E, FAILED, UNIT, failed, flowsRule, headOf, historyRule, later, logRule, onCi, passed, running, runsRule, viewRule } from '../ci-base.ts'
import { sandbox } from '../git-repo.ts'
import { git, put } from '../harness.tsx'
import type { Rule } from '../forge-base.ts'

const commit = (dir: string, name: string) => {
  put(dir, { [`${name}.txt`]: name })
  git(dir, 'add', '-A')
  git(dir, 'commit', '-qm', name)
}

describe('ci-runs: a lista', () => {
  it('ci-runs · Branch com runs', async () => {
    const { s } = await onCi({ rules: FAILED, ready: /lint/ })
    const frame = await s.frame()
    assert.match(frame, /✗ test +falhou\s*\n.*1m 00s · pessoa[\s\S]*✓ lint +passou/)
    assert.match(frame, /GitHub · acme\/app/)
  })
  it('ci-runs · Dois runs do mesmo workflow', async () => {
    const { s } = await onCi({
      rules: sha => [runsRule(sha, [{ ...failed('test', 100), at: '2026-12-20T22:10:00Z' }, { ...passed('test', 101), at: '2026-12-20T22:20:00Z' }])], ready: /✓ test/,
    })
    const frame = await s.frame()
    assert.match(frame, /✓ test \+1 +passou/)
    assert.doesNotMatch(frame, /✗/)
  })
  it('ci-runs · Commit sem runs', async () => {
    const { s, sha } = await onCi({ rules: sha => [runsRule(sha, []), flowsRule()], ready: /não tem runs/ })
    assert.match(await s.frame(), new RegExp(`o commit ${sha.slice(0, 7)} não tem runs · t histórico`))
  })
  it('ci-runs · Commit não enviado', async () => {
    const { s, sha, cli } = await onCi({ rules: FAILED, after: dir => (commit(dir, 'um'), commit(dir, 'dois')), ready: /✗ test/ })
    assert.match((await s.frame()).replace(/\s+/g, ' '), new RegExp(`2 commits não estão no remoto: estes são os runs de ${sha.slice(0, 7)}, o último enviado`))
    assert.equal(cli.count('gh api'), 1)
  })
  it('ci-runs · Branch sem upstream', async () => {
    const { s, cli } = await onCi({ hasUpstream: false, before: dir => void git(dir, 'remote', 'add', 'origin', 'https://github.com/acme/app.git'), ready: /não tem upstream/ })
    const frame = await s.frame()
    assert.match(frame, /a branch main não tem upstream/)
    assert.match(frame, /não há CI para mostrar/)
    await s.key('r')
    await s.pause(200)
    // O repositório padrão do gh é perguntado pela sub-aba Segurança.
    assert.deepEqual(cli.calls().filter(({ argv }) => !argv.includes('set-default')), [])
  })
  it('com o HEAD solto, vale o próprio HEAD, e não há o que disparar', async () => {
    const { s } = await onCi({ rules: FAILED, after: dir => void git(dir, 'checkout', '-q', '--detach'), ready: /✗ test/ })
    await s.key('d')
    await s.until(/HEAD solto\): não há o que disparar/)
  })
  it('num repositório sem commits, não consulta o provedor', async () => {
    const { s, cli } = await onCi({
      hasUpstream: false,
      after: dir => (git(dir, 'checkout', '-q', '--orphan', 'nova'), void git(dir, 'remote', 'add', 'origin', 'https://github.com/acme/app.git')),
      ready: /ainda não tem commits/,
    })
    assert.deepEqual(cli.calls(), [])
    assert.match(await s.frame(), /não há CI para mostrar/)
  })
  it('cabe em 46 e em 100 colunas', async () => {
    for (const width of [46, 100]) {
      const { s } = await onCi({ width, terminal: 220, rules: sha => [...FAILED(sha), logRule(108, ['x'.repeat(150), 'fim'])], ready: /lint/ })
      const check = async () => {
        const lines = (await s.frame()).split('\n').map(line => line.slice(0, width))
        assert.ok(lines.some(line => /CI ✗ 1\/2 +↑0 ↓0/.test(line)) || lines.some(line => line.includes('xxx')), lines.join('\n'))
      }
      await check()
      await s.key('l')
      await s.until(/✗ e2e +1m 00s falhou/)
      await check()
      await s.key('v')
      await s.until(/fim/)
      // A linha comprida quebra, inteira.
      assert.equal((await s.frame()).split('x').length - 1 >= 150, true)
      await check()
      await s.stop()
    }
  })
})

describe('ci-runs: o resumo', () => {
  const summary = async (runs: Parameters<typeof runsRule>[1], ready: RegExp) => (await onCi({ rules: sha => [runsRule(sha, runs)], ready: undefined })).s.until(ready)
  it('ci-runs · Uma falha em três', async () => void (await summary([failed('test', 1), passed('lint', 2), passed('build', 3)], /CI ✗ 1\/3/)))
  it('ci-runs · Falha com outro rodando', async () => void (await summary([failed('test', 1), passed('lint', 2), running('build', 3)], /CI ✗ 1\/3/)))
  it('ci-runs · Passou com cancelado e pulado', async () => void (await summary(
    [passed('test', 1), passed('lint', 2), { ...passed('a', 3), conclusion: 'cancelled' }, { ...passed('b', 4), conclusion: 'skipped' }], /CI ✓ 2/)))
  it('só cancelado, em andamento, e sem runs', async () => {
    await summary([{ ...passed('a', 3), conclusion: 'cancelled' }], /CI –/)
    await summary([passed('a', 3), running('b', 4)], /CI ⟳/)
    const { s, cli } = await onCi({ rules: sha => [runsRule(sha, []), flowsRule()], ready: undefined })
    await s.until(() => cli.count('gh workflow list') === 1)
    await s.pause(100)
    assert.doesNotMatch(await s.frame(), /CI [✓✗⟳–]/)
  })
  it('ci-runs · Aba Git aberta em Status', async () => {
    const { s, cli } = await onCi({ rules: sha => [runsRule(sha, [passed('test', 1), passed('lint', 2)])], ready: undefined })
    await s.until(/CI ✓ 2/)
    await s.key('1')
    await s.key('3')
    await s.pause(150)
    assert.equal(cli.count('gh api'), 1)
  })
  it('ci-runs · Commit novo', async () => {
    const { s, dir, sha, cli, answer } = await onCi({ rules: sha => [runsRule(sha, [passed('test', 1), passed('lint', 2)])], ready: undefined })
    await s.until(/CI ✓ 2/)
    commit(dir, 'novo')
    await s.key('r')
    await s.until(/↑1/)
    // Só o commit não muda o commit lido, que é o do upstream.
    assert.match(await s.frame(), /CI ✓ 2/)
    answer([[`gh api repos/acme/app/actions/runs?head_sha=${headOf(dir)}&per_page=100`, { stdout: '{"workflow_runs":[]}', wait: 500 }], flowsRule()])
    git(dir, 'push', '-q', 'origin', 'main')
    await s.key('r')
    await s.until(async () => !/CI ✓/.test(await s.frame()))
    await s.until(() => cli.calls().some(({ argv }) => argv.join(' ').includes(headOf(dir))))
    assert.notEqual(headOf(dir), sha)
  })
  it('aparece na sidebar, e o clique leva à sub-aba CI', async () => {
    const { s } = await onCi({ rules: FAILED, ready: undefined })
    await s.until(/CI ✗ 1\/2/)
    await s.key('-')
    // Os alertas também chegam sozinhos: o clique espera a sidebar parar de mudar.
    await s.until(/Segurança ✓\s*\n.*\[\+\]/)
    await s.click('CI ✗ 1/2')
    await s.until(/✗ test +falhou/)
  })
})

describe('ci-runs: detalhe e log', () => {
  const inTest = async (more: Parameters<typeof onCi>[0] = {}) => {
    const made = await onCi({ rules: FAILED, ready: /✗ test/, ...more })
    await made.s.key('l')
    await made.s.until(/e2e/)

    return made
  }
  it('ci-runs · Jobs de um run', async () => {
    const { s, sha } = await inTest()
    const frame = await s.frame()
    assert.match(frame, /✗ e2e +1m 00s falhou\s*\n.*✓ unit +1m 00s passou/)
    assert.match(frame, new RegExp(`push · main · ${sha.slice(0, 7)} · pessoa · 1m 00s`))
    await s.key('h')
    await s.until(/❯ *✗ test[\s\S]*lint/)
  })
  const log = (count: number) => Array.from({ length: count }, (_, at) => `linha ${at + 1}`)
  it('ci-runs · Log longo', async () => {
    const { s } = await inTest({ rules: sha => [...FAILED(sha), logRule(108, log(5000))] })
    await s.key('v')
    await s.until(/últimas 200 de 5000 linhas · o abrir no navegador/)
    assert.match(await s.frame(), /linha 5000/)
    // Abre no fim, e `g` leva ao começo do que foi lido.
    await s.key('k')
    assert.match(await s.frame(), /linha 4999/)
    await s.key('g')
    const top = await s.until(/linha 4801/)
    assert.doesNotMatch(top, /linha 4800\b/)
    await s.key('h')
    await s.until(/❯ *✗ e2e/)
  })
  it('ci-runs · Job rodando', async () => {
    const { s, cli } = await inTest({ rules: sha => [runsRule(sha, [running('test', 100)]), viewRule(sha, running('test', 100), [{ id: 108, name: 'e2e', status: 'in_progress', conclusion: '' }])], ready: /⟳ test/ })
    await s.key('v')
    await s.until(/e2e ainda não terminou · o abrir no navegador/)
    assert.equal(cli.count('gh run view --job'), 0)
  })
  it('o log que falhou diz a primeira linha do erro', async () => {
    const { s } = await inTest({ rules: sha => [...FAILED(sha), ['gh run view --job 108 -R acme/app --log', { exitCode: 1, stderr: 'log expirado\nmais\n' }]] })
    await s.key('v')
    await s.until(/log expirado · o abrir no navegador/)
  })
  it('ci-runs · Log acima do teto', async () => {
    // 17 MiB de verdade, pelo caminho todo: o CLI é parado, e o que veio até ali aparece.
    const rule: Rule = ['gh run view --job 108 -R acme/app --log', { stdout: 'e2e\te2e\t2026-12-20T22:35:47Z preenchimento do log para passar do teto\n', repeat: 260_000 }]
    const { s } = await inTest({ rules: sha => [...FAILED(sha), rule] })
    await s.key('v')
    await s.until(/log cortado em 16 MiB · o abrir no navegador/, 15_000)
    assert.ok((await s.frame()).split('preenchimento do log').length > 20)
  })
  it('no Workbench, a direita mostra o run do cursor e depois o log do job', async () => {
    const { s, cli } = await onCi({ rules: sha => [...FAILED(sha), logRule(108, log(300))], isWide: true, terminal: 160, ready: /✗ test/ })
    await s.until(/│ ✗ test #100[\s\S]*│ ✗ e2e/)
    assert.match(await s.frame(), /❯ ✗ test +falhou │/)
    await s.key('j')
    await s.until(/│ ✓ lint #117/)
    await s.key('k')
    await s.key('l')
    await s.until(/❯ *✗ e2e/)
    await s.until(/│ v lê o log de e2e/)
    await s.key('v')
    await s.until(/❯ *✗ e2e[\s\S]*│ .*linha 300/)
    await s.until(/│ .*últimas 200 de 300 linhas/)
    await s.key('pageup')
    await s.until(async () => !/linha 300/.test(await s.frame()))
    await s.key('j')
    await s.until(/❯ *✓ unit/)
    await s.until(/│ v lê o log de unit/)
    await s.key('h')
    await s.until(/❯ *✗ test/)
    // O run já lido não é lido de novo.
    assert.equal(cli.count('gh run view 100'), 1)
  })
  it('o log de um job lido no Workbench continua ao voltar para o painel', async () => {
    const { s } = await onCi({ rules: sha => [...FAILED(sha), logRule(108, ['só isto'])], isWide: true, terminal: 160, ready: /✗ test/ })
    await s.key('l')
    await s.until(/❯ *✗ e2e/)
    await s.key('v')
    await s.until(/só isto/)
    await s.key('.')
    await s.until(/test › e2e[\s\S]*só isto/)
    await s.key('h')
    await s.until(/❯ *✗ e2e/)
  })
  it('a lista relida leva o run aberto junto', async () => {
    const { s, sha, answer } = await inTest()
    answer([runsRule(sha, [running('test', 100)]), viewRule(sha, running('test', 100), [{ ...E2E, status: 'in_progress', conclusion: '' }, UNIT])])
    await s.key('r')
    await s.until(/⟳ e2e/)
  })
  it('`o` abre a página do run, e no log a do job', async () => {
    const bin = mkdtempSync(join(sandbox, 'xdg-'))
    writeFileSync(join(bin, 'xdg-open'), `#!/bin/sh\necho "$1" >> ${bin}/abertos\n`, { mode: 0o755 })
    const was = process.env.PATH
    process.env.PATH = `${bin}:${was}`
    later(() => {
      process.env.PATH = was
    })
    const opened = () => readFileSync(join(bin, 'abertos'), 'utf8').trim().split('\n')
    const { s } = await inTest({ rules: sha => [...FAILED(sha), logRule(108, ['x'])] })
    await s.key('o')
    await s.until(() => opened().length === 1)
    await s.key('v')
    await s.until(/test › e2e/)
    await s.key('o')
    await s.until(() => opened().length === 2)
    assert.deepEqual(opened(), ['https://github.com/acme/app/actions/runs/100', 'https://github.com/acme/app/actions/runs/100/job/108'])
  })
})

describe('ci-runs: histórico e causas', () => {
  it('ci-runs · Histórico do test', async () => {
    const { s, sha, answer } = await onCi({ rules: sha => [...FAILED(sha), flowsRule(), historyRule('106', sha, 20)], ready: /✗ test/ })
    await s.key('t')
    await s.until(/histórico de qual workflow\?/)
    await s.goTo(/test/)
    await s.key('l')
    await s.until(/do mais novo ao mais antigo[\s\S]*✗ test/)
    const frame = await s.frame()
    const order = [...frame.matchAll(/ b(\d+) · /g)].map(([, at]) => Number(at))
    assert.deepEqual(order, Array.from({ length: 20 }, (_, at) => at))
    assert.match(frame, /b0 · [0-9a-f]{7} · 1m 00s · 2026-12-2\d \d\d:\d\d/)
    answer([viewRule(sha, { ...failed('test', 900) }, [E2E])])
    await s.key('l')
    await s.until(/✗ test #900[\s\S]*✗ e2e/)
    await s.key('h')
    await s.until(/do mais novo ao mais antigo/)
    await s.key('h')
    await s.until(/✓ lint/)
  })
  it('ci-runs · Sem CI configurado', async () => {
    const { s } = await onCi({ rules: sha => [runsRule(sha, []), ['gh workflow list -R acme/app --all --json id,name,path,state']], ready: /não tem CI configurado/ })
    assert.match(await s.frame(), /o repositório acme\/app não tem CI configurado/)
  })
  it('sem CLI e sem login, a causa e a ação são as das Issues', async () => {
    const none = await onCi({ missing: ['gh'], ready: /`gh` não encontrado/ })
    assert.match((await none.s.frame()).replace(/\s+/g, ' '), /instale o GitHub CLI/)
    const out = await onCi({ rules: sha => [[`gh api repos/acme/app/actions/runs?head_sha=${sha}&per_page=100`, { exitCode: 4, stderr: 'please run: gh auth login' }]], ready: /gh sem login/ })
    assert.match(await out.s.frame(), /rode gh auth login/)
  })
  it('com vários remotos e nenhum origin, `t` escolhe, e a lista vem', async () => {
    const { s } = await onCi({
      rules: FAILED, ready: /sem remoto para o CI/,
      after: dir => (git(dir, 'remote', 'rename', 'origin', 'fork'), void git(dir, 'remote', 'add', 'outro', 'https://github.com/outro/app.git')),
    })
    await s.key('t')
    await s.goTo(/fork/)
    await s.key('l')
    await s.until(/✗ test/)
  })
  it('uma falha de rede não apaga a lista do mesmo commit', async () => {
    const { s, sha, answer } = await onCi({ rules: FAILED, ready: /✗ test/ })
    answer([[`gh api repos/acme/app/actions/runs?head_sha=${sha}&per_page=100`, { exitCode: 1, stderr: 'dial tcp: sem rede' }]])
    await s.key('r')
    await s.until(/gh: dial tcp: sem rede[\s\S]*✗ test/)
    assert.doesNotMatch(await s.frame(), /CI ✗/)
  })
})
