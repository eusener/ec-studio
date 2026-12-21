// tests/ci.test.ts: o relógio e o acompanhamento do CI, com o tempo na mão do teste; o pedido com o
// log, os inputs, e o que nenhum comando do CI toca.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { createRoot, createSignal } from 'solid-js'
import { createStore } from 'solid-js/store'

import { createAgent } from '../src/agent.ts'
import { artifactDir, createCi } from '../src/ci/actions.ts'
import { MAX_LOG_CHARS, lastWithin, logAsk } from '../src/ci/ask.ts'
import { dispatchOf, freeFields, invalidValue } from '../src/ci/inputs.ts'
import { FOLLOW_MS, summaryOf } from '../src/ci/state.ts'
import { ciSub } from '../src/ci/view.ts'
import { createCore } from '../src/core.ts'
import type { Ran } from '../src/exec.ts'
import { createDetect } from '../src/forge/detect.ts'
import type { CiRun } from '../src/forge/ci-types.ts'
import { PIPELINE } from '../src/forge/gitlab-ci.ts'
import { ciOf } from '../src/forge/index.ts'
import type { Forge } from '../src/forge/types.ts'
import { helpLines } from '../src/pane/help.ts'
import { createUi } from '../src/pane/ui.ts'
import { CI_KEYS } from '../src/tabs.ts'
import type { Repo } from '../src/types.ts'
import { later } from './base.ts'
import { apiRun, failed, passed, running } from './ci-base.ts'
import type { RunGiven } from './ci-base.ts'
import { api, json } from './forge-base.ts'
import { fakeHost } from './host-fake.ts'

const SHA = 'a'.repeat(40)
const MIN = 60_000
const HOUR = 60 * MIN

type Given = { url?: string; answer?: (line: string) => Partial<Ran> | undefined }
/** O CI de um repositório de mentira: `runs` é o que o provedor tem agora. */
const watched = ({ url = 'https://github.com/acme/app.git', answer }: Given = {}) => {
  const at = { runs: [] as RunGiven[], sha: SHA, error: '' }
  const [isShown, setIsShown] = createSignal(true)
  const [isCi, setIsCi] = createSignal(true)
  const view = (run: RunGiven) => {
    const { name, status, conclusion, created_at, updated_at, run_attempt, html_url, event, head_branch, run_started_at } = apiRun(at.sha, run)

    return { attempt: run_attempt, conclusion: conclusion ?? '', createdAt: created_at, databaseId: run.id, event, headBranch: head_branch, headSha: at.sha, jobs: [], name, workflowName: name, startedAt: run_started_at, status, updatedAt: run.at ?? updated_at, url: html_url }
  }
  const fake = fakeHost({
    run: argv => {
      const line = argv.join(' ').replace('git --literal-pathspecs ', 'git ')
      const told = answer?.(line)
      if (told !== undefined) return told
      if (line.includes('rev-parse --verify') || line.includes('merge-base HEAD')) return { stdout: `${at.sha}\n` }
      if (line.includes('symbolic-ref')) return { stdout: 'main\n' }
      if (line.includes('rev-list --count')) return { stdout: '0\n' }
      if (line.includes('remoteref')) return { stdout: 'refs/heads/main\n' }
      if (/^git (remote|config)/.test(line)) return { stdout: /-v|get-regexp/.test(line) ? (line.includes('config') ? `remote.origin.url ${url}\n` : `origin\t${url} (fetch)\norigin\t${url} (push)\n`) : line.includes('get-url') ? `${url}\n` : 'origin\n' }
      if (line.startsWith('gh repo set-default')) return { exitCode: 1 }
      if (at.error !== '' && line.startsWith('gh ')) return { exitCode: 1, stderr: `${at.error}\nmais\n` }
      if (line.startsWith('gh api') && line.includes('/actions/runs?')) return json({ workflow_runs: at.runs.map(run => apiRun(at.sha, run)) })
      const id = /^gh run view (\d+) /.exec(line)?.[1]
      const run = at.runs.find(one => String(one.id) === id)
      if (id !== undefined) return run === undefined ? { exitCode: 1, stderr: 'failed to get run: HTTP 404: Not Found' } : json(view(run))

      return { exitCode: 0 }
    },
  })
  const ui = createUi(fake.host, { tab: 'git' })
  const [repo, setRepo] = createStore({ isRepo: true, root: '/app', branch: 'main', head: SHA, upstream: 'origin/main', ahead: 0, behind: 0 } as unknown as Repo)
  const ci = createRoot(() => {
    const core = createCore(fake.host, ui, () => false)
    const made = createCi(core, repo, createAgent(core, async () => undefined), createDetect(fake.host), isShown)
    made.bindCurrent(isCi)

    return made
  })
  later(ci.stop)
  const lines = () => fake.ran.map(argv => argv.join(' '))

  return {
    ...fake, at, ui, ci, setRepo, setIsShown, setIsCi,
    /** Deixa as leituras já pedidas terminarem. */
    settle: async () => {
      for (let turn = 0; turn < 60; turn++) await new Promise(done => setImmediate(done))
    },
    lists: () => lines().filter(line => line.includes('/actions/runs?head_sha')).length,
    views: (id: number) => lines().filter(line => line.startsWith(`gh run view ${id} `)).length,
    asked: () => lines().filter(line => /^(gh|glab|tea) /.test(line)),
  }
}
type Watched = ReturnType<typeof watched>
/** Passa o tempo batida a batida, com cada leitura terminando antes da próxima. */
const pass = async (one: Watched, ms: number, step = 30_000) => {
  for (let left = ms; left > 0; left -= step) {
    await one.tick(Math.min(step, left))
    await one.settle()
  }
}
const opened = async (runs: RunGiven[], given: Given = {}) => {
  const one = watched(given)
  one.at.runs = runs
  await one.settle()
  await one.settle()

  return one
}

