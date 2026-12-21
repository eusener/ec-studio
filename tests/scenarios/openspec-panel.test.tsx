// Cenários de openspec-panel: changes, detalhe, dependências e as ações delas.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { describe, it } from 'node:test'

import { ICON } from '../../src/icons.ts'
import { docked } from '../base.ts'
import { git, put } from '../harness.tsx'
import type { Studio } from '../harness.tsx'
import { FULL, TASKS, activity, changeFiles, programs, specs, withChanges } from '../spec-base.ts'

const REVIEW = '- [x] Respondida\n- [ ] **[importante]** Qual o separador?\n- [ ] E o cabeçalho?\n'
/** A mesma conferência num painel estreito e num largo. */
const both = async (prepare: (dir: string) => void, check: (s: Studio, width: number) => Promise<void>) => {
  for (const width of [46, 100]) {
    const { s } = await docked({ prepare, width, terminal: 220 })
    await check(s, width)
  }
}

describe('openspec-panel · Changes', () => {
  it('mostra barra, chips, revisão, cadeado e issues em 46 e 100 colunas', async () => {
    const prepare = withChanges({
      'add-export': { ...FULL, head: 'issues: [12, 15]\ndepends_on: [fix-login]', review: REVIEW },
      'fix-login': FULL,
      nova: { bare: true },
    })
    await both(prepare, async s => {
      const frame = await specs(s, /fix-login/)
      assert.match(frame, new RegExp(`add-export\\s+${ICON.lock} bloqueada`))
      assert.match(frame, new RegExp(`█████░░░░░ 1/2 IPSDT ${ICON.review}2 ${ICON.issue} #12 #15`))
      assert.match(frame, new RegExp(`1/2 IPSDT ${ICON.review}${ICON.check}`))
      assert.match(frame, new RegExp(`sem tarefas IPSDT ${ICON.review}–`))
    })
  })
  it('openspec-panel · Change em execução', async () => {
    const { s } = await docked({ prepare: withChanges({ 'add-export': FULL, zeta: FULL }) })
    activity('zeta', 'lendo tasks.md', 10 * 60_000)
    await specs(s, /zeta/)
    activity('add-export', 'editando tasks.md')
    const frame = await s.until(/editando tasks\.md/)
    assert.match(frame, new RegExp(`add-export\\s+${ICON.dot} em execução`))
    assert.ok(frame.indexOf('add-export') < frame.indexOf('zeta'))
    activity('zeta', 'implementando')
    const next = await s.until(/implementando/)
    assert.ok(next.search(/zeta\s+\S+ em execução/) < next.search(/add-export\s+│?/), next)
  })
  it('openspec-panel · Atividade antiga', async () => {
    const { s } = await docked({ prepare: withChanges({ 'add-export': FULL }) })
    activity('add-export', 'editando tasks.md', 5 * 60_000 - 2500)
    await specs(s, /em execução/)
    await s.until(() => s.frame().then(frame => !frame.includes('em execução')))
  })
  it('a atividade de outra sessão não aparece aqui', async () => {
    const { s } = await docked({ prepare: withChanges({ 'add-export': FULL }) })
    activity('add-export', 'editando tasks.md', 0, 's2')
    await specs(s, /add-export/)
    await s.pause(2300)
    assert.doesNotMatch(await s.frame(), /em execução/)
    s.setRoute({ type: 'session', sessionID: 's2' })
    await s.until(/em execução/)
  })
  it('openspec-panel · Change criada pelo agente', async () => {
    const { s, dir } = await docked({ prepare: withChanges({ 'add-export': FULL }) })
    await specs(s, /add-export/)
    put(dir, changeFiles('fix-login'))
    const start = Date.now()
    activity('fix-login', 'criando')
    await s.until(/fix-login[^]*criando/)
    assert.ok(Date.now() - start < 5000)
  })
  it('f filtra pelo nome', async () => {
    const { s } = await docked({ prepare: withChanges({ 'add-export': FULL, 'fix-login': FULL }) })
    await specs(s, /fix-login/)
    await s.key('f')
    await s.until(/Enter confirma/)
    await s.type('LOG')
    await s.key('return')
    assert.doesNotMatch(await s.until(/filtro: LOG/), /add-export/)
  })
})

