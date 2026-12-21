// Cenários de project-overview sobre a sub-aba Manual: leitura, estados, detalhe, pedidos e páginas.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { cleanField, costOf } from '../../src/project/manual.ts'
import { manual, module, onManual, open, problem } from '../manual-base.ts'

const CHANGED = ['a', 'b', 'c', 'd'].map(name => ({ lado: 'app', arquivo: `src/${name}.ts` }))
const FIVE = module('05', { titulo: 'Pagamentos', alteracoes: 4, desatualizado: true, alterados: CHANGED, problemas: { Alta: [problem('Falta teste')], Baixa: [problem('Nome ruim')] } })
const PANEL = manual([module('03', { problemas: { Crítica: [problem('Perde dados')] } }), FIVE, module('06', { alteracoes: 3, desatualizado: true, problemas: { Crítica: [problem('Vaza memória')] } })], {
  cobertura: { total: 3, grupos: [{ grupo: 'app/Services/', arquivos: ['app/Services/A.php', 'app/Services/B.php', 'app/Services/C.php'] }] },
  benchmarks: [{ arquivo: 'bench.html', data: '2026-12-02', titulo: 'Exportação', resumo: 'Ficou 3x mais rápida', destaques: ['de 9 s para 3 s'] }],
})
const reads = (calls: string[][]) => calls.filter(one => one.includes('painel')).length
const goTo = async (made: Awaited<ReturnType<typeof onManual>>, key: string) => {
  made.studio.ui.moveTo(key)
  await made.settle()
}

describe('project-overview: sub-aba Manual', () => {
  it('project-overview · Sub-aba ao abrir', async () => {
    const made = await open({ panel: PANEL })
    await made.key('5')
    assert.deepEqual(made.studio.subs().map(one => [one.label, one.isOn]), [['Resumo', true], ['Manual', false]])
    assert.equal(reads(made.calls), 0)
    await made.key(']')
    assert.deepEqual(made.studio.subs().map(one => one.isOn), [false, true])
    await made.key('[')
    assert.deepEqual(made.studio.subs().map(one => one.isOn), [true, false])
  })
  it('project-overview · Sub-aba guardada', async () => {
    const made = await onManual({ panel: PANEL })
    await made.key('4', '[')
    assert.equal(made.studio.subs().find(one => one.isOn)?.label, 'Issues')
    await made.key('5')
    assert.equal(made.studio.subs().find(one => one.isOn)?.label, 'Manual')
    await made.key('4')
    assert.equal(made.studio.ui.state.specSub, 'issues')
  })
  it('project-overview · Módulo desatualizado', async () => {
    const made = await onManual({ panel: PANEL })
    assert.match(made.text(), /05 Pagamentos 4 alterados · DESATUALIZADO/)
    assert.match(made.text(), /03 Módulo 03 em dia/)
  })
  it('project-overview · Críticos', async () => {
    const made = await onManual({ panel: PANEL })
    assert.match(made.text(), /2 críticos · 1 alta · 0 média · 1 baixa/)
    assert.match(made.text(), /● Perde dados 03\n[^]*● Vaza memória 06/)
    made.state.panel = manual([module('01', { problemas: { Crítica: Array.from({ length: 7 }, (_, at) => problem(`c${at}`)) } })])
    await made.key('r')
    assert.match(made.text(), /● c4 01\n\s+\+2\n/)
    assert.doesNotMatch(made.text(), /● c5/)
  })
  it('project-overview · Detalhe do cursor', async () => {
    const files = Array.from({ length: 14 }, (_, at) => `src/f${at}.ts`)
    const made = await onManual({ panel: { ...PANEL, cobertura: { total: 17, grupos: [...PANEL.cobertura.grupos, { grupo: 'src/', arquivos: files }] } }, isDocked: true })
    await goTo(made, 'cob:app/Services/')
    assert.match(made.text(), /Sem módulo \(17\)\n\s*app\/Services\/ · 3 arquivos\n\s+app\/Services\/A\.php\n\s+app\/Services\/B\.php\n\s+app\/Services\/C\.php\n\s*src\/ · 14/)
    await goTo(made, 'cob:src/')
    assert.match(made.text(), /src\/f8\.ts\n\s+… \+5 \(no Workbench, tudo\)\n/)
    assert.doesNotMatch(made.text(), /A\.php|f9\.ts/)
  })
  it('project-overview · Detalhe do módulo', async () => {
    const made = await onManual({ panel: PANEL })
    await goTo(made, 'mod:05')
    assert.match(made.detail(), /^Alta: Falta teste · src\/a\.ts:1\nBaixa: Nome ruim[^]*alterados desde a análise \(4\):\n\s+app\/src\/a\.ts\n[^]*app\/src\/d\.ts$/)
  })
  it('alterações desconhecidas e um módulo ainda não analisado', async () => {
    const made = await onManual({ panel: manual([module('01', { alteracoes: null }), module('02', { alteracoes: null, pendente: true })]) })
    assert.match(made.text(), /01 Módulo 01 \? alterados/)
    assert.match(made.text(), /02 Módulo 02 ainda não analisado/)
  })
  it('project-overview · Validação acusa segredo', async () => {
    const made = await onManual({ panel: manual([], { validacao: { erros: [{ txt: 'possível segredo: chave AWS', arquivo: 'modulos/03-git.html', linha: 12 }, { txt: 'página ausente', arquivo: null, linha: null }], avisos: [{ txt: 'campo desconhecido', arquivo: null, linha: null }] } }) })
    assert.match(made.text(), /Validação · 2 erros · 1 aviso\n\s*✕ modulos\/03-git\.html:12 · possível segredo: chave AWS\n\s*✕ página ausente\n\s*! campo desconhecido/)
  })
})

