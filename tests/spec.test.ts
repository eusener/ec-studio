// O que a aba Specs lê e conclui, sem tela.
import assert from 'node:assert/strict'
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'

import { createRoot } from 'solid-js'

import { activityFilePath, cleanSessions, runtimeDir } from '../src/activity.ts'
import { createAgent } from '../src/agent.ts'
import { createCore, oneAtATime } from '../src/core.ts'
import { nodeSystem } from '../src/exec.ts'
import type { System } from '../src/host.ts'
import { createUi } from '../src/pane/ui.ts'
import { createSpecs } from '../src/spec/state.ts'
import { buildOrder, changeOfCall, isRunning, parseAlerts, parseDependsOn, parseIntent, parseIssues, planningFiles, toSave } from '../src/spec/parse.ts'
import { planningPath, readPlanning } from '../src/spec/read.ts'
import { markdownLines } from '../src/spec/markdown.ts'
import type { Repo, SpecChange } from '../src/types.ts'
import { textWidth } from '../src/ui-kit.ts'
import { later } from './base.ts'
import { fakeHost } from './host-fake.ts'

const temp = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'ec-spec-'))
  later(() => rmSync(dir, { recursive: true, force: true }))

  return dir
}
const fixtures = join(import.meta.dirname, 'fixtures/spec')
const textOf = (lines: ReturnType<typeof markdownLines>) => lines.map(line => line.cells.flatMap(one => one.segs.map(part => part.text)).join(''))

describe('INTENT.md', () => {
  const wanted = JSON.parse(readFileSync(join(fixtures, 'esperado.json'), 'utf8')) as Record<string, object>
  for (const [name, expected] of Object.entries(wanted)) {
    it(`lê ${name}`, () => {
      const text = readFileSync(join(fixtures, name), 'utf8')
      const { issues, bad: badIssues } = parseIssues(text)
      const { alerts, bad: badAlerts } = parseAlerts(text)
      assert.deepEqual({ intent: parseIntent(text), dependsOn: parseDependsOn(text), issues, badIssues, alerts, badAlerts }, expected)
    })
  }
})

describe('ordem das changes', () => {
  const change = (name: string, ...dependsOn: string[]) => ({ name, dependsOn }) as unknown as SpecChange

  it('aponta só quem está no ciclo, não quem espera por ele', () => {
    const { order, cycle } = buildOrder([change('a', 'b'), change('b', 'a'), change('c', 'a'), change('d')])
    assert.deepEqual(order, ['d'])
    assert.deepEqual([...cycle].sort(), ['a', 'b'])
  })
})

describe('atividade do agente', () => {
  it('acha a change no caminho, no comando e no patch', () => {
    const told = (tool: string, input: Record<string, unknown>) => {
      const one = changeOfCall(tool, input, 1)

      return one === undefined ? undefined : `${one.change}: ${one.what}`
    }
    assert.equal(told('edit', { path: '/r/openspec/changes/add-export/tasks.md' }), 'add-export: editando tasks.md')
    assert.equal(told('read', { path: 'openspec/changes/add-export/design.md' }), 'add-export: lendo design.md')
    assert.equal(told('patch', { patchText: '*** Begin Patch\n*** Update File: openspec/changes/fix-login/proposal.md\n@@' }), 'fix-login: editando proposal.md')
    assert.equal(told('shell', { command: 'openspec new change "fix-login"' }), 'fix-login: criando')
    assert.equal(told('shell', { command: 'openspec instructions apply --change add-export --json' }), 'add-export: implementando')
    assert.equal(told('read', { path: 'openspec/changes/archive/2026-01-01-velha/tasks.md' }), undefined)
    assert.equal(told('edit', { path: 'src/a.ts' }), undefined)
  })
  it('deixa de contar como em execução depois de 5 minutos', () => {
    const now = { change: 'a', what: '', at: 1000 }
    assert.equal(isRunning(now, 1000 + 5 * 60_000 - 1), true)
    assert.equal(isRunning(now, 1000 + 5 * 60_000), false)
  })
  it('apaga as pastas de sessão paradas há 7 dias, e só elas', async () => {
    const top = temp()
    const system: System = { ...nodeSystem, env: name => (name === 'XDG_RUNTIME_DIR' ? top : undefined) }
    const old = new Date(Date.now() - 8 * 24 * 3600_000)
    const place = async (session: string, fileAge?: Date) => {
      const path = activityFilePath(system, session)
      await system.fs.write(path, '{}')
      if (fileAge !== undefined) utimesSync(path, fileAge, fileAge)
      utimesSync(join(path, '..'), old, old)
    }
    await place('parada', old)
    // A pasta é antiga, mas o arquivo dela mudou agora.
    await place('viva')
    writeFileSync(join(runtimeDir(system), 'activity.json'), '{}')
    await cleanSessions(system)
    assert.deepEqual(readdirSync(runtimeDir(system)).sort(), ['activity.json', 'viva'])
  })
  it('o nome da sessão não sai da pasta', () => {
    assert.equal(activityFilePath({ env: () => '/run' }, '../../x'), '/run/opencode-ec-studio/______x/activity.json')
  })
})

