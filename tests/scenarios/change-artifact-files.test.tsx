// Cenários de change-artifact-files: a sub-aba Docs, a edição rápida, o Helix e a reconciliação.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'

import { docked, workbench } from '../base.ts'
import type { Given } from '../base.ts'
import type { Studio } from '../harness.tsx'

import { FULL, SPEC, activity, programs, specs, withChanges } from '../spec-base.ts'
import type { ChangeFiles } from '../spec-base.ts'

const at = (dir: string, file: string, change = 'add-export') => join(dir, 'openspec/changes', change, file)
const text = (dir: string, file: string, change?: string) => readFileSync(at(dir, file, change), 'utf8')

/** O painel na sub-aba Docs da change `add-export`. */
const docs = async (one: ChangeFiles = FULL, more: Record<string, ChangeFiles> = {}, given: Given = {}) => {
  const { prepare, ...rest } = given
  const made = await docked({
    ...rest,
    prepare: dir => {
      withChanges({ 'add-export': one, ...more })(dir)
      prepare?.(dir)
    },
  })
  const { s } = made
  await specs(s, /add-export/)
  await s.goTo(/add-export/)
  await s.key(']')
  await s.key(']')
  await s.until(/intent|proposal/)

  return made
}
const openDoc = async (s: Studio, name: RegExp) => {
  await s.goTo(name)
  await s.key('l')
  await s.until(/voltar \(h\)/)
}
/** Abre a edição rápida do arquivo. */
const editing = async (s: Studio, name: RegExp) => {
  await openDoc(s, name)
  await s.until(/editar aqui/)
  await s.key('i')
  await s.until(/edição rápida/)
  await s.until(/INSERT/)
}
const refused = (s: Studio) => s.toasts.filter(one => /grave ou cancele a edição antes/.test(one)).length
/** Um Helix de mentira, que faz `script` com o arquivo em $1 e fecha. */
const fakeHelix = (script: string) => programs({ hx: 'echo helix 25', 'xdg-terminal-exec': `shift\n${script}` })

describe('change-artifact-files · lista', () => {
  it('change-artifact-files · Change com todos os artefatos', async () => {
    const { s } = await docs({ ...FULL, review: '- [x] ok\n' })
    const frame = await s.frame()
    const places = ['intent', 'proposal', 'spec · accounts', 'design', 'tasks', 'review'].map(name => frame.toLowerCase().search(new RegExp(`\\n[ ❯]*\\S+ ${name}`)))
    assert.ok(places.every((place, n) => place > (places[n - 1] ?? 0)), `${places}\n${frame}`)
  })
  it('change-artifact-files · Change recém-criada', async () => {
    const { s } = await docs({ proposal: '# P\n' })
    const frame = await s.frame()
    assert.match(frame, /proposal/i)
    assert.doesNotMatch(frame, /design|tasks|review\b|spec ·/i)
  })
  it('change-artifact-files · Nenhuma change ativa', async () => {
    const { s } = await docked({ prepare: withChanges({}) })
    await specs(s, /nenhuma change ativa/)
    await s.click('Docs')
    await s.until(() => s.frame().then(frame => !frame.includes('nova change')))
    assert.doesNotMatch(await s.until(/nenhuma change ativa/), /helix|editar|reconciliar/)
  })
  it('change-artifact-files · Link simbólico ou nome estranho', async () => {
    const { s } = await docs({ proposal: '# P\n', specs: { 'a b': SPEC } }, {}, { prepare: dir => symlinkSync(join(dir, 'a.ts'), at(dir, 'design.md')) })
    assert.doesNotMatch(await s.frame(), /design|a b/)
  })
  it('change-artifact-files · Tocar no rótulo', async () => {
    const { s } = await docked({ prepare: withChanges({ 'add-export': FULL }) })
    await specs(s, /1\/2/)
    await s.click('Docs')
    await s.until(/spec · accounts/)
  })
  it('change-artifact-files · Sub-aba seguinte', async () => {
    const { s } = await docked({ prepare: withChanges({ 'add-export': FULL }) })
    await specs(s, /1\/2/)
    await s.key('l')
    await s.until(/Artefatos/)
    await s.key(']')
    await s.until(/spec · accounts/)
  })
})