describe('project-overview: leitura do manual', () => {
  it('project-overview · Atualizar à mão', async () => {
    const made = await onManual({ panel: PANEL })
    assert.equal(reads(made.calls), 1)
    const [argv = []] = made.calls.filter(one => one.includes('painel'))
    assert.deepEqual(argv.slice(2), ['painel', '--json', '--raiz', '/app'])
    made.state.panel = manual([module('09', { titulo: 'Novo' })])
    await made.key('r')
    assert.equal(reads(made.calls), 2)
    assert.match(made.text(), /09 Novo/)
  })
  it('project-overview · Depois de o agente atualizar', async () => {
    const made = await onManual({ panel: PANEL })
    made.state.panel = manual([{ ...FIVE, alteracoes: 0, desatualizado: false }])
    await made.studio.turnEnded()
    await made.settle()
    assert.doesNotMatch(made.text(), /DESATUALIZADO/)
    await made.key('[')
    const before = reads(made.calls)
    await made.studio.turnEnded()
    assert.equal(reads(made.calls), before)
  })
  it('project-overview · Leitura lenta', async () => {
    const made = await onManual({ python: argv => (argv.includes('painel') ? { exitCode: 1, isLate: true } : undefined) })
    assert.match(made.text(), /a leitura não terminou · r tenta de novo/)
    made.state.python = undefined
    made.state.panel = PANEL
    await made.key('r')
    assert.doesNotMatch(made.text(), /não terminou/)
    made.state.python = argv => (argv.includes('painel') ? { exitCode: 1, isLate: true } : undefined)
    await made.key('r')
    assert.match(made.text(), /a leitura não terminou[^]*05 Pagamentos/)
  })
  it('um pedido durante a leitura vira uma só depois dela', async () => {
    let finish = (_: { stdout: string }) => {}
    const made = await onManual({ python: argv => (argv.includes('painel') ? new Promise(done => (finish = done)) : undefined) })
    const project = made.studio.project
    void project.readManual()
    void project.readManual()
    void project.readManual()
    await made.settle()
    assert.equal(reads(made.calls), 1)
    finish({ stdout: JSON.stringify(PANEL) })
    await made.settle()
    assert.equal(reads(made.calls), 2)
    finish({ stdout: JSON.stringify(PANEL) })
    await made.settle()
    assert.equal(reads(made.calls), 2)
  })
  it('project-overview · Projeto sem manual', async () => {
    const made = await onManual()
    assert.match(made.words(), /Este projeto não tem Manual Técnico c criar manual/)
    assert.match(made.hint('c') ?? '', /cada módulo \(~15 min, ~250 mil tokens\)/)
    await made.key('c')
    assert.equal(made.fake.prompt.text, 'use a skill ec-studio-manual-tecnico: criar')
    assert.deepEqual(made.fake.sent, [])
  })
  it('sem python3, com um antigo e com o script falhando, o Resumo continua', async () => {
    for (const exitCode of [-1, 1]) {
      const made = await onManual({ python: () => ({ exitCode }) })
      assert.match(made.words(), /o manual precisa do python3 3\.9 ou mais novo/)
    }
    const made = await onManual({ python: argv => (argv.includes('painel') ? { exitCode: 3, stderr: 'config.json inválido: linha 2\nmais' } : undefined) })
    assert.match(made.text(), /config\.json inválido: linha 2/)
    assert.doesNotMatch(made.text(), /mais$/m)
    await made.key('[')
    assert.match(made.text(), /◆ app/)
  })
})

