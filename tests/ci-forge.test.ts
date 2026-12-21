// tests/ci-forge.test.ts: o CI de cada provedor contra as respostas gravadas dos CLIs: cada operação
// tem de montar o comando que foi gravado, e ler o que ele respondeu.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { describe, it } from 'node:test'

import { CI_MISSING, LOG_LINES, durationOf, folderName, onePerWorkflow, statusOfActions, statusOfForgejo, statusOfGitlab, tailOf } from '../src/forge/ci.ts'
import type { CiDone, CiGot, CiOps, CiRun, CiWorkflow } from '../src/forge/ci-types.ts'
import { ciOf } from '../src/forge/index.ts'
import type { Forge } from '../src/forge/types.ts'
import { answerOf, api, recorded, strictHost } from './forge-base.ts'
import type { Rule } from './forge-base.ts'

const HUB: Forge = { kind: 'github', host: 'github.com', remote: 'origin', repo: 'pessoa/teste', login: '', scheme: 'https' }
const LAB: Forge = { ...HUB, kind: 'gitlab', host: 'gitlab.com' }
const TEA: Forge = { ...HUB, kind: 'gitea', host: 'forge.example.test', login: 'gitea-local' }
const JO: Forge = { ...TEA, login: 'forgejo-local' }

/** O comando de uma gravação, na forma em que o painel o monta. */
const argvOf = (name: string): string[] => {
  const { argv } = recorded(name)
  if (argv[0] !== 'glab') return argv

  return [
    ...(argv[1] === 'api' ? ['glab', 'api', '--hostname', 'gitlab.com', ...argv.slice(2)] : argv),
  ].map((word, at, all) => (all[at - 1] === '-R' ? `gitlab.com/${word}` : word))
}
const tape = (...names: string[]): Rule[] => names.map(name => [argvOf(name), answerOf(name)])
const opsOn = (forge: Forge, rules: readonly Rule[]): { ops: CiOps; ran: string[][] } => {
  const { host, ran } = strictHost(rules)

  return { ops: ciOf(host, '/app', forge), ran }
}
const value = <T,>(got: CiGot<T>): T => {
  if (got.kind !== 'ok') assert.fail(JSON.stringify(got))

  return got.value
}
const doneOf = (got: CiDone) => (got.kind === 'done' ? got : assert.fail(JSON.stringify(got)))
const why = (got: CiGot<unknown> | CiDone) => (got.kind === 'unsupported' ? got.why : got.kind === 'failed' ? `${got.failure}: ${got.error}` : assert.fail(JSON.stringify(got)))
const run = (id: string, more: Partial<CiRun> = {}): CiRun => ({
  id, workflow: 'test', status: 'failed', event: 'push', branch: 'main', sha: '', actor: '', createdAt: '', startedAt: '', updatedAt: '', url: '', attempt: 1, earlier: 0, ...more,
})
const job = (id: string) => ({ id, name: 'e2e', status: 'failed' as const, startedAt: '', completedAt: '', url: '' })
const flow = (id: string, name = id.replace('.yml', '')): CiWorkflow => ({ id, name, path: `.github/workflows/${name}.yml`, isEnabled: true })
const names = (runs: readonly { workflow: string; status: string }[]) => runs.map(one => `${one.workflow} ${one.status}`)
const shaIn = (name: string) => /(?:head_sha=|--sha )([0-9a-f]+)/.exec(recorded(name).argv.join(' '))?.[1] ?? ''

