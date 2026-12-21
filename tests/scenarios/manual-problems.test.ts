// Cenários de manual-problem-issues: o botão, a lista, a identidade, a issue de um problema e os rótulos.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it } from 'node:test'

import type { Ran } from '../../src/exec.ts'
import { MARK_ROOM, fnv64, linksOf, markOf, problemDraft, problemId, problemsOf } from '../../src/issues/manual-problems.ts'
import { EIGHT, fakeHub, manual, module, onIssues, onProblems, problem } from '../manual-base.ts'
import type { Given, Opened } from '../manual-base.ts'

const GIT = 'Descartar um arquivo marcado com git add -N o deixa com 0 byte'
const three = module('03', { titulo: 'Git: status, commit e sincronização', arquivo: '03-git.html', problemas: { Crítica: [problem(GIT, 'mods/ec-studio/hooks/git.ts:408')] } })
const ONE = manual([three])
const ID = problemId('03', GIT)
const DENIED = { exitCode: 1, stderr: 'HTTP 403: Resource not accessible\nmais\n' }
const last = (made: Opened) => made.toasts.at(-1) ?? ''
const said = (made: Opened, what: RegExp) => assert.ok(made.toasts.some(one => what.test(one)), made.toasts.join(' | '))
/** `a`, o Enter e o `a` que publica. */
const publish = async (made: Opened) => {
  await made.key('a')
  await made.enter(made.fieldText())
  await made.key('a')
}
const failing = (start: string, ran: Partial<Ran>) => (_: unknown, words: string) => (words.startsWith(start) ? ran : undefined)

describe('manual-problem-issues: botão', () => {
  it('manual-problem-issues · Manual com problemas', async () => {
    const made = await onIssues({ panel: manual([module('01', { problemas: { Alta: Array.from({ length: 170 }, (_, at) => problem(`p${at}`)) } })]) })
    assert.match(made.text(), /problemas do manual \(170\)/)
    assert.equal(made.hint('m'), 'problemas do manual')
  })
  it('manual-problem-issues · Projeto com manual', async () => {
    const made = await onIssues({ panel: ONE })
    await made.key('0')
    assert.match(made.text(), /^\s*m\s+nas Issues: os problemas do manual/m)
  })
  it('manual-problem-issues · Projeto sem manual', async () => {
    const made = await onIssues()
    assert.doesNotMatch(made.text(), /problemas do manual/)
    await made.key('m')
    assert.match(made.text(), /nova issue \(a\)/)
    await made.key('0')
    assert.doesNotMatch(made.text(), /problemas do manual/)
  })
  it('manual-problem-issues · Manual sem problemas', async () => {
    const made = await onIssues({ panel: manual([module('01')]) })
    assert.doesNotMatch(made.text(), /problemas do manual/)
  })
  it('manual-problem-issues · Sem acesso ao GitHub', async () => {
    const hub = fakeHub()
    hub.on = failing('gh repo view', { exitCode: 4, stderr: 'To get started with GitHub CLI, please run:  gh auth login\n' })
    const made = await onIssues({ panel: ONE, hub })
    assert.match(made.text(), /gh sem login/)
    assert.doesNotMatch(made.text(), /problemas do manual/)
  })
  it('um manual de outra raiz não vale, um por link simbólico vale, e uma falha só da última lista não o esconde', async () => {
    const other = await onIssues({ panel: { ...ONE, raiz: '/app/sub' } })
    assert.doesNotMatch(other.text(), /problemas do manual/)
    const hub = fakeHub()
    const made = await onIssues({ panel: ONE, hub })
    hub.on = failing('gh repo view', { exitCode: 1, stderr: 'HTTP 502' })
    await made.key('r')
    assert.match(made.text(), /HTTP 502[^]*problemas do manual \(1\)/)
  })
})