describe('project-overview: pedidos e ações do manual', () => {
  it('project-overview · Atualizar os desatualizados', async () => {
    const made = await onManual({ panel: PANEL })
    await goTo(made, 'cob:app/Services/')
    assert.equal(made.hint('u'), 'atualizar 2 módulos (~30 min, ~500 mil tokens)')
    await made.key('u')
    assert.equal(made.fake.prompt.text, 'use a skill ec-studio-manual-tecnico: atualizar alterados')
    assert.deepEqual(made.fake.sent, [])
  })
  it('num módulo, u pede só ele; o botão pede sempre os desatualizados', async () => {
    const made = await onManual({ panel: PANEL })
    await goTo(made, 'mod:03')
    assert.equal(made.hint('u'), 'atualizar 03 (~15 min, ~250 mil tokens)')
    await made.key('u')
    assert.equal(made.fake.prompt.text, 'use a skill ec-studio-manual-tecnico: atualizar 03')
    assert.match(made.text(), /atualizar 2 módulos/)
    assert.equal(costOf(4), '(~60 min, ~1 milhão de tokens)')
    assert.equal(costOf(6), '(~90 min, ~1,5 milhão de tokens)')
    assert.equal(costOf(17), '(~255 min, ~4,25 milhões de tokens)')
  })
  it('project-overview · Nada desatualizado', async () => {
    const made = await onManual({ panel: manual([module('01')], { cobertura: { total: 1, grupos: [{ grupo: 'src/', arquivos: ['src/a'] }] } }) })
    await goTo(made, 'cob:src/')
    await made.key('u')
    assert.match(made.toasts.at(-1) ?? '', /nada desatualizado/)
    assert.equal(made.fake.prompt.text, '')
  })
  it('project-overview · Módulo novo', async () => {
    const made = await onManual({ panel: PANEL })
    assert.match(made.hint('n') ?? '', /novo módulo \(~15 min, ~250 mil tokens\)/)
    await made.key('n')
    await made.enter('Notificações')
    assert.equal(made.fake.prompt.text, 'use a skill ec-studio-manual-tecnico: novo-modulo Notificações')
    assert.deepEqual(made.fake.sent, [])
    assert.equal(cleanField(' /a\nb '), 'a b')
    assert.equal(cleanField('x'.repeat(200)).length, 80)
    await made.key('n')
    await made.enter('  ')
    assert.equal(made.studio.ui.field(), undefined)
    assert.match(made.fake.prompt.text, /Notificações$/)
  })
  it('project-overview · Benchmark de change inexistente', async () => {
    const made = await onManual({ panel: PANEL, files: { '/app/openspec/changes/archive/2026-12-01-antiga/tasks.md': '' } })
    await made.key('b')
    await made.enter('nao-existe')
    assert.match(made.text(), /change não encontrada/)
    assert.equal(made.fieldText(), 'nao-existe')
    assert.equal(made.fake.prompt.text, '')
    await made.enter('../../etc')
    assert.match(made.text(), /change não encontrada/)
    await made.enter('antiga')
    assert.equal(made.studio.ui.field(), undefined)
    assert.equal(made.fake.prompt.text, 'use a skill ec-studio-manual-tecnico: benchmark antiga')
  })
  it('project-overview · Regenerar o índice', async () => {
    const made = await onManual({ panel: PANEL })
    const indexes = () => made.calls.filter(one => one.includes('indice')).length
    await made.key('i')
    assert.match(made.text(), /i de novo regenera o índice/)
    assert.equal(indexes(), 0)
    await made.key('j', 'i')
    assert.equal(indexes(), 0)
    made.state.panel = manual([], { validacao: { erros: [], avisos: [{ txt: 'um aviso', arquivo: null, linha: null }] } })
    await made.key('i')
    assert.equal(indexes(), 1)
    assert.match(made.text(), /Validação · 0 erros · 1 aviso/)
    made.state.python = argv => (argv.includes('indice') ? { exitCode: 1, stderr: 'sem permissão\nmais' } : undefined)
    await made.key('i', 'i')
    assert.match(made.toasts.at(-1) ?? '', /índice: sem permissão$/)
  })
  it('project-overview · Arquivo suspeito', async () => {
    const files = { '/app/manual_tecnico/modulos/03-git.html': '', '/app/manual_tecnico/docs/bench.html': '', '/app/manual_tecnico/index.html': '', '/app/manual_tecnico/modulos/fora.html': '' }
    const made = await onManual({ panel: { ...PANEL, modulos: [module('01', { arquivo: '../../etc/passwd' }), module('02', { arquivo: '-x.html' }), module('03', { arquivo: '03-git.html' }), module('04', { arquivo: 'fora.html' })] }, files })
    const real = made.fake.host.fs.real
    made.fake.host.fs.real = async path => (path.endsWith('fora.html') ? '/etc/fora.html' : real(path))
    for (const num of ['01', '02', '04']) {
      const before = made.toasts.length
      await goTo(made, `mod:${num}`)
      await made.key('o')
      assert.match(made.toasts.slice(before).join(), /arquivo inválido no manifesto/, num)
    }
    assert.deepEqual(made.opened, [])
    for (const key of ['mod:03', 'bench:bench.html', 'crit:0', 'cob:app/Services/']) {
      await goTo(made, key)
      await made.key('o')
    }
    assert.deepEqual(made.opened, ['modulos/03-git.html', 'docs/bench.html', 'modulos/03-git.html', 'index.html'].map(path => `/app/manual_tecnico/${path}`))
  })
  it('project-overview · Ajuda na sub-aba Manual', async () => {
    const made = await onManual({ panel: PANEL })
    await made.key('0')
    const help = made.text()
    assert.match(help, /Aba Projeto › Manual/)
    for (const [key, words] of [['u', 'atualizar o módulo'], ['n', 'módulo novo'], ['b', 'benchmark'], ['c', 'criar um'], ['i', 'index.html'], ['o', 'navegador']]) assert.match(help, new RegExp(`^\\s*${key}\\s+[^]*?${words}`, 'm'))
  })
})
