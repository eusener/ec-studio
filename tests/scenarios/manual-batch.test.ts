// Cenários de manual-problem-issues sobre o lote: a confirmação, o ritmo, o limite do provedor, a parada
// e a retomada sem duplicar. O relógio é simulado.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import type { Ran } from '../../src/exec.ts'
import { MARK_ROOM, markOf, problemsOf } from '../../src/issues/manual-problems.ts'
import { EIGHT, fakeHub, manual, module, onProblems, problem } from '../manual-base.ts'
import type { Hub, Opened } from '../manual-base.ts'

const ROWS = problemsOf(EIGHT)
const TWO = manual([module('01', { problemas: { Crítica: [problem('um'), problem('dois')] } })])
const UNCHECKED = /não consegui conferir as issues já criadas: r tenta de novo$/
const last = (made: Opened) => made.toasts.at(-1) ?? ''
const batch = (made: Opened) => made.studio.issues.problems.batchLabel()?.text
const progress = (made: Opened) => made.studio.issues.problems.progress()
const linked = (made: Opened) => ROWS.map(row => made.studio.issues.problems.linkOf(row.id)?.number)
/** Falha as tentativas de criar a issue `at` (desde 1) com o que `ran` der; undefined deixa criar. */
const failCreate = (hub: Hub, at: number, ran: (attempt: number) => Partial<Ran> | undefined) => {
  const title = ROWS[at - 1]?.text ?? ''
  let attempt = 0
  hub.on = ({ argv }) => (argv[1] === 'issue' && argv[2] === 'create' && argv.includes(`--title=${title}`) ? ran(++attempt) : undefined)
}
const LIMIT = { exitCode: 1, stderr: 'HTTP 403: You have exceeded a secondary rate limit' }
const LATE = { exitCode: 1, stderr: 'sem resposta em 30 s', isLate: true }
/** Oito problemas, com o lote já confirmado e as duas primeiras issues criadas. */
const atThird = async (given: Parameters<typeof onProblems>[0], ran: (attempt: number) => Partial<Ran> | undefined) => {
  const hub = given?.hub ?? fakeHub()
  failCreate(hub, 3, ran)
  const made = await onProblems({ panel: EIGHT, ...given, hub })
  await made.key('i', 'i')
  await made.tick(4000)

  return made
}

describe('manual-problem-issues: botão do lote', () => {
  it('manual-problem-issues · Sem filtro', async () => {
    const hub = fakeHub()
    hub.seed(5, markOf(ROWS[0]!.id))
    const made = await onProblems({ panel: EIGHT, hub })
    assert.equal(batch(made), 'criar as issues dos 7 problemas sem issue')
    assert.match(made.text(), /criar as issues dos 7 problemas sem issue/)
  })
  it('manual-problem-issues · Com filtro de um só', async () => {
    const hub = fakeHub()
    hub.seed(5, markOf(ROWS[0]!.id))
    const made = await onProblems({ panel: EIGHT, hub })
    await made.key('f')
    await made.enter('Crítica')
    assert.equal(batch(made), 'criar a issue do problema sem issue do filtro')
  })
  it('manual-problem-issues · Todos com issue', async () => {
    const hub = fakeHub()
    ROWS.forEach((row, at) => hub.seed(at + 1, markOf(row.id)))
    const made = await onProblems({ panel: EIGHT, hub })
    assert.equal(batch(made), undefined)
    assert.equal(made.hint('i'), undefined)
  })
  it('manual-problem-issues · Leitura falhou', async () => {
    const hub = fakeHub()
    hub.on = ({ argv }) => (argv.includes('all') ? { exitCode: 1, stderr: 'HTTP 502' } : undefined)
    const made = await onProblems({ panel: EIGHT, hub })
    assert.equal(batch(made), undefined)
    await made.key('i', 'i')
    assert.equal(hub.created().length, 0)
  })
  it('manual-problem-issues · Leitura em andamento', async () => {
    const hub = fakeHub()
    hub.on = ({ argv }) => (argv.includes('all') ? new Promise(() => {}) : undefined)
    const made = await onProblems({ panel: EIGHT, hub })
    assert.equal(batch(made), undefined)
    assert.equal(made.hint('i'), undefined)
  })
  it('manual-problem-issues · Mais de 500 com o rótulo', async () => {
    const hub = fakeHub()
    for (let at = 1; at <= 501; at++) hub.seed(at, '')
    const made = await onProblems({ panel: EIGHT, hub })
    assert.equal(batch(made), undefined)
    assert.equal(made.hint('i'), undefined)
  })
  it('manual-problem-issues · i durante um lote', async () => {
    const hub = fakeHub()
    let release = (_: undefined) => {}
    let isFirst = true
    hub.on = ({ argv }) => {
      if (argv[1] !== 'issue' || argv[2] !== 'create' || !isFirst) return undefined
      isFirst = false

      return new Promise(done => (release = done))
    }
    const made = await onProblems({ panel: TWO, hub })
    await made.key('i', 'i')
    assert.equal(progress(made), 'criando 1 de 2…')
    assert.equal(batch(made), undefined)
    await made.key('i', 'i')
    await made.key('a')
    assert.match(last(made), /um lote está criando/)
    release(undefined)
    await made.settle()
    await made.tick(10_000)
    assert.equal(hub.issues.length, 2)
  })
})

