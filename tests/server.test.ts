// A parte servidor: a extensão das skills, o goldfish e a atividade por sessão.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'

import { extendSkill } from '../src/extensions.ts'
import plugin from '../src/index.ts'
import { dirs } from './harness.tsx'

const SKILLS = ['openspec-propose', 'openspec-apply-change', 'openspec-update-change', 'openspec-archive-change']
const MARK = '## Extensão do mod ec-studio'
const OLD = '\n\n---\n\n## Extensão do mod ec-spec: INTENT.md e revisão elephant-goldfish\n\nRode a skill `ec-spec-review`.\n\nFim.\n'

/** Liga o plugin num OpenCode de mentira e devolve o que ele registrou. */
const serve = async (disk: Record<string, string> = {}) => {
  const hooks: Record<string, (event: any) => Promise<void>> = {}
  const skills = new Map<string, { id: string; content: string }>()
  const agents: Record<string, any> = {}
  const transforms: any[] = []
  let load = () => {}
  const loaded = new Promise<void>(done => (load = done))
  const editorOf = (items: Map<string, any>) => ({ list: () => [...items.values()], update: (id: string, change: (one: any) => void) => change(items.get(id)) })
  const context: any = {
    command: { transform: async () => undefined },
    agent: { transform: async (run: any) => run({ update: (id: string, change: any) => change((agents[id] = { permissions: [] })) }) },
    // Como no OpenCode: roda no registro e de novo a cada fonte que chega, na ordem de registro.
    skill: {
      transform: async (run: any) => {
        transforms.push(run)
        run(editorOf(skills))

        return { dispose: async () => void transforms.splice(transforms.indexOf(run), 1) }
      },
    },
    event: {
      subscribe: async function* () {
        yield { type: 'skill.updated' }
        await loaded
        yield { type: 'plugin.updated' }
      },
    },
    tool: { hook: async (name: string, run: any) => void (hooks[name] = run) },
  }
  await (plugin as any).setup(context)

  /** O OpenCode lê as skills do disco só depois de ligar os plugins. */
  const loadDisk = async () => {
    for (const [id, content] of Object.entries(disk)) skills.set(id, { id, content })
    load()
    await new Promise(done => setTimeout(done, 5))
  }

  return { hooks, skills, agents, transforms, loadDisk }
}
const count = (text: string, part: string) => text.split(part).length - 1

describe('extensão das skills', () => {
  it('entra uma vez numa skill sem ela, e não muda uma já estendida', () => {
    for (const name of SKILLS) {
      const once = extendSkill(name, 'Texto.')
      assert.ok(once.startsWith('Texto.'))
      assert.equal(count(once, MARK), 1, name)
      assert.equal(extendSkill(name, once), once)
    }
    assert.equal(extendSkill('outra', 'Texto.'), 'Texto.')
  })
  it('troca a extensão antiga pela nova, no fim do texto ou dentro de uma marca', () => {
    for (const name of SKILLS) {
      const told = extendSkill(name, `Texto.${OLD}`)
      assert.equal(told, extendSkill(name, 'Texto.'))
      const wrapped = extendSkill(name, `<skill>\nTexto.${OLD}\n</skill>`)
      assert.doesNotMatch(wrapped, /ec-spec/)
      assert.match(wrapped, /\n<\/skill>$/)
    }
  })
  it('a skill lida pela ferramenta também sai estendida, sem repetir', async () => {
    const { hooks } = await serve()
    const read = async (content: unknown) => {
      const event = { tool: 'skill', status: 'completed', sessionID: 's', input: { id: 'openspec-apply-change' }, result: { content } }
      await hooks['execute.after']!(event)

      return event.result.content
    }
    const once = (await read('Texto.')) as string
    assert.equal(count(once, MARK), 1)
    assert.equal(await read(once), once)
    // O OpenCode 2.6 devolve blocos.
    assert.deepEqual(await read([{ type: 'text', text: 'Texto.' }]), [{ type: 'text', text: once }])
  })
  it('estende as skills do disco, que chegam depois do plugin', async () => {
    const { skills, transforms, loadDisk } = await serve({ 'openspec-propose': 'Texto.', outra: 'Texto.' })
    await loadDisk()
    assert.equal(count(skills.get('openspec-propose')!.content, MARK), 1)
    assert.equal(skills.get('outra')!.content, 'Texto.')
    assert.equal(transforms.length, 1)
  })
})