describe('ci-runs: o relógio', () => {
  it('com algo rodando relê a cada 30 s; parado, a cada 2 min', async () => {
    const one = await opened([running('test', 1)])
    const start = one.lists()
    assert.ok(start >= 1)
    await pass(one, 2 * MIN)
    assert.equal(one.lists(), start + 4)
    // O run que veio na lista não é lido de novo pelo id.
    assert.equal(one.views(1), 0)
    one.at.runs = [passed('test', 1)]
    await pass(one, 30_000)
    const still = one.lists()
    await pass(one, 90_000)
    assert.equal(one.lists(), still)
    await pass(one, 30_000)
    assert.equal(one.lists(), still + 1)
  })
  it('ci-runs · Sub-aba escondida', async () => {
    for (const hide of ['outra sub-aba', 'outra aba', 'painel fechado']) {
      const one = await opened([passed('test', 1)])
      if (hide === 'outra aba') one.ui.set({ tab: 'files' })
      else if (hide === 'painel fechado') one.setIsShown(false)
      else one.setIsCi(false)
      await one.settle()
      const start = one.asked().length
      await pass(one, 10 * MIN)
      assert.equal(one.asked().length, start, hide)
    }
  })
  it('duas leituras não rodam ao mesmo tempo', async () => {
    const one = await opened([running('test', 1)])
    let now = 0
    let most = 0
    const { run } = one.host.process
    one.host.process.run = async (...args) => {
      const isList = args[0].join(' ').includes('/actions/runs?')
      if (isList) most = Math.max(most, ++now)
      await one.settle()
      const told = await run(...args)
      if (isList) now -= 1

      return told
    }
    await Promise.all([one.ci.read(), one.ci.read(), one.ci.reload(), one.tick(30_000)])
    assert.equal(most, 1)
  })
})