describe('manual-problem-issues: lista', () => {
  const PANEL = manual([
    module('01', { problemas: { Alta: [problem('alto do 01', 'src/git.ts:3')] } }),
    module('03', { problemas: { Crítica: [problem('crítico um'), problem('crítico dois')] } }),
    module('05', { problemas: { Alta: [problem('alto do 05')] } }),
  ])
  it('manual-problem-issues · Ordem por urgência', async () => {
    const made = await onProblems({ panel: PANEL })
    assert.match(made.text(), /Crítica · 03 · crítico um[^]*Crítica · 03 · crítico dois\n\s*Alta · 01 · alto do 01\n\s*Alta · 05 · alto do 05/)
    assert.match(made.text(), /crítico um\n\s+src\/a\.ts:1\n\s+03 · Módulo 03\n/)
  })
  it('manual-problem-issues · Rodapé da lista', async () => {
    const made = await onProblems({ panel: PANEL })
    for (const key of ['a', 'o', 'f', 'm']) assert.ok(made.hint(key), key)
  })
  it('manual-problem-issues · i na ajuda', async () => {
    const made = await onProblems({ panel: PANEL })
    await made.key('0')
    assert.match(made.text(), /problemas do manual/)
    assert.match(made.words(), / i cria as issues dos problemas visíveis sem issue \(dois toques\)/)
  })
  it('manual-problem-issues · Filtro pela evidência', async () => {
    const made = await onProblems({ panel: PANEL })
    await made.key('f')
    await made.enter('GIT.ts')
    assert.deepEqual(made.studio.issues.problems.shown().map(one => one.text), ['alto do 01'])
    await made.key('f')
    await made.enter('xyz')
    assert.match(made.text(), /nada com «xyz»/)
  })
  it('manual-problem-issues · Voltar às issues', async () => {
    const hub = fakeHub()
    for (const number of [1, 2, 3]) hub.seed(number, '')
    const made = await onIssues({ panel: PANEL, hub })
    await made.key('j')
    const at = made.studio.cursor()
    assert.match(at, /^issue:/)
    for (const key of ['h', 'm']) {
      await made.key('m')
      assert.match(made.text(), /problemas do manual \(4\) · acme\/app/)
      await made.key(key)
      assert.match(made.text(), /nova issue \(a\)/)
      assert.equal(made.studio.cursor(), at)
    }
  })
  it('manual-problem-issues · Trocar de sub-aba', async () => {
    const made = await onProblems({ panel: PANEL })
    await made.key('[', ']')
    assert.equal(made.studio.ui.state.specSub, 'issues')
    assert.match(made.text(), /nova issue \(a\)/)
  })
  it('manual-problem-issues · Problema corrigido some', async () => {
    const made = await onProblems({ panel: PANEL })
    await made.key('j', 'j')
    const at = made.studio.issues.problems.current()
    made.state.panel = manual(PANEL.modulos.filter(one => one.num !== at?.module))
    await made.key('r')
    assert.equal(made.studio.issues.problems.current(), made.studio.issues.problems.shown()[0])
    made.state.panel = undefined
    await made.key('r')
    assert.match(made.text(), /o manual não está disponível/)
    await made.key('h')
    assert.doesNotMatch(made.text(), /não está disponível/)
  })
  it('manual-problem-issues · Abrir a página do módulo', async () => {
    const made = await onProblems({ panel: ONE, files: { '/app/manual_tecnico/modulos/03-git.html': '' } })
    await made.key('o')
    assert.deepEqual(made.opened, ['/app/manual_tecnico/modulos/03-git.html'])
  })
})