describe('leituras', () => {
  it('nunca rodam duas ao mesmo tempo, e os pedidos do meio viram uma só', async () => {
    let now = 0
    let most = 0
    let count = 0
    const run = oneAtATime(async () => {
      count += 1
      most = Math.max(most, (now += 1))
      await new Promise(done => setTimeout(done, 5))
      now -= 1
    })
    await Promise.all([run(), run(), run(), run()])
    assert.deepEqual([most, count], [1, 2])
  })
})

describe('arquivos de uma change', () => {
  it('troca o arquivo de uma vez, com a permissão dele, e troca um link em vez de segui-lo', async () => {
    const dir = temp()
    const [file, link, out] = ['a.md', 'link.md', 'fora.md'].map(name => join(dir, name)) as [string, string, string]
    writeFileSync(file, 'um')
    chmodSync(file, 0o640)
    await nodeSystem.fs.write(file, 'dois')
    assert.equal(readFileSync(file, 'utf8'), 'dois')
    assert.equal(lstatSync(file).mode & 0o777, 0o640)
    writeFileSync(out, 'fora')
    symlinkSync(out, link)
    await nodeSystem.fs.write(link, 'novo')
    assert.equal(readFileSync(out, 'utf8'), 'fora')
    assert.deepEqual(readdirSync(dir).sort(), ['a.md', 'fora.md', 'link.md'])
  })
  it('recusa o que não está na lista, e o que um link leva para fora', async () => {
    const dir = temp()
    const root = join(dir, 'change')
    mkdirSync(join(root, 'specs'), { recursive: true })
    mkdirSync(join(dir, 'fora'))
    writeFileSync(join(dir, 'fora/spec.md'), 'segredo')
    writeFileSync(join(root, 'proposal.md'), 'texto')
    writeFileSync(join(root, 'notas.md'), 'x')
    symlinkSync(join(dir, 'fora'), join(root, 'specs/auth'))
    symlinkSync(join(dir, 'fora/spec.md'), join(root, 'design.md'))
    for (const name of ['notas.md', '../fora/spec.md', 'design.md', 'specs/auth/spec.md', 'tasks.md']) {
      assert.equal(await planningPath(nodeSystem, root, name), undefined, name)
      assert.equal(await readPlanning(nodeSystem, root, name), undefined, name)
    }
    assert.equal(await readPlanning(nodeSystem, root, 'proposal.md'), 'texto')
    // A própria pasta da change pode estar atrás de um link do projeto.
    symlinkSync(root, join(dir, 'atalho'))
    assert.equal(await readPlanning(nodeSystem, join(dir, 'atalho'), 'proposal.md'), 'texto')
    assert.ok(existsSync(join(dir, 'fora/spec.md')))
  })
  it('deixa links e nomes estranhos fora da lista', () => {
    const dir = (name: string, isLink = false) => ({ name, kind: 'dir' as const, isLink })
    const file = (name: string, isLink = false) => ({ name, kind: 'file' as const, isLink })
    assert.deepEqual(planningFiles([file('design.md', true), file('proposal.md'), dir('specs')], [dir('a b'), dir('zeta'), dir('auth')], { 'a b': [file('spec.md')], zeta: [file('spec.md')], auth: [file('spec.md')] }), [
      'proposal.md', 'specs/auth/spec.md', 'specs/zeta/spec.md',
    ])
  })
  it('não muda nada num texto sem diferença, nem com quebras misturadas', () => {
    assert.equal(toSave('a\r\nb\nc', 'a\nb\nc'), 'a\r\nb\nc')
    assert.equal(toSave('a\r\nb\r\n', 'a\nx'), 'a\r\nx\r\n')
    assert.equal(toSave('a\nb', 'a\nc'), 'a\nc')
  })
})