describe('openspec-panel · Detalhe e Deps', () => {
  it('openspec-panel · Change revisada com perguntas abertas', async () => {
    const prepare = withChanges({
      'add-export': {
        ...FULL,
        head: 'depends_on: [fix-login]\nissues: [12, abc]\nalerts: [dependabot#1]',
        review: REVIEW,
        tasks: '## 1. Pronta\n\n- [x] 1.1 Escondida\n\n## 2. Resto\n\n- [ ] 2.1 Falta isto\n',
      },
      'fix-login': FULL,
    })
    await both(dir => {
      prepare(dir)
      git(dir, 'branch', 'feat/add-export')
    }, async s => {
      await specs(s, /fix-login/)
      await s.goTo(/add-export/)
      await s.key('l')
      const frame = await s.until(/Artefatos/)
      for (const text of ['Objetivo de add-export.', 'depende de fix-login', '#12', 'ignorado em issues: abc', 'alertas dependabot#1', 'feat/add-export', '1/2', 'tasks ⇐ specs, design', '2 aberta(s)', 'Qual o separador?', 'E o cabeçalho?', 'Falta isto']) {
        assert.ok(frame.replace(/\s+/g, ' ').includes(text), `${text}\n${frame}`)
      }
      assert.doesNotMatch(frame, /Escondida/)
    })
  })
  it('openspec-panel · Ciclo', async () => {
    await both(withChanges({ a: { ...FULL, head: 'depends_on: [b]' }, b: { ...FULL, head: 'depends_on: [a, sumida]' }, c: { ...FULL, specs: { outra: TASKS } } }), async s => {
      await specs(s, /sem tarefas|1\/2/)
      await s.click('Deps')
      const frame = await s.until(/Ordem sugerida/)
      assert.match(frame, /ciclo: (a ⇄ b|b ⇄ a)/)
      assert.match(frame, /⇐ \S+ sumida\s+não encontrada/)
      assert.match(frame, /⇐ \S+ b\s+em andamento/)
      assert.match(frame, /⇒ bloqueia/)
      assert.match(frame, /1\. c/)
      assert.match(frame, /accounts: (a, b|b, a)/)
      assert.match(frame, /tasks\s+⇐ specs \+ design/)
    })
  })
  it('uma dependência arquivada não bloqueia', async () => {
    const { s } = await docked({
      prepare: dir => {
        withChanges({ nova: { ...FULL, head: 'depends_on: [velha]' } })(dir)
        put(dir, { 'openspec/changes/archive/2026-01-01-velha/proposal.md': '# x\n' })
      },
    })
    assert.doesNotMatch(await specs(s, /nova/), /bloqueada/)
    await s.click('Deps')
    await s.until(/velha\s+arquivada/)
  })
  it('lembra a sub-aba na sessão', async () => {
    const { s } = await docked({ prepare: withChanges({ a: FULL }) })
    await specs(s, /1\/2/)
    await s.key('[')
    await s.key('[')
    await s.until(/Ordem sugerida/)
    await s.key('1')
    await s.until(/a\.ts/)
    await s.key('4')
    await s.until(/Ordem sugerida/)
  })
})