describe('manual-problem-issues: confirmação do lote', () => {
  it('manual-problem-issues · Primeiro toque', async () => {
    const made = await onProblems({ panel: manual([module('01', { problemas: { Alta: [problem('só')] } })]) })
    await made.key('i')
    assert.equal(batch(made), 'criar 1 issue em acme/app? i de novo')
    assert.equal(made.hub.created().length, 0)
  })
  it('manual-problem-issues · Outra tecla no meio', async () => {
    const made = await onProblems({ panel: EIGHT })
    await made.key('i', 'j', 'i')
    assert.equal(made.hub.created().length, 0)
    assert.equal(batch(made), 'criar 8 issues em acme/app? i de novo')
  })
  it('manual-problem-issues · Segundo toque tarde demais', async () => {
    const made = await onProblems({ panel: EIGHT })
    await made.key('i')
    await made.tick(6000)
    assert.equal(batch(made), 'criar as issues dos 8 problemas sem issue')
    await made.key('i')
    assert.equal(made.hub.created().length, 0)
    assert.match(batch(made) ?? '', /de novo$/)
  })
  it('manual-problem-issues · Contagem mudou entre os toques', async () => {
    const hub = fakeHub()
    hub.seed(5, markOf(ROWS[0]!.id))
    const made = await onProblems({ panel: EIGHT, hub })
    await made.key('i', 'f')
    await made.enter('Crítica')
    await made.key('i')
    assert.equal(hub.created().length, 0)
    assert.equal(batch(made), 'criar 1 issue em acme/app? i de novo')
    // Uma releitura entre os toques também só arma de novo.
    hub.seed(6, markOf(ROWS[2]!.id))
    await made.key('f')
    await made.enter('')
    await made.key('i')
    await made.studio.issues.problems.readLinks()
    await made.key('i')
    assert.equal(hub.created().length, 0)
  })
})