describe('Markdown no painel', () => {
  it('desenha títulos, listas, tarefas, código, links e tabelas sem os sinais', () => {
    const told = textOf(markdownLines('# Título\n\n- [x] feito\n- [ ] **falta** `isto`\n1. um\n> cita\n```sh\nnpm # x\n```\n[site](https://a.b)\n| a | b |\n|---|---|\n', 40))
    assert.equal(told[0], 'Título')
    assert.match(told[2]!, /^\S+ feito$/)
    assert.match(told[3]!, /^\S+ falta isto$/)
    assert.equal(told[4], '1. um')
    assert.equal(told[5], '│ cita')
    assert.deepEqual(told.slice(6, 9), ['╭─ sh', '│ npm # x', '╰─'])
    assert.equal(told[9], 'site (https://a.b)')
    assert.equal(told[10], '| a | b |')
  })
  it('quebra em palavras, recuando a continuação de uma lista, sem perder texto', () => {
    const words = 'uma linha **bem comprida** que não cabe em vinte colunas e umapalavraenormequenaocabesozinha'
    for (const width of [20, 46]) {
      const told = textOf(markdownLines(`- ${words}`, width))
      assert.ok(told.every(line => textWidth(line) <= width), told.join('\n'))
      assert.ok(told.slice(1).every(line => line.startsWith('  ')))
      assert.ok(markdownLines(words, width).every(line => line.cells[0]!.segs.every(part => part.text !== '')))
      assert.equal(told.join('').replace(/[\s•*]/g, ''), words.replace(/[\s*]/g, ''))
    }
  })
  it('aguenta um documento de 90 000 caracteres', () => {
    const text = '- [ ] **uma** tarefa com `código` e um texto que quebra em duas linhas\n'.repeat(1300).slice(0, 90_000)
    const start = performance.now()
    assert.ok(markdownLines(text, 46).length > 1300)
    assert.ok(performance.now() - start < 1000)
  })
})

describe('atualização da aba Specs', () => {
  const watched = () => {
    const fake = fakeHost({ run: argv => ({ stdout: argv[1] === 'list' && argv[2] === '--json' ? '{"changes":[],"root":{"path":"/app"}}' : '{}' }) })
    const ui = createUi(fake.host, { tab: 'spec' })
    let shown = true
    const specs = createRoot(() => {
      const core = createCore(fake.host, ui, () => false)

      return createSpecs(core, { isRepo: true, branch: 'main', branches: [] } as unknown as Repo, createAgent(core, async () => undefined), async () => undefined, () => shown)
    })
    later(specs.stop)

    return {
      ...fake, ui,
      hide: () => (shown = false),
      reads: () => fake.ran.filter(argv => argv.join(' ') === 'openspec list --json').length,
      act: (at: number) => fake.files.set(activityFilePath(fake.host, 's1'), JSON.stringify({ change: 'a', what: 'editando', at })),
    }
  }

  it('relê a cada 8 segundos à vista, e em até 2 depois de uma chamada do agente', async () => {
    const { tick, reads, act } = watched()
    await tick(2000)
    const start = reads()
    await tick(6000)
    assert.equal(reads(), start)
    await tick(16_000)
    assert.equal(reads(), start + 2)
    await tick(1000)
    act(1)
    await tick(2000)
    assert.equal(reads(), start + 3)
  })
  it('fora da vista só relê quando o agente mexe numa change', async () => {
    for (const how of ['outra aba', 'painel fechado']) {
      const { tick, reads, act, hide, ui } = watched()
      if (how === 'outra aba') ui.set({ tab: 'files' })
      else hide()
      await tick(30_000)
      assert.equal(reads(), 0, how)
      act(30_000)
      await tick(8000)
      assert.equal(reads(), 1, how)
    }
  })
})
