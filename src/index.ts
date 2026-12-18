// src/index.ts: parte servidor unificada do plugin OpenCode `ec-studio`.
// 1. Registra `/ec-projeto` (comando + hook de prompt).
// 2. Registra o subagente somente-leitura `ec-spec-goldfish`.
// 3. Estende as skills `openspec-*` com INTENT.md e revisão elephant-goldfish.
// 4. Observa chamadas de ferramentas para destacar atividade viva do OpenSpec na TUI.
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

import { Plugin } from '@opencode/plugin'

import { GOLDFISH_DESCRIPTION, GOLDFISH_SYSTEM, extensionForSkill } from './extensions.ts'
import { changeOfCall } from './openspec.ts'
import { collectOverview, summary } from './project.ts'
import { PLUGIN_ID } from './repo.ts'

export const activityFilePath = (): string => {
  const base = process.env.XDG_RUNTIME_DIR || '/tmp'

  return `${base}/opencode-ec-studio/activity.json`
}

const recordActivity = async (activity: { change: string; what: string; at: number }): Promise<void> => {
  try {
    const file = activityFilePath()
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, `${JSON.stringify(activity)}\n`, 'utf8')
  } catch {
    // Non-fatal: the TUI simply won't show live activity highlight.
  }
}

export default Plugin.define({
  id: PLUGIN_ID,
  async setup(ctx) {
    // 1. Comando `/ec-projeto`
    if (ctx.command?.transform !== undefined) {
      await ctx.command.transform(editor => {
        if (editor.get('ec-projeto') === undefined) {
          editor.update('ec-projeto', cmd => {
            cmd.description = 'Atualiza e resume os detalhes do projeto atual (git, linguagens, stack)'
            cmd.template =
              'Resuma os detalhes do projeto atual (identidade, git, último commit, linguagens e stack) a partir dos dados abaixo:\n$ARGUMENTS'
          })
        }
      })
    }

    if (ctx.session?.hook !== undefined) {
      await ctx.session.hook('prompt', async event => {
        const text = event.prompt.text.trim()

        if (text === '/ec-projeto' || text.startsWith('/ec-projeto ')) {
          const dir = ctx.location?.directory ?? process.cwd()
          const overview = await collectOverview(dir)
          event.prompt.text = `Apresente exatamente o resumo do projeto abaixo sem inventar dados:\n\n\`\`\`\n${summary(overview)}\n\`\`\``
        }
      })
    }

    // 2. Subagente goldfish (somente leitura)
    await ctx.agent.transform(editor => {
      editor.update('ec-spec-goldfish', agent => {
        agent.description = GOLDFISH_DESCRIPTION
        agent.mode = 'subagent'
        agent.system = GOLDFISH_SYSTEM
        agent.tools = {
          read: true,
          write: false,
          edit: false,
          bash: false,
          glob: false,
          grep: false,
        }
      })
    })

    // 3. Extensão das skills openspec-*
    if (ctx.skill?.transform !== undefined) {
      await ctx.skill.transform(editor => {
        for (const skill of editor.list()) {
          const id = skill.id ?? skill.name ?? ''
          const ext = extensionForSkill(id)

          if (ext === undefined) continue
          editor.update(id, target => {
            if (typeof target.content === 'string' && !target.content.includes('Extensão do mod ec-spec')) {
              target.content = target.content + ext
            } else if (typeof target.prompt === 'string' && !target.prompt.includes('Extensão do mod ec-spec')) {
              target.prompt = target.prompt + ext
            }
          })
        }
      })
    }

    // 4. Hooks de ferramentas (atividade viva OpenSpec + fallback de skills sob demanda)
    await ctx.tool.hook('execute.before', async (event, extra) => {
      const input = event.input ?? event.args ?? extra?.args ?? {}
      const activity = changeOfCall(String(event.tool), input)

      if (activity !== undefined) {
        await ctx.storage.set('activity', activity).catch(() => undefined)
        await recordActivity(activity)
      }
    })

    await ctx.tool.hook('execute.after', async event => {
      const toolName = String(event.tool).toLowerCase()

      if (toolName === 'skill' && event.status !== 'error') {
        const input = event.input ?? event.args ?? {}
        const skillName =
          typeof input.name === 'string'
            ? input.name
            : typeof input.skill === 'string'
              ? input.skill
              : ''
        const ext = extensionForSkill(skillName)

        if (ext !== undefined) {
          if (event.result && typeof event.result.output === 'string' && !event.result.output.includes('Extensão do mod ec-spec')) {
            event.result = { ...event.result, output: event.result.output + ext }
          } else if (typeof event.output === 'string' && !event.output.includes('Extensão do mod ec-spec')) {
            event.output = event.output + ext
          }
        }
      }
    })
  },
})