describe('ci-runs: GitHub', () => {
  const sha = shaIn('github-ci-runs-commit')
  it('lê os runs, os jobs, o log, o histórico, os artefatos e o cache', async () => {
    const { ops } = opsOn(HUB, [
      ...tape('github-ci-runs-commit', 'github-ci-run-view-failed', 'github-ci-job-log-failed', 'github-ci-workflow-list', 'github-ci-artifacts', 'github-ci-cache-list'),
      [argvOf('github-ci-history').with(6, '106'), answerOf('github-ci-history')],
    ])
    const got = value(await ops.listRuns(sha))
    assert.ok(got.hasCi)
    assert.deepEqual(names(onePerWorkflow(got.runs)), ['test failed', 'deploy cancelled', 'build passed', 'lint passed'])
    assert.ok(got.runs.every(one => one.actor !== '' && one.sha === sha && one.url.startsWith('https://')))
    assert.equal(value(await ops.viewRun('100')).status, 'failed')
    assert.deepEqual(value(await ops.jobs(run('100'))).map(one => `${one.name} ${one.status}`), ['e2e failed', 'unit passed'])
    const log = value(await ops.log(job('108')))
    const tail = tailOf(log.text, true)
    assert.equal(log.isCut, false)
    assert.equal(tail.lines.length, LOG_LINES)
    assert.deepEqual(tail.lines.slice(-3), ['FALHOU: esperado 2, veio 3', '##[error]Process completed with exit code 1.', 'Cleaning up orphan processes'])
    assert.equal(tail.total, log.text.trimEnd().split('\n').length)
    assert.equal(value(await ops.workflows()).length, 5)
    assert.equal(value(await ops.history(flow('106'))).at(0)?.workflow, 'test')
    assert.deepEqual(value(await ops.artifacts(run('101'))), [{ id: '102', name: 'coverage', size: 148, isExpired: false }])
    assert.deepEqual(value(await ops.caches()), [])
    assert.deepEqual(ops.missing(), {})
  })
  it('roda de novo, cancela, dispara, baixa, liga e desliga', async () => {
    const dispatch = argvOf('github-ci-dispatch').with(3, '105')
    const { ops } = opsOn(HUB, [
      ...tape('github-ci-rerun-all', 'github-ci-rerun-failed', 'github-ci-cancel', 'github-ci-download'),
      [dispatch, answerOf('github-ci-dispatch')],
      ['gh workflow disable 123 -R pessoa/teste'], ['gh workflow enable 123 -R pessoa/teste'],
      ['gh cache delete 9 -R pessoa/teste'], ['gh cache delete --all -R pessoa/teste'],
    ])
    assert.equal(doneOf(await ops.rerun(run('100'), false)).runId, '100')
    assert.equal(doneOf(await ops.rerun(run('100'), true)).said, 'os jobs que falharam rodam de novo')
    doneOf(await ops.cancel(run('104')))
    doneOf(await ops.download(run('101'), { id: '102', name: 'coverage', size: 1, isExpired: false }, 'baixado/coverage.parcial'))
    assert.equal(doneOf(await ops.dispatch(flow('105', 'deploy'), 'main', [['ambiente', 'prod'], ['nota', 'nota com espaço'], ['confirmar', 'true']])).runId, '104')
    assert.equal(doneOf(await ops.setWorkflow(flow('123', 'nightly'), false)).said, 'nightly desligado')
    doneOf(await ops.setWorkflow(flow('123', 'nightly'), true))
    doneOf(await ops.deleteCache('9'))
    doneOf(await ops.deleteCache('all'))
  })
  it('diz a causa quando não dá', async () => {
    const none = shaIn('github-ci-runs-commit-none')
    const { ops } = opsOn(HUB, [
      ...tape('github-ci-no-login', 'github-ci-runs-commit-none', 'github-ci-run-view-missing', 'github-ci-job-log-running', 'github-ci-cancel-done'),
      ['gh workflow list -R pessoa/teste --all --json id,name,path,state', answerOf('github-ci-workflow-list-none')],
    ])
    assert.match(why(await ops.listRuns(sha)), /^no-login: /)
    assert.deepEqual(value(await ops.listRuns(none)), { runs: [], hasCi: false })
    assert.match(why(await ops.viewRun('1')), /404/)
    assert.match(why(await ops.log(job('110'))), /still in progress/)
    assert.match(why(await ops.cancel(run('104'))), /failed: Cannot cancel/)
    assert.equal(why(await opsOn(HUB, [[argvOf('github-ci-runs-commit'), { exitCode: -1, stderr: 'spawn gh ENOENT' }]]).ops.listRuns(sha)), 'no-cli: ')
    const late = opsOn(HUB, [[argvOf('github-ci-job-log-failed'), { exitCode: 1, isLate: true, stderr: 'sem resposta em 60 s' }]])
    assert.equal(why(await late.ops.log(job('108'))), 'failed: log não lido em 60 s')
    const cut = opsOn(HUB, [[argvOf('github-ci-job-log-failed'), { exitCode: 1, isCut: true, stdout: 'a\tb\tfim' }]])
    assert.deepEqual(value(await cut.ops.log(job('108'))), { text: 'a\tb\tfim', isCut: true })
  })
})

