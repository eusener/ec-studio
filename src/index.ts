// index.ts: a parte servidor do plugin: o comando /ec-projeto, o subagente goldfish, a extensão das
// skills openspec-* e o registro da change em que o agente está mexendo.
import { Plugin } from '@opencode/plugin'

import { activityFilePath } from './activity.ts'
import { nodeSystem } from './exec.ts'
import { EXTENSION_MARK, GOLDFISH_DESCRIPTION, GOLDFISH_SYSTEM, extensionForSkill } from './extensions.ts'
import { changeOfCall } from './openspec.ts'
import { collectOverview, projectAsk } from './project.ts'

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

export default Plugin.define({
  id: 'ec-studio',
  async setup(ctx) {
    const ask = async (): Promise<string> => projectAsk(await collectOverview(nodeSystem, ctx.location?.directory ?? process.cwd()))

    await ctx.command.transform(editor => {
      editor.add({
        name: 'ec-projeto',
        description: 'Resume o projeto atual: git, linguagens e stack',
        execute: async call => void (await ctx.session.prompt({ sessionID: call.sessionID, text: await ask(), delivery: call.delivery })),
      })
    })

    await ctx.agent.transform(editor => {
      editor.update('ec-spec-goldfish', agent => {
        agent.description = GOLDFISH_DESCRIPTION
        agent.mode = 'subagent'
        agent.system = GOLDFISH_SYSTEM
        // Só lê: o valor dele é não saber nada além dos arquivos que recebe.
        agent.permissions.push({ action: '*', resource: '*', effect: 'deny' }, { action: 'read', resource: '*', effect: 'allow' })
      })
    })

    await ctx.skill.transform(editor => {
      for (const { id } of editor.list()) {
        const extension = extensionForSkill(id)
        if (extension === undefined) continue
        editor.update(id, skill => {
          if (!skill.content.includes(EXTENSION_MARK)) skill.content += extension
        })
      }
    })

    await ctx.tool.hook('execute.before', async event => {
      const activity = isRecord(event.input) ? changeOfCall(event.tool, event.input) : undefined
      if (activity === undefined) return
      // Sem o arquivo, o painel só deixa de mostrar o que está em execução.
      await nodeSystem.fs.write(activityFilePath(nodeSystem), `${JSON.stringify(activity)}\n`).catch(() => undefined)
    })

    // Uma skill lida na hora pela ferramenta não passa pela extensão acima.
    await ctx.tool.hook('execute.after', async event => {
      if (event.tool !== 'skill' || event.status !== 'completed' || !isRecord(event.input)) return
      const name = event.input.name ?? event.input.skill
      const extension = typeof name === 'string' ? extensionForSkill(name) : undefined
      const { content } = event.result
      if (extension === undefined || typeof content !== 'string' || content.includes(EXTENSION_MARK)) return
      event.result = { ...event.result, content: content + extension }
    })
  },
})
