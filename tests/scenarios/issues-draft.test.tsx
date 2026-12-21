// Cenários de github-issues: a issue nova, da sub-aba e de uma change, e o número dela no INTENT.md.
import assert from 'node:assert/strict'
import { chmodSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'

import { docked, later } from '../base.ts'
import type { Given } from '../base.ts'
import { HUB_LIST, HUB_RECENT, clis, hub, issue, json, onIssues, remotes } from '../forge-base.ts'
import type { Rule } from '../forge-base.ts'
import type { Studio } from '../harness.tsx'
import { FULL, specs, withChanges } from '../spec-base.ts'
import type { ChangeFiles } from '../spec-base.ts'

const create = (title: string, more: object = {}): Rule => [
  ['gh', 'issue', 'create', '-R', 'acme/app', `--title=${title}`, '--body-file=*'], { stdout: 'https://github.com/acme/app/issues/13\n', ...more },
]
const DENIED = { exitCode: 1, stdout: '', stderr: 'HTTP 403: Resource not accessible\nmais\n' }
const told = (s: Studio, what: RegExp) => s.until(() => s.toasts.some(one => what.test(one)))
const open = async (s: Studio) => {
  await s.key('a')
  await s.until(/Enter confirma/)
}
const draft = async (s: Studio, text: string) => {
  await open(s)
  const [first = '', ...rest] = text.split('\n')
  await s.type(first)
  for (const line of rest) {
    s.screen.mockInput.pressKey('j', { ctrl: true })
    await s.type(line)
  }
  await s.key('return')
}
const onChange = async (changes: Record<string, ChangeFiles>, rules: readonly Rule[], more: Given = {}, missing: string[] = []) => {
  const cli = clis(rules, missing)
  const { s, dir } = await docked({ width: 100, terminal: 220, ...more, prepare: made => (remotes()(made), withChanges(changes)(made)) })
  await specs(s, new RegExp(`❯ [^\\n]*(${Object.keys(changes).join('|')})`))

  return { s, dir, cli, intent: (name = 'add-export') => join(dir, `openspec/changes/${name}/INTENT.md`) }
}
const EXPORT: ChangeFiles = { ...FULL, intent: 'Exportar o relatório em CSV.' }

describe('github-issues: issue nova', () => {
  it('github-issues · Guardar sem publicar', async () => {
    const { s, cli } = await onIssues({ rules: hub(issue(3)) })
    await draft(s, 'Exportar em CSV\n\nPrecisamos do relatório em CSV.')
    const frame = await s.until(/publicar issue/)
    assert.match(frame.replace(/\s+/g, ' '), /publicar issue "Exportar em CSV" em acme\/app\? a de novo/)
    assert.match(frame, /CODE/)
    assert.equal(cli.count('gh issue create'), 0)
  })
  it('github-issues · Desistir da issue', async () => {
    const { s, cli } = await onIssues({ rules: hub(issue(3)) })
    await draft(s, 'Exportar em CSV')
    await s.until(/publicar issue/)
    await s.key('j')
    await s.until(/rascunho guardado: Exportar em CSV/)
    await open(s)
    assert.match(await s.frame(), /Exportar em CSV/)
    assert.equal(cli.count('gh issue create'), 0)
  })
  it('github-issues · Título longo demais', async () => {
    const { s } = await onIssues({ rules: hub(issue(3)) })
    await draft(s, 'x'.repeat(300))
    await told(s, /o título passa de 256 caracteres/)
    assert.doesNotMatch(await s.frame(), /publicar/)
  })
  it('github-issues · Título vazio', async () => {
    const { s } = await onIssues({ rules: hub(issue(3)) })
    await draft(s, '\n  \n')
    await told(s, /falta o título/)
    assert.doesNotMatch(await s.frame(), /publicar/)
  })
  it('github-issues · Issue criada', async () => {
    const { s, cli } = await onIssues({ rules: [...hub(issue(3)), create('Exportar em CSV')] })
    await s.key('f')
    await s.until(/Enter confirma/)
    await s.type('Issue')
    await s.key('return')
    await s.until(/filtro: Issue/)
    await draft(s, 'Exportar em CSV\n\nPrecisamos do relatório em CSV.')
    await s.until(/publicar issue/)
    cli.answer([...hub(issue(3), issue(13, { title: 'Exportar em CSV' })), create('Exportar em CSV')])
    await s.key('a')
    await told(s, /issue #13 criada/)
    assert.doesNotMatch(await s.until(/❯ #13 Exportar em CSV/), /filtro:|rascunho/)
    assert.deepEqual(cli.calls().filter(one => one.argv[2] === 'create').map(one => one.body), ['Precisamos do relatório em CSV.'])
    await open(s)
    assert.match(await s.frame(), /título na primeira linha/)
  })
  it('github-issues · a durante a criação', async () => {
    const { s, cli } = await onIssues({ rules: [...hub(issue(3)), create('T', { wait: 500 })] })
    await draft(s, 'T')
    await s.until(/publicar issue/)
    void s.key('a')
    await s.until(/criando a issue em acme\/app/)
    await s.key('a')
    await s.key('a')
    await told(s, /issue #13 criada/)
    assert.equal(cli.count('gh issue create'), 1)
    assert.doesNotMatch(await s.frame(), /Enter confirma/)
  })
  it('github-issues · Sem permissão', async () => {
    const { s } = await onIssues({ rules: [...hub(issue(3)), create('T', DENIED)] })
    await draft(s, 'T')
    await s.until(/publicar issue/)
    await s.key('a')
    await told(s, /HTTP 403: Resource not accessible$/)
    await s.until(/rascunho guardado: T/)
    await s.until(() => s.frame().then(frame => !frame.includes('criando')))
    await open(s)
    assert.match(await s.frame(), /^\s*T\s*$/m)
  })
  it('github-issues · Tempo esgotado com issue criada', async () => {
    const recent = (title: string): Rule => [HUB_RECENT, json([{ number: 13, title, createdAt: new Date(Date.now() - 60_000).toISOString() }])]
    const lost = create('Exportar em CSV', { exitCode: 1, stdout: '', stderr: 'Post "https://api.github.com/graphql": net/http: request canceled (Client.Timeout exceeded)\n' })
    const { s, cli } = await onIssues({ rules: [...hub(issue(3)), lost, recent('Outra')] })
    await draft(s, 'Exportar em CSV')
    await s.until(/publicar issue/)
    await s.key('a')
    // Antes de a issue existir, é uma falha: o texto fica.
    await told(s, /Timeout exceeded/)
    await s.until(/rascunho guardado/)
    await s.until(() => s.frame().then(frame => !frame.includes('criando')))
    cli.answer([...hub(issue(13, { title: 'Exportar em CSV' })), lost, recent('Exportar em CSV')])
    await open(s)
    await s.key('return')
    await s.until(/publicar issue/)
    await s.key('a')
    await told(s, /issue #13 criada/)
    await s.until(/❯ #13/)
    await open(s)
    assert.match(await s.frame(), /título na primeira linha/)
    assert.equal(cli.count('gh issue create'), 2)
  })
  it('quem o texto menciona aparece na pergunta', async () => {
    const { s } = await onIssues({ rules: hub(issue(3)), width: 100, terminal: 220 })
    await draft(s, 'Avisar @ana e a@b.com')
    assert.match(await s.until(/publicar issue/), /a de novo · menciona @ana/)
  })
})

describe('github-issues: issue de uma change', () => {
  it('github-issues · Campo preenchido', async () => {
    const { s, cli, intent } = await onChange({ 'add-export': EXPORT }, hub(issue(3)))
    writeFileSync(intent(), readFileSync(intent(), 'utf8').replace('# Intent: add-export', '# Intent: Exportar relatório'))
    await open(s)
    assert.match(await s.frame(), /Exportar relatório\s*\n\s*\n\s+## Objetivo\s*\n\s*\n\s+Exportar o relatório em CSV\./)
    assert.equal(cli.count('gh issue create'), 0)
  })
  it('github-issues · Change sem INTENT.md', async () => {
    const { s } = await onChange({ 'fix-login': { bare: true } }, [...hub(issue(3)), create('fix-login')])
    await open(s)
    await s.key('return')
    assert.match(await s.until(/publicar issue/), /publicar issue "fix-login" em acme\/app e ligar a fix-login\? a de novo/)
  })
  it('github-issues · Sem gh na change', async () => {
    const { s } = await onChange({ 'add-export': EXPORT }, [], {}, ['gh'])
    await s.key(']')
    await s.until(/Artefatos/)
    await s.key('a')
    await told(s, /`gh` não encontrado/)
    assert.doesNotMatch(await s.frame(), /Enter confirma/)
  })
  it('github-issues · Lista inline', async () => {
    const { s, cli, intent } = await onChange({ 'add-export': { ...EXPORT, head: 'issues: [12]' } }, [...hub(issue(12)), create('add-export')])
    const before = readFileSync(intent(), 'utf8')
    await open(s)
    await s.key('return')
    await s.until(/e ligar a add-export\? a de novo/)
    await s.key('a')
    await told(s, /issue #13 criada$/)
    assert.equal(readFileSync(intent(), 'utf8'), before.replace('issues: [12]', 'issues: [12, 13]'))
    assert.match(await s.until(/#12 #13/), /❯ .*nova issue|Changes/)
    assert.match(cli.calls().find(one => one.argv[2] === 'create')?.body ?? '', /^## Objetivo\n\nExportar o relatório em CSV\.\n\nChange do OpenSpec: `add-export`$/)
  })
  it('a lista YAML ganha um item, com as quebras de linha do arquivo', async () => {
    const { s, intent } = await onChange({ 'add-export': { ...EXPORT, head: 'issues:\n  - 12\ndepends_on: []' } }, [...hub(issue(12)), create('add-export')])
    writeFileSync(intent(), readFileSync(intent(), 'utf8').replace(/\n/g, '\r\n'))
    await open(s)
    await s.key('return')
    await s.until(/a de novo/)
    await s.key('a')
    await told(s, /issue #13 criada$/)
    assert.ok(readFileSync(intent(), 'utf8').includes('issues:\r\n  - 12\r\n  - 13\r\ndepends_on: []\r\n'))
  })
  it('github-issues · Seleção trocada durante a criação', async () => {
    const { s, intent } = await onChange({ 'add-export': EXPORT, 'fix-login': FULL }, [...hub(issue(3)), create('add-export', { wait: 700 })])
    await s.goTo(/add-export/)
    await open(s)
    await s.key('return')
    await s.until(/ligar a add-export/)
    void s.key('a')
    await s.until(/criando a issue/)
    await s.goTo(/fix-login/)
    await told(s, /issue #13 criada$/)
    assert.match(readFileSync(intent(), 'utf8'), /issues: \[13\]/)
    assert.doesNotMatch(readFileSync(intent('fix-login'), 'utf8'), /13/)
    assert.match(await s.until(/#13/), /❯ fix-login/)
  })
  it('github-issues · Substituir rascunho', async () => {
    const { s } = await onIssues({ rules: hub(issue(3)), prepare: [withChanges({ 'add-export': EXPORT })], width: 100, terminal: 220 })
    await draft(s, 'Da sub-aba')
    await s.until(/publicar issue/)
    await s.key(']')
    await s.until(/add-export/)
    await s.key('a')
    await s.until(/substituir rascunho\? a de novo/)
    assert.doesNotMatch(await s.frame(), /Enter confirma/)
    await s.key('a')
    const frame = await s.until(/Enter confirma/)
    assert.match(frame, /Exportar o relatório em CSV\./)
    assert.doesNotMatch(frame, /Da sub-aba/)
  })
  const publish = async (s: Studio) => {
    await open(s)
    await s.key('return')
    await s.until(/ligar a add-export/)
    await s.key('a')
    await told(s, /issue #13 criada/)
  }
  const TODO = /#13 criada: acrescente 13 em issues do INTENT\.md/
  it('github-issues · Forma não reconhecida', async () => {
    const { s, intent } = await onChange({ 'add-export': { ...EXPORT, head: 'issues: 12 # ver depois' } }, [...hub(issue(12)), create('add-export')])
    const before = readFileSync(intent(), 'utf8')
    await publish(s)
    assert.equal(readFileSync(intent(), 'utf8'), before)
    await s.until(TODO)
    // A linha fica até o número entrar.
    writeFileSync(intent(), before.replace('issues: 12 # ver depois', 'issues: [12, 13]'))
    await s.key('r')
    await s.until(() => s.frame().then(frame => !TODO.test(frame) && frame.includes('#12 #13')))
  })
  it('github-issues · Falha ao gravar', async () => {
    const { s, dir } = await onChange({ 'add-export': EXPORT }, [...hub(issue(3)), create('add-export')])
    const folder = join(dir, 'openspec/changes/add-export')
    chmodSync(folder, 0o555)
    later(() => chmodSync(folder, 0o755))
    await publish(s)
    await s.until(TODO)
  })
  it('github-issues · INTENT.md em edição', async () => {
    const { s, intent } = await onChange({ 'add-export': EXPORT }, [...hub(issue(3)), create('add-export', { wait: 700 })])
    const before = readFileSync(intent(), 'utf8')
    await open(s)
    await s.key('return')
    await s.until(/ligar a add-export/)
    void s.key('a')
    await s.until(/criando a issue/)
    await s.key(']')
    await s.until(/Artefatos/)
    await s.goTo(/. intent/)
    await s.key('l')
    await s.until(/editar aqui \(i\)/)
    await s.key('i')
    await s.until(/INSERT/)
    await told(s, /issue #13 criada: #13 precisa entrar em issues do INTENT\.md de add-export à mão/)
    assert.equal(readFileSync(intent(), 'utf8'), before)
  })
  it('sem o número na resposta, a change pede para conferir', async () => {
    const { s } = await onChange({ 'add-export': EXPORT }, [...hub(issue(3)), create('add-export', { stdout: 'criada\n' })])
    await open(s)
    await s.key('return')
    await s.until(/ligar a add-export/)
    await s.key('a')
    await s.until(/issue criada sem número/)
  })
  it('github-issues · Sem change selecionada', async () => {
    const { s } = await docked({ prepare: withChanges({}), width: 100, terminal: 220 })
    await s.key('4')
    const frame = await s.until(/nenhuma change ativa/)
    assert.doesNotMatch(frame, /a nova issue/)
    assert.match(frame, /n nova change/)
  })
  it('nas Changes e no Detalhe, o rodapé e a ajuda mostram a', async () => {
    const { s } = await onChange({ 'add-export': EXPORT }, [], { width: 140, terminal: 260 })
    assert.match(await s.frame(), /a nova issue/)
    await s.key(']')
    await s.until(/Artefatos/)
    assert.match(await s.frame(), /a nova issue/)
  })
  it('github-issues · a na ajuda', async () => {
    const { s, cli } = await onIssues({ rules: hub(issue(3)), height: 80 })
    await s.key('0')
    const frame = await s.until(/Aba Specs/)
    assert.match(frame, /\ba\s+nova issue/)
    for (const words of [/\bo\s+abre a issue/, /\bc\s+comenta na issue/, /\bx\s+executa a change; nas/, /\bn\s+propõe uma nova/, /\bf\s+filtra as changes; nas/]) assert.match(frame, words)
    assert.equal(cli.count(HUB_LIST), 1)
  })
})