describe('ci-runs: GitLab', () => {
  const sha = shaIn('gitlab-ci-runs-commit')
  it('lê a pipeline do commit, os jobs, o log, o histórico e os artefatos', async () => {
    const { ops } = opsOn(LAB, tape('gitlab-ci-runs-commit', 'gitlab-ci-pipeline-view', 'gitlab-ci-job-log-failed', 'gitlab-ci-history').map(
      ([argv, answer]): Rule => [argv.at(-1) === '20' ? ['glab', 'ci', 'list', '-R', 'gitlab.com/pessoa/teste', '-P', '20', '-F', 'json'] : argv.includes('--sha') ? ['glab', 'ci', 'list', '-R', 'gitlab.com/pessoa/teste', '--sha', sha, '-P', '100', '-F', 'json'] : argv, answer],
    ))
    const [latest, ...others] = onePerWorkflow(value(await ops.listRuns(sha)).runs)
    assert.equal(others.length, 0)
    assert.equal(latest?.workflow, 'pipeline')
    assert.ok(latest !== undefined && latest.earlier > 0 && latest.actor !== '')
    assert.deepEqual(value(await ops.jobs(run('101'))).map(one => `${one.name} ${one.status}`), ['e2e failed', 'deploy skipped', 'build passed', 'lint passed', 'unit passed'])
    const { lines } = tailOf(value(await ops.log(job('118'))).text, false, 1000)
    assert.deepEqual(lines.slice(-4), ['FALHOU: esperado 2, veio 3', '$ exit 1', 'Cleaning up project directory and file based variables', 'ERROR: Job failed: exit status 1'])
    assert.ok(lines.every(line => !line.includes('section_') && !/^\d{4}-/.test(line)))
    assert.ok(value(await ops.history(flow('pipeline'))).length > 0)
    assert.ok(value(await ops.artifacts(run('101'))).some(one => one.name === 'coverage' || one.name === 'build' || one.name === 'unit'))
  })
  it('refaz os que falharam, cria pipeline nova, cancela, dispara e limpa o cache', async () => {
    const dispatch = argvOf('gitlab-ci-dispatch')
    const { ops, ran } = opsOn(LAB, [
      ...tape('gitlab-ci-retry-failed', 'gitlab-ci-branch-head', 'gitlab-ci-run-new', 'gitlab-ci-cancel', 'gitlab-ci-project', 'gitlab-ci-cache-clear'), [dispatch, answerOf('gitlab-ci-dispatch')],
      [['sh', '-c', 'exec glab api --hostname "$1" "$2" > "$3"', 'sh', 'gitlab.com', 'projects/pessoa%2Fteste/jobs/107/artifacts', '/x/a_b.zip']],
    ])
    assert.equal(doneOf(await ops.rerun(run('101'), true)).runId, '101')
    assert.deepEqual(await ops.rerun(run('101', { sha }), false), { kind: 'done', said: 'pipeline nova', runId: '102' })
    assert.match(why(await ops.rerun(run('101', { sha: 'f'.repeat(40) }), false)), /main já está em 2a31a2b: a pipeline nova não seria do commit fffffff/)
    doneOf(await ops.cancel(run('102')))
    assert.equal(doneOf(await ops.dispatch(flow('pipeline'), 'main', [['AMBIENTE', 'prod'], ['NOTA', 'nota com espaço, e vírgula: e dois-pontos']])).runId, '103')
    assert.match(why(await ops.dispatch(flow('pipeline'), 'main', [['1X', 'a']])), /nome inválido: 1X/)
    doneOf(await ops.download(run('101'), { id: '107', name: 'a/b', size: 1, isExpired: false }, '/x'))
    assert.equal(value(await ops.caches()), null)
    assert.match(doneOf(await ops.deleteCache('all')).said, /não lista as entradas/)
    const before = ran.length
    assert.equal((await ops.deleteCache('9')).kind, 'unsupported')
    assert.equal(why(await ops.setWorkflow(flow('pipeline'), false)), CI_MISSING.gitlab.workflows)
    assert.equal(ran.length, before)
  })
  it('sem o arquivo de CI, o projeto não tem CI; sem login, é o login', async () => {
    const none = ['glab', 'ci', 'list', '-R', 'gitlab.com/pessoa/teste', '--sha', 'abc', '-P', '100', '-F', 'json']
    const file = argvOf('gitlab-ci-ci-config')
    const at = (answer: string) => opsOn(LAB, [[none, answerOf('gitlab-ci-runs-commit-none')], ...tape('gitlab-ci-project'), [file, answerOf(answer)]]).ops.listRuns('abc')
    assert.deepEqual(value(await at('gitlab-ci-ci-config-missing')), { runs: [], hasCi: false })
    assert.deepEqual(value(await at('gitlab-ci-ci-config')), { runs: [], hasCi: true })
    assert.match(why(await opsOn(LAB, [[none, answerOf('gitlab-ci-no-login')]]).ops.listRuns('abc')), /^no-login/)
    assert.match(why(await opsOn(LAB, [[argvOf('gitlab-ci-dispatch').slice(0, -2), answerOf('gitlab-ci-dispatch-denied')]]).ops.dispatch(flow('pipeline'), 'main', [])), /Insufficient permissions/)
  })
})

