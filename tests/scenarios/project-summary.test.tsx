// Cenários de project-overview sobre o Resumo e o /ec-projeto, com git de verdade.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'

import plugin from '../../src/index.ts'
import { nodeSystem } from '../../src/exec.ts'
import { UNREAD, collectOverview, projectAsk, summary } from '../../src/project/collect.ts'
import { boot, docked, later, workbench } from '../base.ts'
import type { Given } from '../base.ts'
import { addRemote, commit } from '../git-repo.ts'
import { dirs, git, makeRepo, put } from '../harness.tsx'
import { open } from '../manual-base.ts'

const onProject = async (given: Given = {}) => {
  const made = await docked(given)
  await made.s.key('5')
  await made.s.until(/Linguagens/)

  return made
}
/** O que a parte servidor manda no chat ao rodar o /ec-projeto na pasta. */
const askServer = async (directory: string): Promise<string> => {
  const sent: string[] = []
  let run: ((call: object) => Promise<void>) | undefined
  const context: any = {
    location: { directory },
    session: { prompt: async (one: { text: string }) => void sent.push(one.text) },
    command: { transform: async (change: any) => change({ add: (one: any) => (run = one.execute) }) },
    agent: { transform: async () => undefined },
    skill: { transform: async () => ({ dispose: async () => undefined }) },
    event: { subscribe: async function* () {} },
    tool: { hook: async () => undefined },
  }
  await (plugin as any).setup(context)
  await run?.({ sessionID: 's1', delivery: 'steer' })

  return sent.join('\n')
}

describe('project-overview: Resumo', () => {
  it('project-overview · Só o ec-studio instalado', async () => {
    const { s } = await onProject({ files: { 'a.ts': 'const a = 1\n', justfile: '' } })
    const shown = await s.frame()
    assert.match(shown, /◆ app[^]*Git[^]*main[^]*Linguagens[^]*TypeScript[^]*Stack[^]*just/)
  })
  it('project-overview · Arquivo antigo na pasta da sessão', async () => {
    put(join(dirs.runtime, 'opencode-ec-studio/s1'), { 'project.json': JSON.stringify({ name: 'projeto-velho', root: '/velho' }) })
    const { s } = await onProject()
    assert.match(await s.frame(), /◆ app/)
    assert.doesNotMatch(await s.frame(), /velho/)
  })
  it('project-overview · Repositório com mudanças', async () => {
    const { s } = await onProject({
      prepare: dir => {
        addRemote(dir)
        commit(dir, 'um')
        commit(dir, 'dois')
        put(dir, { 'b.ts': 'b' })
        git(dir, 'add', '-A')
      },
    })
    const shown = await s.frame()
    assert.match(shown, /main ↑2/)
    assert.match(shown, /● 1 staged/)
    assert.doesNotMatch(shown, /✓ limpo/)
    assert.match(shown, /dois[^]*um[^]*inicial/)
  })
  it('project-overview · Fora de um repositório', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ec-solta-'))
    later(() => rmSync(dir, { recursive: true, force: true }))
    put(dir, { 'package.json': '{"version":"0.1.0"}' })
    const { s } = await boot({ dir })
    await s.key('<leader>j')
    await s.key('5')
    const shown = await s.until(/sem git nesta pasta/)
    assert.match(shown, /Linguagens[^]*Stack[^]*npm/)
  })
  it('project-overview · Pastas de terceiros não contam', async () => {
    const big = 'x'.repeat(5000)
    const skipped = ['vendor/a.php', 'node_modules/a.css', 'dist/a.rb', 'build/a.go', '.venv/a.py', 'third_party/a.c', 'public/build/a.css', 'lib.min.js']
    const { dir, remove } = makeRepo({ 'a.ts': 'um\n', ...Object.fromEntries(skipped.map(path => [path, big])) })
    later(remove)
    assert.deepEqual((await collectOverview(nodeSystem, dir)).langs.map(one => [one.name, one.share]), [['TypeScript', 1]])
  })
  it('project-overview · Projeto Node com pnpm', async () => {
    const { s } = await onProject({ files: { 'package.json': JSON.stringify({ version: '1.4.2', dependencies: { react: '19' } }), 'pnpm-lock.yaml': '' } })
    assert.match(await s.frame(), /v1\.4\.2[^]*React · pnpm/)
  })
  it('a stack sai na ordem, com até 3 frameworks e sem repetir', async () => {
    const { dir, remove } = makeRepo({
      'package.json': JSON.stringify({ dependencies: { vite: '1', react: '1', next: '1', express: '1' } }), 'yarn.lock': '',
      'composer.json': '{"require":{"laravel/framework":"12"}}', 'uv.lock': '', 'pyproject.toml': '', 'Cargo.toml': '', 'go.mod': '', Gemfile: '', 'site.yml': '', Dockerfile: '', 'flake.nix': '', Makefile: '',
    })
    later(remove)
    assert.deepEqual((await collectOverview(nodeSystem, dir)).stack, ['Next.js', 'React', 'Express', 'yarn', 'Laravel', 'uv', 'Cargo', 'Go mod', 'Bundler', 'Ansible', 'Docker', 'Nix', 'make'])
  })
})

