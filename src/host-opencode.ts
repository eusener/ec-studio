// host-opencode.ts: o único arquivo que conhece a API do OpenCode. Cumpre o `Host` das áreas e a
// `Screen` da janela. O que ele usa e não é documentado está em docs/opencode-api.md.
import type { Plugin } from '@opencode/plugin/tui'
import { createMemo, createSignal } from 'solid-js'

import { nodeSystem } from './exec.ts'
import type { Host } from './host.ts'
import type { Screen } from './pane/window.ts'
import { ENTER_BIND, ENTER_COMMAND, formatChord } from './tabs.ts'

export type Context = Parameters<Plugin.Definition['setup']>[0]

export const PLUGIN_ID = 'ec-studio'

/** O atalho de entrada: a opção `enterKey`, porque o `keybinds` do OpenCode só aceita os comandos dele. */
export const enterBind = (options: Context['options']): string => {
  const { enterKey } = options

  return typeof enterKey === 'string' && enterKey.trim() !== '' ? enterKey : ENTER_BIND
}

type Node = { id?: unknown; isDestroyed?: unknown; getChildren?: () => unknown[] }
type PromptField = { plainText: string; cursorOffset?: number; insertText: (text: string) => void; setText: (text: string) => void }

const find = (from: unknown, hit: (node: Node) => boolean): Node | undefined => {
  const node = from as Node
  if (hit(node)) return node

  for (const child of node.getChildren?.() ?? []) {
    const found = find(child, hit)
    if (found !== undefined) return found
  }

  return undefined
}

/** O campo do prompt da sessão: não há API pública para ele. */
const promptField = (root: unknown): PromptField | undefined => {
  const pane = find(root, node => node.id === 'session-pane')
  const isField = (node: Node) => {
    const one = node as Node & Partial<PromptField>

    return one.isDestroyed !== true && typeof one.insertText === 'function' && typeof one.setText === 'function' && typeof one.plainText === 'string'
  }

  return pane === undefined ? undefined : (find(pane, isField) as PromptField | undefined)
}

export const createHost = (context: Context): Host => {
  const { client, ui } = context
  // Memorizados: a rota muda por muitos motivos, e as áreas só recomeçam quando o valor muda.
  const routed = createMemo(() => {
    const route = ui.router.current()

    return route.type === 'session' ? route.sessionID : undefined
  })
  /** A pasta da sessão à mostra; senão, a de onde o OpenCode foi aberto. */
  const cwd = createMemo((known?: string): string => {
    const id = routed()
    const session = id === undefined ? undefined : context.data.session.get(id)
    // Uma sessão recém-aberta demora a ter dados: até lá, vale a pasta de antes.
    if (id !== undefined && session === undefined && known !== undefined) return known

    return session?.location?.directory ?? context.location?.directory ?? context.data.location.default()?.directory ?? process.cwd()
  })
  const send = async (sessionID: string, text: string) => void (await client.session.prompt({ sessionID, text }))

  return {
    ...nodeSystem,
    session: { id: routed, cwd },
    prompt: {
      read: () => promptField(context.renderer.root)?.plainText,
      fill: (text, mode) => {
        const field = promptField(context.renderer.root)
        if (field === undefined) return false
        try {
          if (mode === 'replace') {
            field.setText(text)
            field.cursorOffset = Number.MAX_SAFE_INTEGER
          } else {
            const before = field.plainText.slice(0, field.cursorOffset ?? field.plainText.length)
            field.insertText(before === '' || /\s$/.test(before) ? text : ` ${text}`)
          }

          return field.plainText.includes(text.trimEnd())
        } catch {
          return false
        }
      },
      submit: async text => {
        const here = routed()
        if (here !== undefined) return send(here, text)
        const made = await client.session.create({ location: { directory: cwd() } })
        ui.router.navigate({ type: 'session', sessionID: made.id })

        return send(made.id, text)
      },
    },
    toast: (message, variant = 'info') => ui.toast.show({ message, variant }),
    copy: async (title, message) => void (await ui.dialog.alert({ title, message })),
    generateText: async prompt => {
      const model = ui.model.current()
      const input = { prompt, ...(model === undefined ? {} : { model: { id: model.modelID, providerID: model.providerID, ...(model.variant === undefined ? {} : { variant: model.variant }) } }) }
      // Na 2.5 está nos dois lugares; as próximas só terão o segundo.
      const generate = client.experimental?.generate ?? client.generate
      if (typeof generate?.text !== 'function') return undefined

      return (await generate.text(input)).text
    },
    openUrl: async url => void (await nodeSystem.process.run(['xdg-open', url])),
    store: (key, initial) => context.storage.store(key, { initial }),
  }
}

export const createScreen = (context: Context): Screen & { stop: () => void } => {
  const { ui, renderer, keymap } = context
  const [width, setWidth] = createSignal(renderer.width)
  const resize = () => setWidth(renderer.width)
  renderer.on('resize', resize)
  // A versão instalada pode ser mais nova que os tipos, ou não ter o painel.
  const panel = ui.panel as typeof ui.panel | undefined
  const isRoute = () => {
    const route = ui.router.current()

    return route.type === 'plugin' && route.id === PLUGIN_ID
  }
  let from: ReturnType<typeof ui.router.current> = { type: 'home' }

  return {
    hasPanel: panel !== undefined,
    isRoute,
    width,
    openPanel: presentation => panel?.open(PLUGIN_ID, { presentation }) === true,
    closePanel: () => panel?.close(),
    focusPrompt: () => void keymap.dispatch('pane.focus.left'),
    hasTerminal: () => find(renderer.root, node => typeof node.id === 'string' && node.id.startsWith('embeddedTerminal')) !== undefined,
    openRoute: () => {
      if (!isRoute()) from = ui.router.current()
      ui.router.navigate({ type: 'plugin', id: PLUGIN_ID, name: PLUGIN_ID })
    },
    leaveRoute: () => ui.router.navigate(from),
    chord: () => formatChord(keymap.shortcuts(ENTER_COMMAND)[0] ?? enterBind(context.options)),
    stop: () => void renderer.off('resize', resize),
  }
}
