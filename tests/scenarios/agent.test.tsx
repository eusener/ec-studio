// Cenários de agent-requests.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { createAgent } from '../../src/agent.ts'
import { createCore } from '../../src/core.ts'
import { createUi } from '../../src/pane/ui.ts'
import { boot, docked, withChange, workbench } from '../base.ts'
import { put } from '../harness.tsx'
import type { Studio } from '../harness.tsx'
import { fakeHost } from '../host-fake.ts'

const FILES = { 'src/a.ts': 'um\n', 'src/git.ts': 'x\n' }
const changed = (dir: string) => put(dir, { 'src/a.ts': 'dois\n' })
const onDiff = async (s: Studio) => {
  await s.key('2')
  await s.goTo(/src\/a\.ts/)
}

describe('agent-requests', () => {
  it('agent-requests · Prompt vazio', async () => {
    const { s } = await docked({ files: FILES, prepare: changed })
    await onDiff(s)
    await s.key('y')
    await s.until(() => s.prompt.text === 'Revise o diff de @src/a.ts ')
    assert.deepEqual(s.sent, [])
    assert.equal(s.focused(), false)
  })
  it('agent-requests · Diff com texto no prompt', async () => {
    const { s } = await docked({ files: FILES, prepare: changed, draft: 'depois do teste,' })
    await onDiff(s)
    await s.key('y')
    await s.until(() => s.prompt.text === 'depois do teste, Revise o diff de @src/a.ts ')
  })
  it('agent-requests · Bloco de terceiros com texto no prompt', async () => {
    for (const opts of [{ draft: 'meu rascunho' }, { noPrompt: true }]) {
      const fake = fakeHost(opts)
      const ui = createUi(fake.host, { tab: 'git' })
      const agent = createAgent(createCore(fake.host, ui, () => false), async () => undefined)
      const press = () => ui.press('y', () => agent.block('ci', 'log de fora ')) as Promise<void>
      await press()
      assert.match(fake.toasts[0] ?? '', /substituir rascunho\? y de novo/)
      assert.notEqual(fake.prompt.text, 'log de fora ')
      assert.deepEqual(fake.copied, [])
      await press()
      if (opts.noPrompt === true) assert.deepEqual(fake.copied, ['log de fora '])
      else assert.equal(fake.prompt.text, 'log de fora ')
    }
  })
  it('agent-requests · Referência com texto no prompt', async () => {
    const { s } = await docked({ files: FILES, draft: 'explique' })
    await s.goTo(/src/)
    await s.key('l')
    await s.goTo(/git\.ts/)
    await s.key('@')
    await s.until(() => s.prompt.text === 'explique @src/git.ts ')
  })
  it('agent-requests · Executar na tela inicial', async () => {
    const { s } = await boot({ session: undefined, prepare: withChange })
    await s.key('<leader>j')
    await s.key('4')
    await s.until(/add-export/)
    await s.key('x')
    await s.until(() => s.sent.length === 1)
    assert.equal(s.sent[0]?.sessionID, 'nova')
    assert.match(s.sent[0]?.text ?? '', /openspec-apply-change.*"add-export"/)
    assert.deepEqual(s.route(), { type: 'session', sessionID: 'nova' })
  })
  it('a nova change digitada no campo é enviada à sessão', async () => {
    const { s } = await workbench({ prepare: withChange })
    await s.key('4')
    await s.until(/add-export/)
    await s.key('n')
    await s.until(/Enter confirma/)
    await s.type('importar csv')
    await s.key('return')
    await s.until(() => s.sent.some(one => /openspec-propose.*importar csv/.test(one.text) && one.sessionID === 's1'))
  })
  it('agent-requests · Escrita recusada', async () => {
    const { s } = await docked({ files: FILES, prepare: changed, noPrompt: true })
    await onDiff(s)
    await s.key('y')
    await s.until(() => s.alerts.length === 1)
    assert.equal(s.alerts[0]?.message, 'Revise o diff de @src/a.ts ')
    assert.match(s.alerts[0]?.title ?? '', /não foi enviado/)
    assert.deepEqual(s.sent, [])
  })
})