describe('ci-runs: o acompanhamento', () => {
  it('ci-runs · Run termina com o painel em outra aba', async () => {
    const one = await opened([running('test', 1), passed('lint', 2)])
    assert.equal(one.ci.summary()?.text, 'CI ⟳')
    one.ui.set({ tab: 'spec' })
    const start = one.lists()
    await pass(one, MIN)
    assert.deepEqual([one.lists(), one.views(1)], [start, 2])
    one.at.runs = [failed('test', 1), passed('lint', 2)]
    await pass(one, 30_000)
    assert.ok(one.toasts.some(text => text.includes('test falhou · aba Git › CI')), one.toasts.join())
    // A lista é relida uma vez, e o cabeçalho mostra a falha.
    assert.equal(one.lists(), start + 1)
    assert.equal(one.ci.summary()?.text, 'CI ✗ 1/2')
    await pass(one, 5 * MIN)
    assert.equal(one.lists(), start + 1)
    assert.equal(one.toasts.filter(text => text.includes('test falhou')).length, 1)
  })
  it('o que passou diz que passou; e o run segue mesmo com outra branch', async () => {
    const one = await opened([running('test', 1)])
    one.ui.set({ tab: 'files' })
    one.at.sha = 'b'.repeat(40)
    one.setRepo({ branch: 'outra', head: one.at.sha })
    one.at.runs = [passed('test', 1)]
    await pass(one, 30_000)
    assert.ok(one.toasts.some(text => /test passou$/.test(text)))
  })
  it('ci-runs · Limite de acompanhamento', async () => {
    const one = await opened([1, 2, 3, 4, 5].map(id => running(`w${id}`, id)))
    assert.equal(one.ci.followed().length, 5)
    const place = one.ci.place()
    assert.ok(place)
    assert.equal(one.ci.follow({ id: '6', workflow: 'deploy' }, place), false)
    assert.ok(one.toasts.some(text => text.includes('deploy não será acompanhado: o limite de 5 runs foi atingido')))
    assert.equal(one.ci.followed().length, 5)
  })
  it('ci-runs · Login perdido no meio', async () => {
    const one = await opened([running('test', 1)])
    one.ui.set({ tab: 'files' })
    one.at.error = 'gh: Bad credentials (HTTP 401)'
    await pass(one, MIN)
    assert.equal(one.ci.followed().length, 1)
    await pass(one, 30_000)
    assert.ok(one.toasts.some(text => text.includes('parei de acompanhar test: gh: Bad credentials (HTTP 401)') && !text.includes('mais')), one.toasts.join())
    assert.equal(one.ci.followed().length, 0)
  })
  it('um erro que passa zera a conta, e um run que sumiu é solto na hora', async () => {
    const one = await opened([running('test', 1)])
    one.ui.set({ tab: 'files' })
    for (let turn = 0; turn < 3; turn++) {
      one.at.error = 'sem rede'
      await pass(one, MIN)
      one.at.error = ''
      await pass(one, 30_000)
    }
    assert.equal(one.ci.followed().length, 1)
    one.at.runs = []
    await pass(one, 30_000)
    assert.ok(one.toasts.some(text => text.includes('parei de acompanhar test: o run sumiu do provedor')))
  })
  it('solta depois de 6 horas', async () => {
    const one = await opened([running('test', 1)])
    one.ui.set({ tab: 'files' })
    await pass(one, FOLLOW_MS - MIN, 5 * MIN)
    assert.equal(one.ci.followed().length, 1)
    await pass(one, 2 * MIN)
    assert.ok(one.toasts.some(text => text.includes('parei de acompanhar test: passou de 6 h')))
    assert.equal(FOLLOW_MS, 6 * HOUR)
  })
  it('um run pedido de novo, ainda com a cara de terminado, não é dado por terminado', async () => {
    const one = await opened([failed('test', 1)])
    const run = one.ci.state().runs[0]
    const place = one.ci.place()
    assert.ok(run && place)
    one.ui.set({ tab: 'files' })
    one.ci.follow(run, place, `${run.attempt} ${run.updatedAt}`)
    await pass(one, 30_000)
    assert.equal(one.toasts.some(text => text.includes('falhou')), false)
    assert.equal(one.ci.followed().length, 1)
    one.at.runs = [{ ...passed('test', 1), at: '2026-12-20T23:30:00Z' }]
    await pass(one, 30_000)
    assert.ok(one.toasts.some(text => /test passou$/.test(text)))
  })
})

describe('ci-runs: o log', () => {
  it('ci-runs · Log fora do prazo', async () => {
    const JOBS = { attempt: 1, conclusion: 'failure', createdAt: '', databaseId: 1, event: 'push', headBranch: 'main', headSha: SHA, name: 'test', workflowName: 'test', startedAt: '', status: 'completed', updatedAt: '', url: '', jobs: [{ databaseId: 5, name: 'e2e', status: 'completed', conclusion: 'failure', startedAt: '', completedAt: '', url: '' }] }
    const one = await opened([failed('test', 1)], {
      answer: line => (line.startsWith('gh run view --job 5 ') ? { exitCode: 1, stderr: 'sem resposta em 60 s', isLate: true } : line.startsWith('gh run view 1 ') ? json(JOBS) : undefined),
    })
    const { run } = one.host.process
    const limits: (number | undefined)[] = []
    one.host.process.run = (argv, cwd, timeoutMs, env) => {
      if (argv.includes('--log')) limits.push(timeoutMs)

      return run(argv, cwd, timeoutMs, env)
    }
    const test = one.ci.state().runs[0]
    assert.ok(test)
    await one.ci.open(test)
    one.ui.moveTo('job:5')
    await one.ci.openLog()
    const text = ciSub(one.ci).lines({ width: 100, wide: false }).flatMap(line => line.cells).flatMap(cell => cell.segs).map(({ text: part }) => part).join(' ')
    assert.match(text, /log não lido em 60 s · o abrir no navegador/)
    assert.deepEqual(limits, [60_000])
  })
})