describe('ci-runs: Gitea e Forgejo', () => {
  const sha = shaIn('gitea-ci-runs-commit')
  it('Gitea: lê e escreve pela API do Actions', async () => {
    const { ops } = opsOn(TEA, [
      ...tape('gitea-ci-runs-commit', 'gitea-ci-workflow-list', 'gitea-ci-run-view', 'gitea-ci-run-jobs', 'gitea-ci-job-log-failed', 'gitea-ci-history', 'gitea-ci-artifacts', 'gitea-ci-rerun-all', 'gitea-ci-rerun-failed', 'gitea-ci-cancel', 'gitea-ci-workflow-disable', 'gitea-ci-workflow-enable'),
      ['tea api -l gitea-local -i repos/pessoa/teste/actions/runs?limit=1', api({ workflow_runs: [] })],
      [argvOf('gitea-ci-dispatch').map(word => word.replace(',"return_run_details":true', '')), answerOf('gitea-ci-dispatch')],
      ['tea api -l gitea-local -i -o /x/coverage.zip repos/pessoa/teste/actions/artifacts/1/zip', answerOf('gitea-ci-download')],
    ])
    assert.deepEqual(names(onePerWorkflow(value(await ops.listRuns(sha)).runs)), ['test failed', 'build passed', 'lint passed'])
    assert.equal(value(await ops.viewRun('3')).workflow, 'test')
    assert.deepEqual(value(await ops.jobs(run('3'))).map(one => `${one.name} ${one.status}`), ['e2e failed', 'unit passed'])
    assert.ok(tailOf(value(await ops.log(job('4'))).text, false).lines.includes('FALHOU: esperado 2, veio 3'))
    assert.ok(value(await ops.history(flow('test.yml'))).every(one => one.workflow === 'test'))
    assert.equal(value(await ops.artifacts(run('1')))[0]?.name, 'coverage')
    doneOf(await ops.rerun(run('3'), false))
    doneOf(await ops.rerun(run('3'), true))
    doneOf(await ops.cancel(run('5')))
    doneOf(await ops.setWorkflow(flow('nightly.yml'), false))
    doneOf(await ops.setWorkflow(flow('nightly.yml'), true))
    assert.equal(doneOf(await ops.dispatch(flow('deploy.yml'), 'main', [['ambiente', 'prod'], ['nota', 'nota com espaço'], ['confirmar', 'true']])).runId, '')
    doneOf(await ops.download(run('1'), { id: '1', name: 'coverage', size: 1, isExpired: false }, '/x'))
    assert.equal(why(await ops.caches()), CI_MISSING.gitea.cache)
    assert.deepEqual(ops.missing(), CI_MISSING.gitea)
  })
  it('Forgejo: os runs saem dos jobs, e o que ele não tem é dito sem perguntar de novo', async () => {
    const at = shaIn('forgejo-ci-runs-commit')
    const { ops, ran } = opsOn(JO, tape('forgejo-ci-runs-commit', 'forgejo-ci-tasks', 'forgejo-ci-dispatch'))
    assert.deepEqual(names(onePerWorkflow(value(await ops.listRuns(at)).runs)), ['test failed', 'build passed', 'lint passed'])
    assert.equal(value(await ops.viewRun('6')).status, 'failed')
    assert.deepEqual(value(await ops.jobs(run('6'))).map(one => `${one.name} ${one.status}`), ['e2e failed', 'unit passed'])
    assert.equal(value(await ops.history(flow('test.yml'))).length, 2)
    assert.equal(doneOf(await ops.dispatch(flow('deploy.yml'), 'main', [['ambiente', 'prod'], ['nota', 'nota com espaço'], ['confirmar', 'true']])).runId !== '', true)
    const before = ran.length
    const lacks = ops.missing()
    assert.deepEqual(lacks, CI_MISSING.forgejo)
    assert.equal(why(await ops.log(job('8'))), lacks.log)
    assert.equal(why(await ops.rerun(run('6'), true)), lacks.rerun)
    assert.equal(why(await ops.cancel(run('6'))), lacks.cancel)
    assert.equal(why(await ops.artifacts(run('6'))), lacks.artifacts)
    assert.equal(why(await ops.setWorkflow(flow('test.yml'), false)), lacks.workflows)
    assert.equal(why(await ops.deleteCache('all')), lacks.cache)
    assert.equal(ran.length, before)
  })
  it('um tea sem `tea api`, sem login ou com run que sumiu', async () => {
    const list = argvOf('gitea-ci-runs-commit')
    assert.match(why(await opsOn(TEA, [[list, { exitCode: 3, stderr: "No help topic for 'api'" }]]).ops.listRuns(sha)), /^no-api: o tea desta versão não lê o CI: atualize/)
    assert.match(why(await opsOn({ ...TEA, login: 'nao-existe' }, tape('gitea-ci-no-login')).ops.listRuns(shaIn('gitea-ci-no-login'))), /^no-login/)
    const { ops } = opsOn(TEA, [...tape('gitea-ci-run-view-missing', 'gitea-ci-cancel-done', 'gitea-ci-job-log-running'), ['tea api -l gitea-local -i repos/pessoa/teste/actions/runs?limit=1', api({})]])
    assert.match(why(await ops.viewRun('100')), /does not exist/)
    assert.match(why(await ops.cancel(run('5'))), /already completed/)
    assert.match(why(await ops.log(job('12'))), /job not started/)
  })
})