describe('manual-problem-issues: criação do lote', () => {
  it('manual-problem-issues · Lote com filtro', async () => {
    const made = await onProblems({ panel: manual([module('01', { problemas: { Crítica: [problem('grave')], Baixa: [problem('leve')] } })]) })
    await made.key('f')
    await made.enter('Crítica')
    await made.key('i', 'i')
    const [one, ...more] = made.hub.created()
    assert.deepEqual(more, [])
    assert.equal(one?.title, 'grave')
    assert.deepEqual(one?.labels, ['manual-tecnico', 'Crítica'])
    assert.match(one?.body ?? '', /\n\n<!-- ec-studio:manual-problema 01:[0-9a-f]{12} -->$/)
    assert.match(made.text(), /grave #41 aberta/)
    assert.equal(batch(made), undefined)
    assert.match(last(made), /1 issue criada$/)
  })
  it('manual-problem-issues · Lote sem filtro', async () => {
    const made = await onProblems({ panel: EIGHT })
    const press = () => made.studio.click('problems-bulk', made.studio.issues.problems.createShown)
    press()
    press()
    await made.settle()
    await made.tick(20_000)
    assert.deepEqual(made.hub.created().map(one => one.title), ROWS.map(one => one.text))
    assert.deepEqual(made.hub.created().map(one => one.labels), ROWS.map(one => ['manual-tecnico', one.urgency]))
    assert.deepEqual(made.hub.labels, ['manual-tecnico', 'Crítica', 'Alta', 'Média', 'Baixa'])
    assert.ok(made.toasts.some(one => /8 issues criadas$/.test(one)))
    assert.equal(progress(made), '')
  })
  it('manual-problem-issues · Ligado por outra pessoa entre os toques', async () => {
    const made = await onProblems({ panel: TWO })
    await made.key('i')
    const [first] = problemsOf(TWO)
    made.hub.seed(9, markOf(first!.id))
    await made.key('i')
    await made.tick(10_000)
    assert.deepEqual(made.hub.created().map(one => one.title), ['dois'])
  })
  it('manual-problem-issues · Releitura falha no segundo toque', async () => {
    const made = await onProblems({ panel: EIGHT })
    await made.key('i')
    made.hub.on = ({ argv }) => (argv.includes('all') ? { exitCode: 1, stderr: 'HTTP 502' } : undefined)
    await made.key('i')
    await made.tick(10_000)
    assert.match(last(made), UNCHECKED)
    assert.equal(made.hub.created().length, 0)
    assert.equal(progress(made), '')
  })
  it('manual-problem-issues · Progresso', async () => {
    const hub = fakeHub()
    let release = (_: undefined) => {}
    hub.on = ({ argv }) => (argv[1] === 'issue' && argv[2] === 'create' && hub.created().length === 1 ? new Promise(done => (release = done)) : undefined)
    const made = await onProblems({ panel: TWO, hub })
    await made.key('i', 'i')
    assert.match(made.text(), /criando 1 de 2…/)
    release(undefined)
    await made.settle()
    await made.tick(2000)
    assert.doesNotMatch(made.text(), /criando/)
  })
  it('manual-problem-issues · Espera entre as issues', async () => {
    const made = await onProblems({ panel: TWO })
    await made.key('i', 'i')
    assert.equal(made.hub.created().length, 1)
    assert.match(made.text(), /criando 2 de 2…/)
    await made.tick(1999)
    assert.equal(made.hub.created().length, 1)
    await made.tick(1)
    assert.equal(made.hub.created().length, 2)
  })
  it('sair da lista, da aba e do foco não interrompe o lote', async () => {
    const made = await onProblems({ panel: EIGHT })
    await made.key('i', 'i')
    await made.key('h', '1')
    await made.tick(20_000)
    assert.equal(made.hub.created().length, 8)
  })
})

describe('manual-problem-issues: parada no erro', () => {
  it('manual-problem-issues · Falha na terceira', async () => {
    const made = await atThird({}, () => ({ exitCode: 1, stderr: 'HTTP 422: Validation Failed\nmais' }))
    await made.tick(300_000)
    assert.ok(made.toasts.some(one => one.endsWith('parou em 3 de 8: gh: HTTP 422: Validation Failed')))
    assert.equal(made.hub.issues.length, 2)
    assert.equal(made.hub.created().length, 3)
    assert.deepEqual(linked(made).slice(0, 3), [41, 42, undefined])
  })
  it('manual-problem-issues · Rótulo de urgência falha no meio do lote', async () => {
    const hub = fakeHub()
    hub.on = (_, words) => (words.startsWith('gh label create Média') ? { exitCode: 1, stderr: 'HTTP 403: Resource not accessible' } : undefined)
    const made = await onProblems({ panel: EIGHT, hub })
    await made.key('i', 'i')
    await made.tick(300_000)
    assert.ok(made.toasts.some(one => one.endsWith('parou em 5 de 8: gh: HTTP 403: Resource not accessible')))
    assert.deepEqual(hub.created().map(one => one.labels[1]), ['Crítica', 'Crítica', 'Alta', 'Alta'])
    assert.equal(linked(made).filter(Boolean).length, 4)
  })
  it('falha no primeiro rótulo: nada é criado', async () => {
    const hub = fakeHub()
    hub.on = (_, words) => (words.startsWith('gh label create') ? { exitCode: 1, stderr: 'HTTP 403: Resource not accessible' } : undefined)
    const made = await onProblems({ panel: EIGHT, hub })
    await made.key('i', 'i')
    assert.match(last(made), /parou em 1 de 8: gh: HTTP 403: Resource not accessible$/)
    assert.equal(hub.created().length, 0)
  })
  it('manual-problem-issues · Corpo acima do limite', async () => {
    const made = await onProblems({ panel: manual([module('01', { problemas: { Alta: [problem('curto'), problem('x'.repeat(70_000))] } })]) })
    await made.key('i', 'i')
    await made.tick(2000)
    assert.equal(made.hub.created().length, 1)
    assert.ok(made.toasts.some(one => one.endsWith(`parou em 2 de 2: o corpo passa de ${65536 - MARK_ROOM} caracteres`)))
  })
  it('manual-problem-issues · Erro de rede não é limite', async () => {
    const made = await atThird({}, () => ({ exitCode: 1, stderr: 'connection reset by peer' }))
    await made.tick(300_000)
    assert.ok(made.toasts.some(one => one.endsWith('parou em 3 de 8: gh: connection reset by peer')))
    assert.equal(made.hub.created().length, 3)
  })
})

describe('manual-problem-issues: limite do provedor', () => {
  it('manual-problem-issues · Limite e depois sucesso', async () => {
    const made = await atThird({}, attempt => (attempt === 1 ? LIMIT : undefined))
    assert.equal(made.hub.created().length, 3)
    await made.tick(59_999)
    assert.equal(made.hub.created().length, 3)
    await made.tick(30_000)
    assert.equal(made.hub.issues.length, 8)
    assert.ok(made.toasts.some(one => /8 issues criadas$/.test(one)))
  })
  it('manual-problem-issues · Texto da espera', async () => {
    const made = await atThird({}, () => LIMIT)
    assert.match(made.words(), /o GitHub limitou a criação: tento 3 de 8 de novo em 60 s \(repetição 1 de 3\)/)
  })
  it('manual-problem-issues · i durante a espera', async () => {
    const made = await atThird({}, attempt => (attempt === 1 ? LIMIT : undefined))
    assert.equal(batch(made), undefined)
    assert.equal(made.hint('i'), undefined)
    await made.key('i', 'i')
    await made.tick(100_000)
    assert.equal(made.hub.issues.length, 8)
  })
  it('manual-problem-issues · Tempo esgotado sem a issue', async () => {
    const made = await atThird({}, attempt => (attempt === 1 ? LATE : undefined))
    const before = made.hub.count('gh issue list -R acme/app --label')
    await made.tick(60_000)
    assert.equal(made.hub.count('gh issue list -R acme/app --label'), before + 1)
    assert.equal(made.hub.created().filter(one => one.title === ROWS[2]?.text).length, 2)
    await made.tick(20_000)
    assert.equal(made.hub.issues.length, 8)
  })
  it('manual-problem-issues · Rótulo limitado', async () => {
    const hub = fakeHub()
    let tries = 0
    hub.on = (_, words) => (words.startsWith('gh label create Média') && ++tries === 1 ? { exitCode: 1, stderr: 'HTTP 429: Too Many Requests' } : undefined)
    const made = await onProblems({ panel: EIGHT, hub })
    await made.key('i', 'i')
    await made.tick(8000)
    assert.match(progress(made), /tento 5 de 8 de novo/)
    await made.tick(80_000)
    assert.equal(tries, 2)
    assert.equal(hub.issues.length, 8)
  })
  it('manual-problem-issues · Erro comum numa repetição', async () => {
    const made = await atThird({}, attempt => (attempt === 1 ? LIMIT : { exitCode: 1, stderr: 'HTTP 422: Validation Failed' }))
    await made.tick(300_000)
    assert.ok(made.toasts.some(one => one.endsWith('parou em 3 de 8: gh: HTTP 422: Validation Failed')))
    assert.equal(made.hub.created().length, 4)
  })
  it('manual-problem-issues · Limite do GitLab', async () => {
    const hub = fakeHub('gitlab')
    failCreate(hub, 5, attempt => (attempt === 1 ? { exitCode: 1, stderr: 'POST https://gitlab.com/api/v4/projects/1/issues: 429 Too Many Requests' } : undefined))
    const made = await onProblems({ panel: EIGHT, hub })
    await made.key('i', 'i')
    await made.tick(8000)
    assert.match(progress(made), /^o GitLab limitou a criação: tento 5 de 8/)
    assert.equal(hub.created().length, 5)
    await made.tick(59_999)
    assert.equal(hub.created().length, 5)
    await made.tick(1)
    assert.equal(hub.created().length, 6)
    assert.equal(hub.created()[5]?.title, ROWS[4]?.text)
  })
  it('manual-problem-issues · A tentativa que esgotou o tempo criou a issue', async () => {
    const made = await atThird({}, () => LATE)
    made.hub.seed(50, markOf(ROWS[2]!.id))
    await made.tick(60_000)
    assert.equal(linked(made)[2], 50)
    assert.equal(made.hub.created().length, 3)
    await made.tick(1999)
    assert.equal(made.hub.created().length, 3)
    await made.tick(1)
    assert.equal(made.hub.created()[3]?.title, ROWS[3]?.text)
    await made.tick(20_000)
    assert.ok(made.toasts.some(one => /8 issues criadas$/.test(one)))
  })
  it('manual-problem-issues · Releitura falha antes de repetir', async () => {
    const made = await atThird({}, () => LATE)
    const was = made.hub.on
    made.hub.on = (call, words) => (call.argv.includes('all') ? { exitCode: 1, stderr: 'HTTP 502' } : was?.(call, words))
    await made.tick(300_000)
    assert.ok(made.toasts.some(one => /parou em 3 de 8: não consegui conferir as issues já criadas: r tenta de novo$/.test(one)))
    assert.equal(made.hub.created().length, 3)
  })
  it('manual-problem-issues · Releitura limitada', async () => {
    const made = await atThird({}, attempt => (attempt === 1 ? LATE : undefined))
    const was = made.hub.on
    made.hub.on = (call, words) => (call.argv.includes('all') ? LIMIT : was?.(call, words))
    await made.tick(60_000)
    assert.match(progress(made), /tento 3 de 8 de novo em 60 s \(repetição 2 de 3\)/)
    made.hub.on = was
    const before = made.hub.count('gh issue list -R acme/app --label')
    await made.tick(60_000)
    assert.equal(made.hub.count('gh issue list -R acme/app --label'), before + 1)
    await made.tick(20_000)
    assert.equal(made.hub.issues.length, 8)
  })
  it('manual-problem-issues · Erro de limite explícito não relê', async () => {
    const made = await atThird({}, attempt => (attempt === 1 ? { exitCode: 1, stderr: 'HTTP 429: Too Many Requests' } : undefined))
    const before = made.hub.count('gh issue list -R acme/app --label')
    await made.tick(60_000)
    assert.equal(made.hub.created().length, 4)
    assert.equal(made.hub.count('gh issue list -R acme/app --label'), before)
  })
  it('manual-problem-issues · Limite que não passa', async () => {
    const made = await atThird({}, () => LIMIT)
    await made.tick(300_000)
    assert.ok(made.toasts.some(one => one.endsWith('parou em 3 de 8: o GitHub limitou a criação; i de novo em alguns minutos continua de onde parou')))
    assert.equal(made.hub.created().length, 6)
    assert.equal(made.hub.issues.length, 2)
    assert.deepEqual(linked(made).slice(0, 3), [41, 42, undefined])
  })
  it('manual-problem-issues · i depois da parada', async () => {
    const made = await atThird({}, () => LIMIT)
    await made.tick(300_000)
    made.hub.on = undefined
    assert.equal(batch(made), 'criar as issues dos 6 problemas sem issue')
    await made.key('i', 'i')
    assert.equal(made.hub.created().at(-1)?.title, ROWS[2]?.text)
    await made.tick(20_000)
    assert.deepEqual(made.hub.issues.map(one => one.title), ROWS.map(one => one.text))
  })
  it('manual-problem-issues · Recarga no meio do lote', async () => {
    const made = await onProblems({ panel: EIGHT })
    await made.key('i', 'i')
    await made.tick(2000)
    assert.equal(progress(made), 'criando 3 de 8…')
    await made.reload()
    await made.key('4', '[', 'm')
    assert.equal(progress(made), '')
    assert.equal(batch(made), 'criar as issues dos 6 problemas sem issue')
    await made.tick(300_000)
    assert.equal(made.hub.created().length, 2)
    await made.key('i', 'i')
    await made.tick(20_000)
    assert.deepEqual(made.hub.issues.map(one => one.title), ROWS.map(one => one.text))
  })
  it('outra pasta de sessão para o lote', async () => {
    const made = await onProblems({ panel: EIGHT })
    await made.key('i', 'i')
    made.studio.issues.restart()
    await made.tick(300_000)
    assert.equal(made.hub.created().length, 1)
  })
})