describe('ci-runs: disparo sem id', () => {
  const FLOW = { id: '3', name: 'deploy', path: '.github/workflows/deploy.yml', isEnabled: true }
  const waiting = async (shown: () => readonly number[]) => {
    const one = await opened([], {
      answer: line => (line.startsWith('gh run list') ? json(shown().map(id => ({ ...apiRun(SHA, running('deploy', id)), databaseId: id, headBranch: 'main', headSha: SHA, workflowName: 'deploy', event: 'workflow_dispatch', createdAt: '', startedAt: '', updatedAt: '', url: '', attempt: 1 }))) : line.startsWith('gh workflow list') ? json([]) : undefined),
    })
    const place = one.ci.place()
    // O repositório sem workflows não deixa agir: a espera usa o lugar que a lista achou.
    const { forge } = one.ci.state()
    assert.ok(forge)
    one.ci.waitFor({ ...(place ?? { forge, cwd: '/app' }), workflow: FLOW, ref: 'main', known: new Set(['7']) })
    await one.settle()

    return one
  }
  it('o run que aparece depois do disparo é o acompanhado, e não o que já havia', async () => {
    let shown = [7]
    const one = await waiting(() => shown)
    assert.equal(one.ci.followed().length, 0)
    shown = [8, 7]
    one.at.runs = [running('deploy', 8)]
    await pass(one, 30_000)
    assert.deepEqual(one.ci.followed().map(({ id, workflow }) => [id, workflow]), [['8', 'deploy']])
  })
  it('um que não aparece em 5 minutos é avisado', async () => {
    const one = await waiting(() => [7])
    await pass(one, 6 * MIN)
    assert.ok(one.toasts.some(text => text.includes('o run de deploy não apareceu')))
  })
})

describe('ci-runs: funções', () => {
  const runs = (...all: CiRun['status'][]) => all.map(status => ({ status }) as CiRun)
  it('o resumo de um conjunto de runs', () => {
    assert.equal(summaryOf([]), undefined)
    assert.equal(summaryOf(runs('failed', 'running', 'passed', 'skipped'))?.text, 'CI ✗ 1/3')
    assert.equal(summaryOf(runs('queued', 'passed'))?.text, 'CI ⟳')
    assert.equal(summaryOf(runs('passed', 'cancelled'))?.text, 'CI ✓ 1')
    assert.equal(summaryOf(runs('cancelled', 'skipped'))?.text, 'CI –')
  })
  it('o pedido fica nos 8000 caracteres, e o começo é o que se perde', () => {
    const lines = Array.from({ length: 200 }, (_, at) => `${at} ${'x'.repeat(100)}`)
    const kept = lastWithin(lines)
    assert.ok(kept.join('\n').length <= MAX_LOG_CHARS && kept.at(-1) === lines.at(-1) && kept.length < 200)
    assert.equal(lastWithin(['y'.repeat(9000)])[0]?.length, MAX_LOG_CHARS)
    assert.match(logAsk({ workflow: 't', job: 'j', sha: SHA, url: '' }, lines), new RegExp(`as últimas ${kept.length} linhas`))
  })
  it('a pasta de um artefato fica dentro de Downloads', () => {
    assert.equal(artifactDir('/casa', ['github.com', 'a/b', '1'], '../../x y'), '/casa/Downloads/ci-artifacts/github.com/a_b/1/.._.._x_y')
    assert.equal(artifactDir('/casa', ['github.com', 'a/b', '1'], '..'), undefined)
    assert.equal(artifactDir('', ['github.com', 'a/b', '1'], 'x'), undefined)
  })
  it('os inputs de um disparo', () => {
    const file = (inputs: string) => `on:\n  workflow_dispatch:\n    inputs:\n${inputs}jobs: {}\n`
    const read = dispatchOf(file("      a:\n        type: choice\n        options:\n          - x\n          - 'y z'\n        required: true\n      b:\n        type: boolean\n"))
    assert.ok(read.kind === 'inputs')
    assert.deepEqual(read.inputs.map(one => [one.name, one.type, one.options, one.required]), [['a', 'choice', ['x', 'y z'], true], ['b', 'boolean', [], false]])
    const [a, b] = read.inputs
    assert.ok(a && b)
    assert.deepEqual([invalidValue(a, 'x'), invalidValue(b, 'true')], ['', ''])
    assert.ok(invalidValue(a, 'q') !== '' && invalidValue(a, '') !== '' && invalidValue(b, 'sim') !== '')
    assert.equal(dispatchOf('on: [push]\n').kind, 'none')
    assert.equal(dispatchOf('on: [push, workflow_dispatch]\n').kind, 'inputs')
    assert.equal(dispatchOf(file('      a: *x\n')).kind, 'free')
    assert.deepEqual(freeFields('a=b=c\n\nruim'), { pairs: [['a', 'b=c']], bad: ['ruim'] })
  })
})

