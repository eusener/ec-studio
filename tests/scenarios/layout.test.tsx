// Cenários de studio-pane-layout.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { ICON } from '../../src/icons.ts'
import { contrast, makeTones, themePaint } from '../../src/ui-kit.ts'
import { boot, conflicted, docked, withChange, workbench } from '../base.ts'
import { git, put } from '../harness.tsx'
import type { Studio } from '../harness.tsx'

const many = Object.fromEntries(Array.from({ length: 60 }, (_, at) => [`f${String(at).padStart(2, '0')}.ts`, 'x\n']))
const dirty = (dir: string) => put(dir, Object.fromEntries(Object.keys(many).map(name => [name, 'y\n'])))
/** As linhas do painel, sem os espaços do fim nem a linha de status do OpenCode, que o simulador põe ao lado. */
const rows = async (s: Studio) => (await s.frame()).split('\n').map(line => line.replace(/ (CODE|INSERT) · ec-studio *$/, '').trimEnd())

describe('studio-pane-layout', () => {
  it('studio-pane-layout · Abrir numa sessão', async () => {
    const { s } = await boot({ saved: { prefs: { tab: 'git' } } })
    await s.slash('ec-studio')
    await s.until(/Alterações/)
    assert.equal(s.panel()?.name, 'ec-studio')
    assert.equal(s.full(), false)
  })
  it('studio-pane-layout · Abrir na tela inicial', async () => {
    const { s } = await boot({ session: undefined })
    await s.key('<leader>j')
    await s.until(/CODE/)
    assert.equal(s.route().type, 'plugin')
    await s.key('q')
    assert.equal(s.route().type, 'home')
  })
  it('studio-pane-layout · Redimensionar', async () => {
    const { s } = await docked({ files: { 'um-nome-de-arquivo-bem-comprido-mesmo-para-caber-na-doca.ts': 'x\n', 'a.ts': 'x\n' }, width: 90 })
    assert.match(await s.frame(), /para-caber-na-doca\.ts/)
    s.setDock(46)
    await s.until(/1 Arq /)
    const all = await rows(s)
    assert.ok(all.every(line => line.length <= 46), all.join('\n'))
    assert.ok(all.some(line => /um-nome.*…/.test(line)))
    assert.ok(all.includes('─'.repeat(46)))
  })
  it('studio-pane-layout · Diff do OpenCode aberto', async () => {
    const { s } = await boot({ terminal: 160, session: undefined })
    s.setPanel({ name: 'diff', mine: false })
    s.setRoute({ type: 'session', sessionID: 's2' })
    await s.frame()
    await s.pause(300)
    assert.equal(s.panel()?.name, 'diff')
  })
  it('studio-pane-layout · Voltar depois do diff', async () => {
    const { s } = await docked({ files: { 'a.ts': 'x\n', 'b.ts': 'x\n', 'c.ts': 'x\n' }, prepare: dir => put(dir, { 'a.ts': 'y\n', 'b.ts': 'y\n', 'c.ts': 'y\n' }) })
    await s.key('3')
    await s.goTo(/M b\.ts/)
    s.setPanel({ name: 'diff', mine: false })
    s.setFocused(false)
    await s.frame()
    await s.key('<leader>j')
    await s.until(/❯ \S? ?M b\.ts/)
    assert.equal(s.panel()?.name, 'ec-studio')
  })
  it('studio-pane-layout · Repositório com mudanças', async () => {
    const { s } = await boot({
      files: { 'a.ts': 'x\n', 'b.ts': 'x\n', 'c.ts': 'x\n' },
      prepare: dir => {
        withChange(dir)
        put(dir, { 'openspec/changes/add-export/tasks.md': `## 1. Base\n\n${Array.from({ length: 9 }, (_, at) => `- [${at < 4 ? 'x' : ' '}] 1.${at + 1} T`).join('\n')}\n` })
        git(dir, 'commit', '-qam', 'tarefas')
        git(dir, 'clone', '-q', '--bare', '.', '../origem.git')
        git(dir, 'remote', 'add', 'origin', '../origem.git')
        git(dir, 'fetch', '-q', 'origin')
        git(dir, 'branch', '-q', '--set-upstream-to=origin/main')
        git(dir, 'commit', '-q', '--allow-empty', '-m', 'um')
        git(dir, 'commit', '-q', '--allow-empty', '-m', 'dois')
        put(dir, { 'a.ts': 'y\n', 'b.ts': 'y\n', 'c.ts': 'y\n' })
      },
    })
    await s.until(/add-export 4\/9/)
    const frame = await s.until(/main ↑2/)
    assert.match(frame, /3 alterados/)
    const summary = frame.slice(0, frame.indexOf('[+]')).split('\n').slice(0, -1)
    assert.ok(summary.length <= 8)
    assert.ok(summary.every(line => line.trimEnd().length <= 32))
  })
  it('studio-pane-layout · Clique no resumo', async () => {
    const { s } = await boot()
    await s.until(/ main/)
    await s.click('main')
    await s.until(/Em stage/)
    assert.equal(s.panel()?.name, 'ec-studio')
  })
  it('studio-pane-layout · Versão sem a aba Testes', async () => {
    const { s } = await docked({ width: 46 })
    const before = await s.frame()
    assert.match(before, /1 Arq .*2 Dif.*3 Git.*4 Spc.*5 Prj\s*\n/)
    assert.doesNotMatch(before, /Tst|Testes/)
    await s.key('6')
    assert.equal(await s.frame(), before)
    await s.key('0')
    assert.match(await s.until(/troca de aba/), /1-5 /)
  })
  it('studio-pane-layout · Troca de tema', async () => {
    const theme = (color: string) => ({ background: { base: '#101010' }, text: { action: { primary: { base: color } } } })
    const { s } = await docked({ theme: theme('#ff8800') })
    assert.equal(await s.colorOf('ec-studio'), '#ff8800')
    s.setTheme(theme('#00ddaa'))
    assert.equal(await s.colorOf('ec-studio'), '#00ddaa')
  })
  it('studio-pane-layout · Tema claro', () => {
    const light = { background: { base: '#fafafa' }, text: { base: '#aaaaaa', muted: '#dddddd', feedback: { success: { base: '#77ee77' } } } }
    const dark = { background: { base: '#101014' }, text: { base: '#444444', muted: '#333333', feedback: { error: { base: '#550000' } } } }
    for (const [theme, mode, ground] of [[light, 'light', '#fafafa'], [dark, 'dark', '#101014'], [undefined, 'light', '#ffffff'], [undefined, 'dark', '#0b0b10']] as const) {
      const { onBrand, ...tones } = makeTones(themePaint(theme, mode))
      for (const [name, color] of Object.entries(tones)) assert.ok(contrast(color, ground) >= 4.5, `${mode} ${name} ${color}`)
      assert.ok(contrast(onBrand, tones.brand) >= 4.5)
    }
  })
  it('studio-pane-layout · Painel em CODE', async () => {
    const { s } = await docked()
    const [first] = await rows(s)
    assert.match(first ?? '', /^── ec-studio v\d+\.\d+\.\d+ ─+\s+CODE\s+\S+ \[-\]$/)
    await s.key('escape')
    assert.doesNotMatch((await rows(s))[0] ?? '', /CODE|INSERT/)
  })
  it('studio-pane-layout · Painel estreito', async () => {
    const { s } = await docked({ width: 46 })
    assert.match((await rows(s))[1] ?? '', /^\s?1 Arq\s+2 Dif\s+3 Git\s+4 Spc\s+5 Prj$/)
    s.setDock(60)
    await s.until(/1 Arquivos\s+2 Diffs\s+3 Git\s+4 Specs\s+5 Projeto/)
  })
  for (const width of [46, 60, 100]) {
    it(`studio-pane-layout · Aba mais alta que a janela (${width} colunas)`, async () => {
      const { s } = await docked({ files: many, prepare: dirty, width, height: 24, terminal: 160 })
      await s.key('3')
      await s.until(/f00\.ts/)
      await s.key('g')
      await s.until(/principal/)
      const all = (await rows(s)).slice(0, 24)
      assert.equal(all[22], '─'.repeat(width))
      assert.match(all[23] ?? '', /0 ajuda$/)
      assert.doesNotMatch(all[23] ?? '', /\.ts/)
    })
  }
  it('studio-pane-layout · Descer além da janela', async () => {
    const { s } = await docked({ files: many, height: 20 })
    for (let at = 0; at < 31; at++) await s.key('j')
    assert.match(await s.frame(), /❯ .*f30\.ts/)
  })
  it('um menu aberto embaixo da última linha à mostra fica inteiro à vista', async () => {
    const { s } = await docked({ files: many, prepare: dir => { dirty(dir); git(dir, 'branch', 'outra') }, height: 22 })
    await s.key('3')
    await s.until(/f00\.ts/)
    await s.goTo(/.*outra|trocar/)
    await s.key('v')
    await s.until(/rebase/)
  })
  it('studio-pane-layout · Reabrir pela linha', async () => {
    const { s } = await docked({ files: { 'a.ts': 'x\n', 'b.ts': 'x\n', 'c.ts': 'x\n' }, prepare: dir => put(dir, { 'a.ts': 'y\n', 'b.ts': 'y\n', 'c.ts': 'y\n' }) })
    await s.key('3')
    await s.goTo(/M c\.ts/)
    await s.click('[-]')
    await s.until(/ec-studio \[\+\] \^x j abre/)
    await s.click('[+]')
    await s.until(/❯ \S? ?M c\.ts/)
  })
  it('studio-pane-layout · Terminal estreito', async () => {
    const { s } = await boot({ terminal: 120 })
    await s.pause(300)
    assert.equal(s.panel(), undefined)
    assert.match(await s.frame(), /ec-studio \[\+\] \^x j abre/)
  })
  it('abre sozinho com espaço, e o foco fica no prompt', async () => {
    const { s } = await boot({ terminal: 160 })
    await s.until(() => s.panel()?.name === 'ec-studio')
    assert.equal(s.focused(), false)
  })
  it('studio-pane-layout · Sessão recolhida', async () => {
    const saved = {}
    const { s } = await boot({ terminal: 160, saved })
    await s.until(() => s.panel() !== undefined)
    await s.key('<leader>j')
    await s.key('-')
    const again = await boot({ terminal: 160, saved })
    await again.s.pause(300)
    assert.equal(again.s.panel(), undefined)
  })
  it('studio-pane-layout · Comando ausente', async () => {
    const path = process.env.PATH
    process.env.PATH = '/usr/bin:/bin'
    try {
      const { s } = await docked()
      await s.key('4')
      await s.until(/npm i -g @fission-ai\/openspec/)
      await s.key('3')
      await s.until(/Em stage/)
    } finally {
      process.env.PATH = path
    }
  })
  it('studio-pane-layout · Erro ao desenhar uma aba', async () => {
    const { s } = await docked()
    const glyph = Object.getOwnPropertyDescriptor(ICON, 'trees')!
    Object.defineProperty(ICON, 'trees', { configurable: true, get: () => { throw new Error('quebrou') } })
    try {
      await s.key('3')
      const frame = await s.until(/esta aba falhou ao desenhar/)
      assert.match(frame, /ec-studio v/)
      assert.match(frame, /0 ajuda/)
      await s.key('1')
      await s.until(/a\.ts/)
    } finally {
      Object.defineProperty(ICON, 'trees', glyph)
    }
  })
  it('studio-pane-layout · Abrir na aba Diffs', async () => {
    const { s } = await docked({ files: { 'src/a.ts': 'um\n', 'b.ts': 'x\n' }, prepare: dir => put(dir, { 'src/a.ts': 'dois\n', 'b.ts': 'y\n' }) })
    await s.key('2')
    await s.goTo(/src\/a\.ts/)
    await s.key('.')
    const frame = await s.until(/\+dois/)
    assert.equal(s.full(), true)
    assert.match(frame, /❯ .*src\/a\.ts.* │ /)
  })
  it('studio-pane-layout · Cursor move o detalhe', async () => {
    const { s } = await workbench({ files: { 'a.ts': 'texto de a\n', 'b.ts': 'texto de b\n' }, terminal: 140 })
    await s.goTo(/a\.ts/)
    await s.until(/│.*texto de a/)
    await s.key('j')
    await s.until(/│.*texto de b/)
  })
  it('studio-pane-layout · Terminal estreito (Workbench em 90 colunas)', async () => {
    const { s } = await workbench({ files: { 'a.ts': 'texto de a\n' }, terminal: 90, height: 40 })
    await s.goTo(/a\.ts/)
    await s.until(/texto de a/)
    const all = await rows(s)
    const list = all.findIndex(line => /❯ .*a\.ts/.test(line))
    const rule = all.findIndex((line, at) => at > list && line === '─'.repeat(90))
    const detail = all.findIndex(line => line.includes('texto de a'))
    assert.ok(list < rule && rule < detail, all.join('\n'))
  })
  it('studio-pane-layout · Fechar com esc', async () => {
    const { s } = await docked({ files: { 'a.ts': 'x\n', 'b.ts': 'x\n' } })
    await s.goTo(/b\.ts/)
    await s.key('.')
    assert.equal(s.full(), true)
    await s.key('escape')
    assert.equal(s.full(), false)
    assert.equal(s.focused(), false)
    assert.deepEqual(s.route(), { type: 'session', sessionID: 's1' })
    await s.key('<leader>j')
    await s.until(/❯ .*b\.ts/)
  })
  it('studio-pane-layout · Stash pelo clique', async () => {
    for (const how of ['clique', 'tecla']) {
      const { s, dir } = await docked({ prepare: one => put(one, { 'a.ts': 'dois\n' }) })
      await s.key('3')
      await s.until(/stash \(w\)/)
      if (how === 'clique') await s.click('stash (w)')
      else await s.key('w')
      await s.until(/árvore limpa/)
      assert.match(git(dir, 'stash', 'list'), /stash@\{0\}/)
    }
  })
  it('trocar de sessão na mesma pasta guarda a aba e o cursor', async () => {
    const { s } = await docked({ location: '/', files: { 'a.ts': 'x\n', 'b.ts': 'x\n' } })
    await s.goTo(/b\.ts/)
    s.setUnknown('s2')
    s.setRoute({ type: 'session', sessionID: 's2' })
    await s.frame()
    s.setUnknown('')
    await s.frame()
    await s.until(/❯ .*b\.ts/)
  })
  it('um conflito aparece no resumo', async () => {
    const { s } = await boot({ prepare: conflicted() })
    await s.until(/1 em conflito/)
  })
})