describe('project-overview: leituras', () => {
  it('project-overview · Commit feito pelo agente', async () => {
    const { s, dir } = await onProject()
    const hash = commit(dir, 'feito pelo agente')
    for (const run of s.events['session.execution.succeeded'] ?? []) run({ sessionID: 's1', data: { sessionID: 's1' } })
    // Bem antes dos 20 segundos da leitura periódica.
    await s.until(new RegExp(`${hash} feito pelo agente`), 5000)
  })
  it('project-overview · Troca de diretório durante uma leitura', async () => {
    const made = await open()
    await made.key('5')
    const run = made.fake.host.process.run
    let release = () => {}
    const held = new Promise<void>(done => (release = done))
    let tops = 0
    made.fake.host.process.run = async (argv, cwd, ms) => {
      if (argv.includes('--show-toplevel')) {
        tops += 1
        if (cwd === '/app') await held

        return { exitCode: 0, stdout: `${cwd}\n`, stderr: '' }
      }

      return run(argv, cwd, ms)
    }
    const first = made.studio.project.readOverview()
    await made.settle()
    const before = tops
    ;(made.fake.host.session as { cwd: () => string }).cwd = () => '/outro'
    const second = made.studio.project.readOverview()
    const third = made.studio.project.readOverview()
    await made.settle()
    assert.equal(tops, before)
    release()
    await Promise.all([first, second, third])
    // Uma só depois da que estava em curso, por mais que se peça.
    assert.equal(tops, before + 1)
    assert.equal(made.studio.project.overview()?.name, 'outro')
    assert.match(made.text(), /◆ outro/)
  })
  it('project-overview · Leitura falha ou demora', async () => {
    const { dir, remove } = makeRepo({ 'a.ts': 'um\n', justfile: '' })
    later(remove)
    const limits: (number | undefined)[] = []
    const slow = { ...nodeSystem, process: { ...nodeSystem.process, run: async (argv: readonly string[], cwd: string, ms?: number) => {
      limits.push(ms)

      return argv.includes('ls-files') ? { exitCode: 1, stdout: '', stderr: 'sem resposta em 10 s', isLate: true } : nodeSystem.process.run(argv, cwd, ms)
    } } } as typeof nodeSystem
    const late = await collectOverview(slow, dir)
    assert.deepEqual([late.langs, late.stack, late.branch, late.commits.length], [[], ['just'], 'main', 1])
    assert.ok(limits.every(ms => ms === 10_000), String(limits))
    const none = { ...nodeSystem, process: { ...nodeSystem.process, run: async () => ({ exitCode: -1, stdout: '', stderr: 'ENOENT' }) } } as typeof nodeSystem
    const bare = await collectOverview(none, dir)
    assert.deepEqual([bare.name, bare.isRepo, bare.stack], ['app', false, ['just']])
  })
})

describe('project-overview: /ec-projeto', () => {
  it('project-overview · /ec-projeto logo no início', async () => {
    const { dir, remove } = makeRepo({ 'a.ts': 'um\n', justfile: '', VERSION: '3.1.0\n' })
    later(remove)
    git(dir, 'remote', 'add', 'origin', 'https://github.com/acme/app.git')
    const told = await askServer(dir)
    assert.match(told, /app v3\.1\.0 — \/.*\ngit: main \(sem upstream\) · 0 staged[^\n]*\nremoto: [^\n]*acme\/app\núltimo commit: \w+ inicial \([^\n]*\)\nlinguagens: TypeScript 100%\nstack: just/)
    assert.ok(told.includes(summary(await collectOverview(nodeSystem, dir))))
    const missing = await askServer(join(dir, 'nao-existe'))
    assert.match(missing, new RegExp(UNREAD))
    assert.equal(missing, projectAsk(undefined))
  })
  it('project-overview · Painel recolhido', async () => {
    const { s } = await docked()
    await s.key('-')
    await s.until(() => s.panel() === undefined)
    await s.run('ec-studio.project')
    await s.until(() => s.sent.some((one: { text: string }) => /app — /.test(one.text)))
    assert.equal(s.panel(), undefined)
  })
})

describe('project-overview: um lugar só para o estado do git', () => {
  it('project-overview · Status line sem branch', async () => {
    const { s } = await onProject()
    assert.match(await s.frame(), /main +local\b[^]*✓ limpo/)
    // Na Specs, com o painel aberto, sobra só a linha de status e o cabeçalho.
    await s.key('4')
    await s.until(/sem openspec|nenhuma|init/i)
    assert.doesNotMatch(await s.frame(), /\bmain\b|✓ limpo/)
    const wide = await workbench()
    await wide.s.key('4')
    await wide.s.until(/sem openspec|nenhuma|init/i)
    assert.doesNotMatch(await wide.s.frame(), /\bmain\b|✓ limpo/)
  })
})