describe('ci-runs: sem segredos', () => {
  it('ci-runs · Teclas da sub-aba', () => {
    const help = helpLines('git', '^x j', 100, { label: 'CI', keys: CI_KEYS }).flatMap(line => [...line.cells, ...(line.right ?? [])]).flatMap(cell => cell.segs).map(one => one.text).join(' ')
    assert.match(help, /Aba Git › CI/)
    assert.match(help, /roda de novo só os jobs que falharam/)
    assert.doesNotMatch(help, /secret|variable|segredo|variáve/i)
  })
  it('nenhum comando, de nenhuma ação, nos três provedores, toca secrets ou variables', async () => {
    const hub: Forge = { kind: 'github', host: 'github.com', remote: 'origin', repo: 'acme/app', login: '', scheme: 'https' }
    const run = { id: '1', workflow: 'test', status: 'failed', event: 'push', branch: 'main', sha: SHA, actor: '', createdAt: '', startedAt: '', updatedAt: '', url: '', attempt: 1, earlier: 0 } as const
    const job = { id: '2', name: 'e2e', status: 'failed', startedAt: '', completedAt: '', url: '' } as const
    const flow = { id: '3', name: 'deploy', path: '.github/workflows/deploy.yml', isEnabled: true }
    for (const forge of [hub, { ...hub, kind: 'gitlab', host: 'gitlab.com' }, { ...hub, kind: 'gitea', host: 'git.empresa.com', login: 'casa' }] as const) {
      const fake = fakeHost({ run: argv => (argv[0] === 'tea' ? api({}) : { stdout: argv.join(' ').includes('/branches/') ? JSON.stringify({ commit: { id: SHA } }) : '{"id":9}' }) })
      const ops = ciOf(fake.host, '/app', forge)
      const target = forge.kind === 'gitlab' ? PIPELINE : flow
      const acts: (() => Promise<unknown>)[] = [
        () => ops.listRuns(SHA), () => ops.viewRun('1'), () => ops.jobs(run), () => ops.log(job), () => ops.rerun(run, true), () => ops.rerun(run, false), () => ops.cancel(run), () => ops.workflows(),
        () => ops.dispatch(target, 'main', [['a', 'b']]), () => ops.history(target), () => ops.artifacts(run), () => ops.download(run, { id: '4', name: 'x', size: 1, isExpired: false }, '/tmp/x'),
        () => ops.setWorkflow(flow, false), () => ops.caches(), () => ops.deleteCache('5'), () => ops.deleteCache('all'),
      ]
      for (const act of acts) await act().catch(() => undefined)
      assert.ok(fake.ran.length >= 10, `${forge.kind}: ${fake.ran.length} comandos`)
      // A única exceção: as variáveis digitadas, no corpo da pipeline criada, que é só dela.
      const isTyped = (argv: readonly string[], at: number) => argv.includes('POST') && argv.some(one => one.endsWith('/pipeline')) && argv[at] === 'variables=[{"key":"a","value":"b"}]'
      assert.deepEqual(fake.ran.flatMap(argv => argv.filter((one, at) => /secret|variable/i.test(one) && !isTyped(argv, at))), [], forge.kind)
    }
  })
})