describe('openspec-panel · Ações', () => {
  const asked = (s: Studio, skill: string, change: string) => s.sent.filter(one => one.text.includes(skill) && one.text.includes(`"${change}"`)).length

  it('openspec-panel · Executar com dependência pendente', async () => {
    const { s } = await docked({ prepare: withChanges({ 'add-export': { ...FULL, head: 'depends_on: [fix-login]' }, 'fix-login': FULL }) })
    await specs(s, /fix-login/)
    await s.goTo(/add-export/)
    await s.key('x')
    await s.until(/executar\? x de novo/)
    assert.equal(s.sent.length, 0)
    await s.key('x')
    await s.until(() => asked(s, 'openspec-apply-change', 'add-export') === 1)
    assert.equal(s.prompt.text, '')
  })
  it('openspec-panel · Arquivar', async () => {
    const { s } = await docked({ prepare: withChanges({ 'add-export': FULL }) })
    await specs(s, /1\/2/)
    await s.key('z')
    await s.until(/arquivar\? z de novo/)
    assert.equal(s.sent.length, 0)
    await s.key('z')
    await s.until(() => asked(s, 'openspec-archive-change', 'add-export') === 1)
  })
  it('nova change envia o texto do campo direto', async () => {
    const { s } = await docked({ prepare: withChanges({}) })
    await specs(s, /nenhuma change ativa/)
    await s.key('n')
    await s.until(/Enter confirma/)
    await s.type('exportar em CSV')
    await s.key('return')
    await s.until(() => s.sent.some(one => one.text.includes('openspec-propose') && one.text.includes('exportar em CSV')))
    assert.equal(s.prompt.text, '')
  })
  it('openspec-panel · Validar com erro', async () => {
    const { s } = await docked({ prepare: withChanges({ ruim: { ...FULL, specs: { auth: '## ADDED Requirements\n\n### Requirement: Sem cenário\nO sistema SHALL fazer.\n' } } }) })
    await specs(s, /1\/2/)
    await s.key('y')
    await s.until(() => s.toasts.some(one => /ruim: \d+ problema\(s\) — .*scenario/i.test(one)))
    assert.equal(s.sent.length, 0)
  })
  it('openspec-panel · Branch inexistente', async () => {
    const { s, dir } = await docked({ prepare: withChanges({ 'add-export': FULL }) })
    await specs(s, /1\/2/)
    const base = git(dir, 'rev-parse', 'HEAD')
    await s.key('b')
    await s.until(() => git(dir, 'branch', '--show-current') === 'feat/add-export')
    assert.equal(git(dir, 'rev-parse', 'HEAD'), base)
    assert.equal(s.sent.length, 0)
  })
  it('openspec-panel · Árvore suja impede a troca', async () => {
    const { s, dir } = await docked({
      prepare: dir => {
        withChanges({ 'add-export': FULL })(dir)
        git(dir, 'switch', '-qc', 'feat/add-export')
        put(dir, { 'a.ts': 'outra\n' })
        git(dir, 'commit', '-qam', 'outra')
        git(dir, 'switch', '-q', 'main')
        put(dir, { 'a.ts': 'minha\n' })
      },
    })
    await specs(s, /1\/2/)
    await s.key('b')
    await s.until(() => s.toasts.some(one => /trocar branch: \S+: .+/.test(one) && !one.includes('\n')))
    assert.equal(git(dir, 'branch', '--show-current'), 'main')
  })
})

describe('openspec-panel · Falhas', () => {
  it('openspec-panel · Projeto sem OpenSpec', async () => {
    const { s } = await docked()
    await s.key('4')
    const frame = await s.until(/openspec init/)
    assert.doesNotMatch(frame, /Changes|Detalhe|Docs|Deps/)
    // Só as issues existem sem OpenSpec.
    await s.key(']')
    assert.doesNotMatch(await s.frame(), /openspec init/)
    await s.key(']')
    await s.until(/openspec init/)
  })
  it('openspec-panel · openspec list com erro', async () => {
    programs({ openspec: 'echo "Error: config quebrada" >&2; echo "segunda linha" >&2; exit 1' })
    const { s } = await docked()
    await s.key('4')
    const frame = await s.until(/openspec doctor/)
    assert.match(frame, /Error: config quebrada/)
    assert.doesNotMatch(frame, /segunda linha/)
  })
  it('um store que esta máquina não conhece não passa por projeto sem OpenSpec', async () => {
    const { s } = await docked({ files: { 'openspec/config.yaml': 'schema: spec-driven\nstore: nao-existe\n' } })
    await s.key('4')
    assert.match(await s.until(/openspec doctor/), /nao-existe/)
  })
  it('sem o CLI, mostra como instalar', async () => {
    const gitPath = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim()
    programs({ git: `exec ${gitPath} "$@"` }, true)
    const { s } = await docked()
    await s.key('4')
    await s.until(/npm i -g @fission-ai\/openspec/)
  })
})