describe('ci-runs: regras comuns', () => {
  it('estados, durações e nomes de pasta', () => {
    assert.deepEqual(['queued', 'in_progress', 'waiting'].map(one => statusOfActions(one)), ['queued', 'running', 'queued'])
    assert.deepEqual(['success', 'timed_out', 'startup_failure', 'neutral', 'stale', 'cancelled'].map(one => statusOfActions('completed', one)), ['passed', 'failed', 'failed', 'passed', 'skipped', 'cancelled'])
    assert.deepEqual(['blocked', 'failure', 'running'].map(statusOfForgejo), ['queued', 'failed', 'running'])
    assert.deepEqual(['created', 'manual', 'canceling', 'success'].map(statusOfGitlab), ['queued', 'skipped', 'cancelled', 'passed'])
    const at = (seconds: number) => new Date(seconds * 1000).toISOString()
    assert.deepEqual([42, 65, 7380].map(seconds => durationOf(at(0), at(seconds), 0)), ['42s', '1m 05s', '2h 03m'])
    assert.equal(durationOf(at(0), '', 5000), '5s')
    assert.equal(durationOf('', at(9), 0), '')
    assert.deepEqual(['../../.ssh', '..', '', 'grupo/sub/repo', 'relatório 1'].map(folderName), ['.._.._.ssh', '', '', 'grupo_sub_repo', 'relat_rio_1'])
  })
  it('as linhas de um log saem limpas, e só as do gh perdem colunas', () => {
    const log = '\ufeff2026-12-20T22:35:47.1Z ok\tpkg\t0.3s\r\n\u001b[31mvermelho\u001b[0m\n^[[1;31mgh^[[0m e grep ^[[:space:]]\n\u001b]0;título\u0007fim\u202e\n\n'
    assert.deepEqual(tailOf(log, false), { lines: ['ok  pkg  0.3s', 'vermelho', 'gh e grep ^[[:space:]]', 'fim'], total: 4 })
    assert.deepEqual(tailOf('e2e\tpasso\t2026-12-20T22:35:47Z a\tb\n', true).lines, ['a  b'])
    assert.deepEqual(tailOf('', true), { lines: [], total: 0 })
  })
  it('as gravações não trazem segredo nem endereço de pessoa', () => {
    for (const name of readdirSync(new URL('fixtures/forge/', import.meta.url)).filter(one => /-ci-/.test(one))) {
      const text = readFileSync(new URL(`fixtures/forge/${name}`, import.meta.url), 'utf8')
      assert.doesNotMatch(text, /gh[pousr]_[A-Za-z0-9]{20}|glpat-(?!token-invalido)[\w-]{15}|\/home\/(?!pessoa)/, name)
      for (const [mail] of text.matchAll(/[\w.+-]+@[\w-]+\.[\w.]+/g)) assert.match(mail, /example|noreply|git@|refs|actions|\.yml|v\d/, `${name}: ${mail}`)
    }
  })
})