describe('change-artifact-files · leitura', () => {
  it('change-artifact-files · Abrir a proposta', async () => {
    const { s } = await docs()
    await openDoc(s, /proposal/)
    const frame = await s.until(/Texto forte\./)
    assert.match(frame, /proposal/)
    assert.doesNotMatch(frame, /# Proposta|\*\*/)
  })
  it('change-artifact-files · Arquivo mudou no disco', async () => {
    const { s, dir } = await docs()
    await openDoc(s, /proposal/)
    await s.until(/Texto forte/)
    writeFileSync(at(dir, 'proposal.md'), '# Outra\n\nTexto novo.\n')
    activity('add-export', 'editando proposal.md')
    await s.until(/Texto novo\./)
  })
  it('change-artifact-files · Arquivo sumiu', async () => {
    const { s, dir } = await docs()
    await openDoc(s, /design/)
    rmSync(at(dir, 'design.md'))
    await s.key('r')
    await s.until(() => s.toasts.some(one => /design.* não existe mais/i.test(one)))
    const frame = await s.until(/spec · accounts/)
    assert.doesNotMatch(frame, /voltar \(h\)/)
  })
  it('volta à lista quando a change inteira é arquivada', async () => {
    const { s, dir } = await docs(FULL, { outra: FULL })
    await openDoc(s, /proposal/)
    renameSync(join(dir, 'openspec/changes/add-export'), join(dir, 'openspec/changes/archive-add'))
    rmSync(join(dir, 'openspec/changes/archive-add'), { recursive: true })
    await s.key('r')
    await s.until(() => s.toasts.some(one => /não existe mais/.test(one)))
    assert.doesNotMatch(await s.until(/outra/), /voltar \(h\)/)
  })
  it('change-artifact-files · Arquivo de 120 000 caracteres', async () => {
    const big = `${'linha de tarefa\n'.repeat(7499)}FIM\n`
    const { s, dir } = await docs({ ...FULL, tasks: big })
    await openDoc(s, /tasks/)
    const frame = await s.until(/arquivo incompleto/)
    assert.match(frame, /helix \(e\)/)
    assert.doesNotMatch(frame, /editar aqui/)
    await s.key('i')
    await s.key('g')
    const end = await s.until(/linha de/)
    assert.doesNotMatch(end, /FIM|edição rápida/)
    assert.equal(text(dir, 'tasks.md'), big)
  })
  it('change-artifact-files · Tocar em design no Detalhe', async () => {
    const { s } = await docked({ prepare: withChanges({ 'add-export': { ...FULL, design: '# Desenho\n\nCorpo do design.\n' } }) })
    await specs(s, /1\/2/)
    await s.key('l')
    await s.until(/Artefatos/)
    await s.click('design ⇐')
    await s.until(/Corpo do design\./)
  })
  it('change-artifact-files · Tocar em specs com várias capabilities', async () => {
    const { s } = await docked({ prepare: withChanges({ 'add-export': { ...FULL, specs: { accounts: SPEC, billing: SPEC } } }) })
    await specs(s, /1\/2/)
    await s.key('l')
    await s.until(/Artefatos/)
    await s.click('specs ⇐')
    const frame = await s.until(/spec · billing/)
    assert.match(frame, /❯ \S+ spec · accounts/)
    assert.doesNotMatch(frame, /voltar \(h\)/)
  })
  it('no Workbench o documento acompanha o cursor', async () => {
    const { s } = await workbench({ prepare: withChanges({ 'add-export': FULL }) })
    await s.key('4')
    await s.until(/Artefatos/)
    await s.click('Docs')
    await s.goTo(/proposal/)
    await s.until(/Texto forte/)
    await s.goTo(/spec · accounts/)
    await s.until(/O sistema SHALL fazer/)
  })
})

describe('change-artifact-files · edição rápida', () => {
  it('change-artifact-files · Ajuste confirmado', async () => {
    const { s, dir } = await docs()
    await editing(s, /tasks/)
    await s.type('Nota ')
    await s.key('return')
    await s.until(() => text(dir, 'tasks.md').includes('Nota '))
    await s.until(/voltar \(h\)/)
    await s.until(/reconciliar \(1\)/)
    // Nenhum pedido sai sozinho.
    assert.equal(s.sent.length, 0)
  })
  it('change-artifact-files · Edição sem reconciliar', async () => {
    const { s, dir } = await docs()
    await editing(s, /design/)
    await s.type('x')
    await s.key('return')
    await s.until(() => text(dir, 'design.md').includes('x'))
    await s.until(/reconciliar \(1\)/)
    assert.equal(s.sent.length, 0)
    assert.equal(s.prompt.text, '')
  })
  it('change-artifact-files · Edição cancelada', async () => {
    const { s, dir } = await docs()
    const before = text(dir, 'proposal.md')
    await editing(s, /proposal/)
    await s.type('lixo')
    await s.click('cancelar')
    await s.until(/voltar \(h\)/)
    assert.equal(text(dir, 'proposal.md'), before)
    assert.doesNotMatch(await s.frame(), /reconciliar/)
  })
  it('change-artifact-files · Gravação sem diferença', async () => {
    const { s, dir } = await docs()
    const before = text(dir, 'proposal.md')
    await editing(s, /proposal/)
    await s.key('return')
    await s.until(/voltar \(h\)/)
    assert.equal(text(dir, 'proposal.md'), before)
    assert.doesNotMatch(await s.frame(), /reconciliar/)
  })
  it('change-artifact-files · Fim de linha preservado', async () => {
    const { s, dir } = await docs({ ...FULL, proposal: 'um\r\ndois\r\n' })
    await editing(s, /proposal/)
    await s.type('X')
    await s.key('return')
    await s.until(() => text(dir, 'proposal.md').includes('X'))
    const told = text(dir, 'proposal.md')
    assert.match(told, /\r\n$/)
    assert.equal(told.split('\n').length, told.split('\r\n').length)
  })
  it('change-artifact-files · Atalho de aba do prompt durante a edição', async () => {
    const { s } = await docs()
    await editing(s, /proposal/)
    await s.type('rascunho')
    await s.click('1 Arquivos')
    await s.until(() => refused(s) > 0)
    assert.match(await s.frame(), /rascunho/)
    assert.match(await s.frame(), /edição rápida/)
  })
  it('change-artifact-files · j durante a edição', async () => {
    const { s } = await docs()
    await editing(s, /proposal/)
    await s.key('j')
    await s.key('4')
    assert.match(await s.until(/j4/), /edição rápida/)
    assert.equal(refused(s), 0)
  })
  it('change-artifact-files · Troca de aba durante a edição', async () => {
    const { s } = await docs()
    await editing(s, /proposal/)
    await s.type('rascunho')
    await s.key('escape')
    await s.key('<leader>j')
    await s.until(/CODE/)
    for (const [n, key] of ['1', ']', '['].entries()) {
      await s.key(key)
      await s.until(() => refused(s) === n + 1)
      assert.match(await s.frame(), /rascunho/)
    }
  })
  it('change-artifact-files · esc na edição rápida', async () => {
    const { s, dir } = await docs()
    const before = text(dir, 'proposal.md')
    await editing(s, /proposal/)
    await s.type('rascunho')
    await s.key('escape')
    assert.equal(s.focused(), false)
    const frame = await s.until(/rascunho/)
    assert.equal(frame.split('edição rápida').length, 2, frame)
    assert.equal(frame.split('rascunho').length, 2, frame)
    assert.equal(text(dir, 'proposal.md'), before)
  })
  it('change-artifact-files · Cancelar com a navegação bloqueada', async () => {
    for (const how of ['teclado', 'clique']) {
      const { s, dir } = await docs()
      const before = text(dir, 'proposal.md')
      await editing(s, /proposal/)
      await s.type('rascunho')
      await s.key('escape')
      await s.key('<leader>j')
      await s.until(/CODE/)
      if (how === 'clique') await s.click('cancelar')
      else {
        await s.goTo(/cancelar/)
        await s.key('l')
      }
      await s.until(/voltar \(h\)/)
      assert.equal(text(dir, 'proposal.md'), before)
      await s.key('1')
      await s.until(/a\.ts/)
    }
  })
  it('change-artifact-files · Agente editou durante a edição rápida', async () => {
    const { s, dir } = await docs()
    await editing(s, /proposal/)
    await s.type('MEU ')
    writeFileSync(at(dir, 'proposal.md'), 'do agente\n')
    await s.key('r')
    await s.key('return')
    const frame = await s.until(/sobrescrever/)
    assert.match(frame, /mudou no disco/)
    assert.match(frame, /recarregar/)
    assert.match(frame, /cancelar/)
    assert.match(frame, /MEU/)
    assert.equal(text(dir, 'proposal.md'), 'do agente\n')
    // Recarregar recomeça do texto do disco.
    await s.click('recarregar')
    await s.until(/INSERT/)
    assert.match(await s.until(/do agente/), /edição rápida/)
    await s.type('Z')
    await s.key('return')
    await s.until(() => /Z/.test(text(dir, 'proposal.md')) && !/MEU/.test(text(dir, 'proposal.md')))
  })
  it('change-artifact-files · Sobrescrever depois do aviso', async () => {
    const { s, dir } = await docs()
    await editing(s, /proposal/)
    await s.type('MEU ')
    writeFileSync(at(dir, 'proposal.md'), 'do agente\n')
    await s.key('return')
    await s.until(/sobrescrever/)
    await s.key('l')
    await s.until(() => /MEU/.test(text(dir, 'proposal.md')))
    assert.doesNotMatch(text(dir, 'proposal.md'), /do agente/)
    await s.until(/voltar \(h\)/)
  })
  it('um arquivo que some durante a edição não é recriado, e o texto não se perde', async () => {
    const { s, dir } = await docs()
    await editing(s, /design/)
    await s.type('MEU')
    rmSync(at(dir, 'design.md'))
    await s.key('return')
    await s.until(() => s.alerts.some(one => one.message.includes('MEU')))
    assert.equal(existsSync(at(dir, 'design.md')), false)
  })
  it('change-artifact-files · Caminho fora da change', async () => {
    const { s, dir } = await docs()
    await editing(s, /design/)
    await s.type('MEU')
    // Entre abrir e gravar, o arquivo virou um link para fora da change.
    rmSync(at(dir, 'design.md'))
    symlinkSync(join(dir, 'a.ts'), at(dir, 'design.md'))
    await s.key('return')
    const frame = await s.until(/spec · accounts/)
    assert.doesNotMatch(frame, /voltar \(h\)/)
    assert.equal(readFileSync(join(dir, 'a.ts'), 'utf8'), 'um\n')
  })
})

describe('change-artifact-files · Helix', () => {
  it('muda o texto no Helix: relê e oferece reconciliar', async () => {
    fakeHelix('echo "do helix" > "$1"')
    const { s, dir } = await docs()
    await openDoc(s, /design/)
    await s.key('e')
    await s.until(/reconciliar \(1\)/)
    await s.until(/do helix/)
    assert.equal(text(dir, 'design.md'), 'do helix\n')
  })
  it('change-artifact-files · Helix fechado sem mudança', async () => {
    const dir = fakeHelix('touch "$0.aberto"')
    const { s } = await docs()
    await openDoc(s, /design/)
    await s.key('e')
    await s.until(() => existsSync(join(dir, 'xdg-terminal-exec.aberto')))
    await s.pause(500)
    assert.doesNotMatch(await s.frame(), /reconciliar/)
  })
  it('change-artifact-files · Navegar com o Helix aberto', async () => {
    fakeHelix('while [ ! -e "$0.fecha" ]; do sleep 0.05; done\necho novo > "$1"')
    const bin = process.env.PATH!.split(':')[0]!
    const { s } = await docs(FULL, { outra: FULL })
    await openDoc(s, /design/)
    await s.key('e')
    await s.key('h')
    await s.key('h')
    await s.until(/outra/)
    await s.goTo(/outra/)
    writeFileSync(join(bin, 'xdg-terminal-exec.fecha'), '')
    await s.pause(600)
    assert.doesNotMatch(await s.frame(), /reconciliar/)
    await s.goTo(/add-export/)
    await s.until(/reconciliar \(1\)/)
  })
  it('change-artifact-files · Sem Helix instalado', async () => {
    programs({ hx: 'exit 127' })
    const { s } = await docs()
    await openDoc(s, /design/)
    await s.key('e')
    await s.until(() => s.toasts.some(one => /Helix não encontrado/.test(one)))
    await s.key('i')
    await s.until(/edição rápida/)
  })
  it('change-artifact-files · Helix ou herdr falham', async () => {
    fakeHelix('echo "sem terminal" >&2; echo mais >&2; exit 3')
    const { s } = await docs()
    await openDoc(s, /design/)
    await s.key('e')
    await s.until(() => s.toasts.some(one => /terminal: sem terminal$/.test(one)))
    assert.match(await s.frame(), /voltar \(h\)[^\n]*editar aqui/)
  })
  it('change-artifact-files · Dentro do herdr', async () => {
    const dir = programs({
      hx: 'echo helix 25',
      herdr: `case "$2" in
split) echo '{"pane_id":"p9"}';;
run) echo "$4" > "$0.pedido"; eval "$(echo "$4" | sed "s/^hx /echo salvo > /; s/; exit$//")";;
get) exit 1;;
esac`,
    })
    process.env.HERDR_PANE_ID = 'p1'
    try {
      const { s } = await docs()
      await openDoc(s, /design/)
      await s.key('e')
      await s.until(/salvo/)
      await s.until(/reconciliar \(1\)/)
      assert.match(readFileSync(join(dir, 'herdr.pedido'), 'utf8'), /^hx '.*\/design\.md'; exit$/m)
    } finally {
      delete process.env.HERDR_PANE_ID
    }
  })
})

describe('change-artifact-files · reconciliar', () => {
  const change = async (s: Studio, name: RegExp) => {
    await editing(s, name)
    await s.type('x')
    await s.key('return')
    await s.until(/voltar \(h\)/)
    await s.key('h')
  }
  it('change-artifact-files · Reconciliar depois de editar o design', async () => {
    const { s } = await docs()
    await change(s, /design/)
    await s.until(/reconciliar \(1\)/)
    await s.key('s')
    await s.until(() => s.sent.length === 1)
    assert.match(s.sent[0]!.text, /openspec-update-change na change "add-export".*design\.md/)
    await s.until(() => s.frame().then(frame => !frame.includes('reconciliar')))
  })
  it('change-artifact-files · Dois arquivos antes de reconciliar', async () => {
    const { s } = await docs()
    await change(s, /design/)
    await change(s, /tasks/)
    await s.until(/reconciliar \(2\)/)
    await s.key('s')
    await s.until(() => s.sent.some(one => one.text.includes('design.md') && one.text.includes('tasks.md')))
  })
  it('change-artifact-files · Pendência em outra change', async () => {
    const { s } = await docs(FULL, { outra: FULL })
    await change(s, /design/)
    await s.key('h')
    await s.until(/outra/)
    await s.goTo(/outra/)
    assert.doesNotMatch(await s.frame(), /reconciliar/)
    await s.goTo(/add-export/)
    await s.until(/reconciliar \(1\)/)
  })
})