describe('manual-problem-issues: identidade', () => {
  it('manual-problem-issues · Mesmo texto em dois módulos', async () => {
    const text = 'Arquivos com acento no nome ficam invisíveis'
    const hub = fakeHub()
    hub.seed(40, `x\n\n${markOf(problemId('02', text))}`)
    const made = await onProblems({ panel: manual(['02', '08'].map(num => module(num, { problemas: { Alta: [problem(text)] } }))), hub })
    assert.match(made.text(), /Alta · 02 · .* #40 aberta/)
    assert.match(made.text(), /Alta · 08 · .*invisíveis$/m)
  })
  it('manual-problem-issues · Linha da evidência mudou', async () => {
    const hub = fakeHub()
    hub.seed(41, markOf(ID))
    const made = await onProblems({ panel: ONE, hub })
    made.state.panel = manual([{ ...three, problemas: { Crítica: [problem(GIT, 'mods/ec-studio/hooks/git.ts:412')] } }])
    await made.key('r')
    assert.match(made.text(), /#41 aberta\n\s+mods\/ec-studio\/hooks\/git\.ts:412/)
  })
  it('manual-problem-issues · Mesmo texto duas vezes no módulo', async () => {
    const hub = fakeHub()
    hub.seed(42, markOf(problemId('05', 'Sem teste')))
    const made = await onProblems({ panel: manual([module('05', { problemas: { Alta: [problem('Sem teste')], Baixa: [problem('Sem  teste')] } })]), hub })
    assert.match(made.text(), /Alta · 05 · Sem teste #42 aberta/)
    assert.match(made.text(), /Baixa · 05 · Sem teste$/m)
  })
  it('os identificadores são os do ec-studio do Claude Code', async t => {
    assert.equal(fnv64(''), 'cbf29ce484222325')
    assert.equal(fnv64('a'), 'af63dc4c8601ec8c')
    const texts = [GIT, 'Sem teste', 'Ação  com\nquebra', 'Ac\u0327a\u0303o', '日本 😀', ' pontas ']
    const reference = resolve('../ec-studio-claude/mods/ec-studio/hooks/issues/manual-problems.ts')
    if (!existsSync(reference)) return t.skip('sem o ec-studio-claude ao lado')
    const theirs = await import(reference)
    for (const text of texts) for (const order of [1, 2, 3]) assert.equal(problemId('07', text, order), theirs.problemId('07', text, order), text)
    assert.equal(markOf(ID), theirs.markOf(ID))
    assert.equal(MARK_ROOM, theirs.MARK_ROOM)
    assert.deepEqual(problemsOf(EIGHT).map(one => one.id), theirs.problemsOf(EIGHT).map((one: { id: string }) => one.id))
    assert.deepEqual(problemsOf(EIGHT).map(problemDraft), theirs.problemsOf(EIGHT).map(theirs.problemDraft))
  })
  it('entre várias issues vale a aberta de menor número, senão a fechada de maior', () => {
    const at = (...issues: [number, boolean][]) => linksOf(issues.map(([number, isOpen]) => ({ number, isOpen, body: markOf(ID) })))[ID]
    assert.deepEqual(at([9, true], [4, true], [1, false]), { number: 4, isOpen: true })
    assert.deepEqual(at([1, false], [7, false], [3, false]), { number: 7, isOpen: false })
    assert.deepEqual(linksOf([{ number: 1, isOpen: true, body: '<!-- ec-studio:manual-problema 3:zz -->' }]), {})
  })
})

describe('manual-problem-issues: rascunho', () => {
  it('manual-problem-issues · Rascunho preenchido', async () => {
    const made = await onProblems({ panel: ONE })
    await made.key('a')
    const [title, ...body] = made.fieldText().split('\n')
    assert.equal(title, GIT)
    for (const part of ['Crítica', '03 · Git: status, commit e sincronização', 'mods/ec-studio/hooks/git.ts:408', 'manual_tecnico/modulos/03-git.html']) assert.ok(body.join('\n').includes(part), part)
    assert.ok(!made.fieldText().includes('<!--'))
  })
  it('manual-problem-issues · Problema longo', async () => {
    const long = 'palavra '.repeat(38).slice(0, 300)
    const made = await onProblems({ panel: manual([module('01', { problemas: { Alta: [problem(long)] } })]) })
    await made.key('a')
    const [title = '', ...body] = made.fieldText().split('\n')
    assert.equal(title.length, 256)
    assert.ok(title.endsWith('…'))
    assert.ok(body.join('\n').includes(long))
  })
  it('manual-problem-issues · Editar antes de publicar', async () => {
    const made = await onProblems({ panel: ONE })
    await made.key('a')
    await made.enter(made.fieldText().replace(GIT, 'Título meu'))
    assert.match(made.words(), /publicar issue "Título meu" em acme\/app\? a de novo/)
    assert.equal(made.hub.created().length, 0)
    await made.key('j', 'k')
    assert.match(made.text(), /rascunho guardado: Título meu/)
    await made.key('a')
    assert.match(made.fieldText(), /^Título meu\n/)
  })
  it('manual-problem-issues · Menção no texto do problema', async () => {
    const made = await onProblems({ panel: manual([module('01', { problemas: { Alta: [problem('Some ```js\n@admin e #12 <b>', '@outra ```` ')] } })]) })
    await made.key('a')
    await made.enter(made.fieldText())
    assert.doesNotMatch(made.words(), /menciona/)
    await made.key('a')
    const body = made.hub.created()[0]?.body ?? ''
    // Tudo o que veio do manual fica dentro de um bloco com uma cerca maior que as de dentro.
    assert.match(body, /\n````text\nSome ```js\n@admin e #12 <b>\n````\n/)
    assert.match(body, /\n`````text\n@outra ```` \n`````\n/)
    assert.equal(body.replace(/^(`{3,})text\n[^]*?\n\1$/gm, '').match(/@admin|#12|@outra/), null)
  })
  it('manual-problem-issues · Rascunho de outra origem', async () => {
    const made = await onIssues({ panel: ONE })
    await made.key('a')
    await made.enter('Outra issue')
    await made.key('m', 'a')
    assert.match(made.words(), /substituir rascunho\? a de novo/)
    assert.equal(made.studio.ui.field(), undefined)
    await made.key('a')
    assert.match(made.fieldText(), new RegExp(`^${GIT}`))
  })
  it('manual-problem-issues · Corpo no limite', async () => {
    const made = await onProblems({ panel: ONE })
    await made.key('a')
    const limit = 65536 - MARK_ROOM
    await made.enter(`T\n\n${'x'.repeat(limit + 1)}`)
    assert.match(last(made), new RegExp(`o corpo passa de ${limit} caracteres`))
    assert.doesNotMatch(made.text(), /publicar/)
    await made.key('a')
    assert.equal(made.fieldText().length, limit + 4)
    await made.enter(`T\n\n${'x'.repeat(limit)}`)
    assert.match(made.words(), /publicar issue "T"/)
  })
})

describe('manual-problem-issues: publicar', () => {
  it('manual-problem-issues · Issue criada com o rótulo', async () => {
    const made = await onProblems({ panel: ONE })
    await publish(made)
    const [one] = made.hub.created()
    assert.deepEqual(one?.labels, ['manual-tecnico', 'Crítica'])
    assert.equal(one?.title, GIT)
    assert.ok(one?.body.endsWith(`\n\n${markOf(ID)}`))
    said(made, /issue #41 criada$/)
    assert.match(made.text(), /Crítica · 03 · .* #41 aberta/)
    assert.equal(made.studio.issues.draftOf(`manual:${ID}`), undefined)
  })
  it('manual-problem-issues · Outra pessoa criou a issue antes', async () => {
    const made = await onProblems({ panel: ONE })
    await made.key('a')
    await made.enter(made.fieldText())
    made.hub.seed(43, markOf(ID))
    await made.key('a')
    said(made, /já tem #43$/)
    assert.equal(made.hub.created().length, 0)
    assert.match(made.text(), /rascunho guardado/)
  })
  it('manual-problem-issues · Releitura falha depois de criar', async () => {
    const made = await onProblems({ panel: ONE })
    made.hub.on = ({ argv }) => (argv.includes('all') && made.hub.created().length > 0 ? { exitCode: 1, stderr: 'HTTP 502' } : undefined)
    await publish(made)
    said(made, /issue #41 criada$/)
    assert.match(made.text(), /HTTP 502[^]*#41 aberta/)
  })
  it('uma criação sem resposta cuja issue existe conta como criada, e a sem resposta segura não se repete', async () => {
    const made = await onProblems({ panel: ONE })
    made.hub.on = ({ argv }) => {
      if (argv.includes('@me')) return { stdout: JSON.stringify([{ number: 77, title: GIT, createdAt: new Date(0).toISOString() }]) }

      return argv[2] === 'create' && argv[1] === 'issue' ? { exitCode: 1, stderr: 'sem resposta em 30 s', isLate: true } : undefined
    }
    await publish(made)
    said(made, /issue #77 criada$/)
    assert.match(made.text(), /#77 aberta/)
    assert.equal(made.hub.count('gh issue create'), 1)
  })
  it('manual-problem-issues · Problema com issue aberta', async () => {
    const hub = fakeHub()
    hub.seed(41, `corpo\n\n${markOf(ID)}`)
    assert.match((await onProblems({ panel: ONE, hub })).text(), /Crítica · 03 · .* #41 aberta/)
  })
  it('manual-problem-issues · Issue fechada', async () => {
    const hub = fakeHub()
    hub.seed(41, markOf(ID), false)
    assert.match((await onProblems({ panel: ONE, hub })).text(), /#41 fechada/)
  })
  it('manual-problem-issues · Issue com o rótulo criada à mão', async () => {
    const hub = fakeHub()
    hub.seed(50, 'sem marca')
    assert.doesNotMatch((await onProblems({ panel: ONE, hub })).text(), /#50/)
  })
  it('manual-problem-issues · Criar outra issue para um problema ligado', async () => {
    const hub = fakeHub()
    hub.seed(40, markOf(ID))
    const made = await onProblems({ panel: ONE, hub })
    await made.key('a')
    assert.match(made.words(), /já tem #40: nova issue\? a de novo/)
    assert.equal(made.studio.ui.field(), undefined)
    await made.key('a')
    assert.match(made.fieldText(), new RegExp(`^${GIT}`))
    await made.enter(made.fieldText())
    await made.key('a')
    assert.equal(hub.created().length, 1)
  })
  it('manual-problem-issues · Cursor muda entre os toques', async () => {
    const hub = fakeHub()
    for (const [at, num] of ['01', '02'].entries()) hub.seed(41 + at, markOf(problemId(num, `Crítica do ${num}`)))
    const made = await onProblems({ panel: EIGHT, hub })
    await made.key('a', 'j', 'a')
    assert.match(made.words(), /já tem #42: nova issue\? a de novo/)
    assert.equal(made.studio.ui.field(), undefined)
  })
  it('trocar o rascunho de outra origem num problema já ligado pede cada confirmação uma vez', async () => {
    const hub = fakeHub()
    hub.seed(40, markOf(ID))
    const made = await onIssues({ panel: ONE, hub })
    await made.key('a')
    await made.enter('Outra issue')
    await made.key('m', 'a')
    assert.match(made.words(), /já tem #40/)
    await made.key('a')
    assert.match(made.words(), /substituir rascunho/)
    await made.key('a')
    assert.match(made.fieldText(), new RegExp(`^${GIT}`))
  })
})

describe('manual-problem-issues: sem conferir, não cria', () => {
  it('manual-problem-issues · Leitura do rótulo falha', async () => {
    const hub = fakeHub()
    hub.on = ({ argv }) => (argv.includes('all') ? { exitCode: 1, stderr: 'HTTP 502\nmais' } : undefined)
    const made = await onProblems({ panel: ONE, hub })
    assert.match(made.text(), /HTTP 502\n[^]*Crítica · 03/)
    await made.key('a')
    assert.match(last(made), /não consegui conferir as issues já criadas: r tenta de novo$/)
    assert.equal(made.studio.ui.field(), undefined)
  })
  it('manual-problem-issues · r depois da falha', async () => {
    const hub = fakeHub()
    hub.seed(41, markOf(ID))
    hub.on = ({ argv }) => (argv.includes('all') ? { exitCode: 1, stderr: 'HTTP 502' } : undefined)
    const made = await onProblems({ panel: manual([three, module('04', { problemas: { Baixa: [problem('livre')] } })]), hub })
    hub.on = undefined
    await made.key('r')
    assert.match(made.text(), /#41 aberta/)
    await made.key('j', 'a')
    assert.match(made.fieldText(), /^livre\n/)
  })
  it('durante a leitura, a só diz que está conferindo', async () => {
    const hub = fakeHub()
    hub.on = ({ argv }) => (argv.includes('all') ? new Promise(() => {}) : undefined)
    const made = await onProblems({ panel: ONE, hub })
    await made.key('a')
    assert.match(last(made), /conferindo as issues já criadas…$/)
    assert.equal(made.studio.ui.field(), undefined)
  })
  it('manual-problem-issues · Mais de 500 issues com o rótulo', async () => {
    const hub = fakeHub()
    for (let at = 1; at <= 501; at++) hub.seed(at, '')
    const made = await onProblems({ panel: ONE, hub })
    assert.match(made.words(), /mais de 500 issues com o rótulo manual-tecnico: não dá para conferir duplicadas aqui/)
    await made.key('a')
    assert.match(last(made), /mais de 500/)
    assert.equal(made.studio.ui.field(), undefined)
    assert.equal(made.hint('i'), undefined)
    assert.equal(hub.created().length, 0)
  })
})

describe('manual-problem-issues: rótulos', () => {
  const labelsMade = (made: Opened) => made.hub.calls.filter(one => one.argv.slice(1, 3).join(' ') === 'label create').map(one => one.argv.slice(3).join(' '))
  const withLabels = async (labels: string[], more: Given = {}) => {
    const hub = fakeHub()
    hub.labels.push(...labels)

    return onProblems({ panel: ONE, hub, ...more })
  }
  it('manual-problem-issues · Rótulo inexistente', async () => {
    const made = await withLabels(['Crítica'])
    await publish(made)
    assert.deepEqual(labelsMade(made), ['manual-tecnico -R acme/app --color 5319E7 --description Problema do manual técnico'])
    assert.ok(made.hub.created()[0]?.labels.includes('manual-tecnico'))
  })
  it('manual-problem-issues · Ordem dos rótulos', async () => {
    const made = await withLabels([])
    await publish(made)
    const made_ = made.hub.calls.filter(one => one.argv[2] === 'create').map(one => one.argv.slice(1, 4).join(' '))
    assert.deepEqual(made_.map(one => one.replace(/--title.*|-R/, '').trim()), ['label create manual-tecnico', 'label create Crítica', 'issue create'])
  })
  it('manual-problem-issues · Rótulo com outra caixa', async () => {
    const made = await withLabels(['Manual-Tecnico', 'Crítica'])
    await publish(made)
    assert.deepEqual(labelsMade(made), [])
    assert.equal(made.hub.created().length, 1)
  })
  it('manual-problem-issues · Rótulo de urgência inexistente', async () => {
    const made = await withLabels(['manual-tecnico'])
    await publish(made)
    assert.deepEqual(labelsMade(made), ['Crítica -R acme/app --color B60205 --description Urgência crítica (manual técnico)'])
    assert.deepEqual(made.hub.created()[0]?.labels, ['manual-tecnico', 'Crítica'])
  })
  it('manual-problem-issues · Rótulo de urgência com outra caixa', async () => {
    const made = await withLabels(['Manual-Tecnico', 'crítica'])
    await publish(made)
    assert.deepEqual(labelsMade(made), [])
    assert.equal(made.hub.created().length, 1)
  })
  it('manual-problem-issues · Rótulo de urgência com os acentos decompostos', async () => {
    const made = await withLabels(['manual-tecnico', 'Crítica'.normalize('NFD')])
    await publish(made)
    assert.deepEqual(labelsMade(made), [])
    assert.equal(made.hub.created().length, 1)
  })
  for (const [title, labels, name] of [['manual-problem-issues · Falha ao criar o rótulo', ['Crítica'], 'manual-tecnico'], ['manual-problem-issues · Falha ao criar o rótulo de urgência', ['manual-tecnico'], 'Crítica']] as const) {
    it(title, async () => {
      const made = await withLabels([...labels])
      made.hub.on = failing(`gh label create ${name}`, DENIED)
      await publish(made)
      said(made, /HTTP 403: Resource not accessible$/)
      assert.equal(made.hub.created().length, 0)
      assert.match(made.text(), /rascunho guardado/)
    })
  }
  it('manual-problem-issues · Segunda issue da mesma urgência', async () => {
    const made = await onProblems({ panel: EIGHT })
    await publish(made)
    const before = made.hub.count('gh label')
    await made.key('j')
    await publish(made)
    assert.equal(made.hub.created().length, 2)
    assert.equal(made.hub.count('gh label'), before)
  })
  it('manual-problem-issues · Conferir de novo depois de uma falha', async () => {
    const made = await withLabels(['manual-tecnico', 'Crítica'])
    made.hub.on = failing('gh issue create', DENIED)
    await publish(made)
    assert.equal(made.hub.count('gh label list'), 2)
    made.hub.on = undefined
    await publish(made)
    assert.equal(made.hub.count('gh label list'), 4)
    assert.match(made.text(), /#41 aberta/)
  })
  it('manual-problem-issues · Problema do manual no GitLab', async () => {
    const made = await onProblems({ panel: manual([module('01', { problemas: { Alta: [problem('lento')] } })]), hub: fakeHub('gitlab') })
    await publish(made)
    assert.deepEqual(made.hub.labels, ['manual-tecnico', 'Alta'])
    const [one] = made.hub.created()
    assert.deepEqual(one?.labels, ['manual-tecnico', 'Alta'])
    assert.ok(one?.body.endsWith(markOf(problemId('01', 'lento'))))
    assert.match(made.text(), /#41 aberta/)
  })
})