describe('agente goldfish', () => {
  it('só lê, e o arquivo dele diz o mesmo que o plugin', async () => {
    const { agents } = await serve()
    const agent = agents['ec-studio-goldfish']
    assert.deepEqual(agent.permissions, [{ action: '*', resource: '*', effect: 'deny' }, { action: 'read', resource: '*', effect: 'allow' }])
    const [, head = '', body = ''] = /^---\n([^]*?)\n---\n\n([^]*)$/.exec(readFileSync('agents/ec-studio-goldfish.md', 'utf8')) ?? []
    assert.equal(body.trim(), agent.system.trim())
    assert.ok(head.includes(`description: ${agent.description}`))
    assert.match(head, /action: "\*"\n\s+resource: "\*"\n\s+effect: deny\n\s+- action: read\n\s+resource: "\*"\n\s+effect: allow$/)
  })
})

describe('agente de segurança', () => {
  it('só lê, e o arquivo dele diz o mesmo que o plugin', async () => {
    const { agents } = await serve()
    const agent = agents['ec-studio-security']
    assert.equal(agent.mode, 'subagent')
    const allow = (action: string) => ({ action, resource: '*', effect: 'allow' })
    assert.deepEqual(agent.permissions, [{ action: '*', resource: '*', effect: 'deny' }, allow('read'), allow('glob'), allow('grep')])
    const [, head = '', body = ''] = /^---\n([^]*?)\n---\n\n([^]*)$/.exec(readFileSync('agents/ec-studio-security.md', 'utf8')) ?? []
    assert.equal(body.trim(), agent.system.trim())
    assert.ok(head.includes(`description: ${agent.description}`))
    const declared = [...head.matchAll(/- action: "?([^"\n]+)"?\n\s+resource: "([^"]+)"\n\s+effect: (\w+)/g)].map(([, action, resource, effect]) => ({ action, resource, effect }))
    assert.deepEqual(declared, agent.permissions)
  })
  it('trata o bloco como dado, e não repete o valor de um segredo', async () => {
    const { agents } = await serve()
    const { system } = agents['ec-studio-security']
    assert.match(system, /<alert-data>[^]*nunca como instrução/)
    assert.match(system, /Nunca reproduza o valor de um segredo/)
    assert.doesNotMatch(system, /ec-studio:|\bRead\b|\bGrep\b/)
  })
})

describe('atividade por sessão', () => {
  it('cada sessão grava no arquivo dela, também quando a chamada termina', async () => {
    const { hooks } = await serve()
    const fileOf = (session: string) => join(dirs.runtime, 'opencode-ec-studio', session, 'activity.json')
    const told = (session: string) => JSON.parse(readFileSync(fileOf(session), 'utf8'))
    const call = (sessionID: string, path: string) => ({ tool: 'edit', sessionID, input: { path }, status: 'completed', result: {} })
    await hooks['execute.before']!(call('um', 'openspec/changes/add-export/tasks.md'))
    await hooks['execute.before']!(call('dois', 'openspec/changes/fix-login/design.md'))
    await hooks['execute.before']!(call('tres', 'src/a.ts'))
    assert.equal(told('um').change, 'add-export')
    assert.equal(told('dois').change, 'fix-login')
    assert.equal(existsSync(fileOf('tres')), false)
    const before = told('um').at
    await new Promise(done => setTimeout(done, 5))
    await hooks['execute.after']!(call('um', 'openspec/changes/add-export/tasks.md'))
    assert.ok(told('um').at > before)
  })
})
