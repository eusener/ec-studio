// index.ts: a parte servidor do plugin: o comando /ec-projeto, os subagentes goldfish e security, a
// extensão das skills openspec-* e o registro da change em que o agente está mexendo.
import { Plugin } from '@opencode/plugin'

import { activityFilePath, cleanSessions } from './activity.ts'
import { nodeSystem } from './exec.ts'
import { GOLDFISH_DESCRIPTION, GOLDFISH_SYSTEM, extendSkill } from './extensions.ts'
import { collectOverview, projectAsk } from './project/collect.ts'
import { SECURITY_DESCRIPTION, SECURITY_SYSTEM, SECURITY_TOOLS } from './security/agent.ts'
import { changeOfCall } from './spec/parse.ts'

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

export default Plugin.define({
  id: 'ec-studio',
  async setup(ctx) {
    const ask = async (): Promise<string> => projectAsk(await collectOverview(nodeSystem, ctx.location?.directory ?? process.cwd()).catch(() => undefined))

    await ctx.command.transform(editor => {
      editor.add({
        name: 'ec-projeto',
        description: 'Resume o projeto atual: git, linguagens e stack',
        execute: async call => void (await ctx.session.prompt({ sessionID: call.sessionID, text: await ask(), delivery: call.delivery })),
      })
    })

    await ctx.agent.transform(editor => {
      editor.update('ec-studio-goldfish', agent => {
        agent.description = GOLDFISH_DESCRIPTION
        agent.mode = 'subagent'
        agent.system = GOLDFISH_SYSTEM
        // Só lê: o valor dele é não saber nada além dos arquivos que recebe.
        agent.permissions.push({ action: '*', resource: '*', effect: 'deny' }, { action: 'read', resource: '*', effect: 'allow' })
      })
      editor.update('ec-studio-security', agent => {
        agent.description = SECURITY_DESCRIPTION
        agent.mode = 'subagent'
        agent.system = SECURITY_SYSTEM
        // O texto dos alertas é de terceiros: mesmo que ele desse ordens, daqui nada muda.
        agent.permissions.push({ action: '*', resource: '*', effect: 'deny' }, ...SECURITY_TOOLS.map(action => ({ action, resource: '*', effect: 'allow' as const })))
      })
    })

    // As transformações rodam na ordem de registro, e o OpenCode registra as skills do disco depois de
    // ligar os plugins: esta entra de novo quando ele avisa que terminou, para vir depois delas.
    const extend = () =>
      ctx.skill.transform(editor => {
        for (const { id } of editor.list()) {
          editor.update(id, skill => {
            skill.content = extendSkill(id, skill.content)
          })
        }
      })
    let extension = await extend()
    void (async () => {
      for await (const { type } of ctx.event.subscribe()) {
        if (type !== 'plugin.updated') continue
        await extension.dispose()
        extension = await extend()
      }
    })().catch(() => undefined)

    /** Diz ao painel da sessão em que change o agente mexe. Sem o arquivo, ele só deixa de mostrar. */
    const note = async (event: { tool: string; sessionID: string; input: unknown }) => {
      const activity = isRecord(event.input) ? changeOfCall(event.tool, event.input) : undefined
      if (activity !== undefined) await nodeSystem.fs.write(activityFilePath(nodeSystem, event.sessionID), `${JSON.stringify(activity)}\n`).catch(() => undefined)
    }
    await ctx.tool.hook('execute.before', note)
    await ctx.tool.hook('execute.after', async event => {
      // De novo, agora com o resultado no disco: é o que faz uma change recém-criada aparecer.
      await note(event)
      if (event.tool !== 'skill' || event.status !== 'completed' || !isRecord(event.input)) return
      // Uma skill lida antes daquele aviso não passou pela extensão acima. As versões mudaram o nome do
      // campo e o formato do resultado.
      const name = event.input.id ?? event.input.name ?? event.input.skill
      const { content } = event.result
      if (typeof name !== 'string' || content === undefined) return
      const extended = typeof content === 'string' ? extendSkill(name, content) : content.map(one => (one.type === 'text' ? { ...one, text: extendSkill(name, one.text) } : one))
      event.result = { ...event.result, content: extended }
    })
    void cleanSessions(nodeSystem)
  },
})
