// tests/harness.tsx: roda o plugin inteiro contra um OpenCode simulado, num repositório git real,
// e o dirige por teclas, cliques e texto, lendo a tela como a pessoa a lê.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { testRender } from '@opentui/solid'
import { Show, createSignal } from 'solid-js'
import { createStore, produce } from 'solid-js/store'

import plugin from '../src/tui.tsx'

process.env.GIT_CONFIG_GLOBAL = '/dev/null'
process.env.GIT_CONFIG_SYSTEM = '/dev/null'

// Nada dos testes sai para as pastas de quem os roda.
const sandbox = mkdtempSync(join(tmpdir(), 'ec-studio-env-'))
process.once('exit', () => rmSync(sandbox, { recursive: true, force: true }))
export const dirs = { config: join(sandbox, 'config'), state: join(sandbox, 'state'), runtime: join(sandbox, 'run') }
process.env.HOME = sandbox
process.env.XDG_CONFIG_HOME = dirs.config
process.env.XDG_STATE_HOME = dirs.state
process.env.XDG_RUNTIME_DIR = dirs.runtime
delete process.env.HERDR_PANE_ID

export const git = (dir: string, ...args: string[]): string =>
  execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trimEnd()

/** Um repositório com um commit e os arquivos dados. */
export const makeRepo = (files: Record<string, string> = { 'a.ts': 'um\n' }): { dir: string; remove: () => void } => {
  const top = mkdtempSync(join(tmpdir(), 'ec-studio-'))
  const dir = join(top, 'app')
  mkdirSync(dir)
  git(dir, 'init', '-q', '-b', 'main')
  git(dir, 'config', 'user.email', 'teste@exemplo.invalid')
  git(dir, 'config', 'user.name', 'Teste')
  git(dir, 'config', 'commit.gpgsign', 'false')
  put(dir, files)
  git(dir, 'add', '-A')
  git(dir, 'commit', '-qm', 'inicial')

  return { dir, remove: () => rmSync(top, { recursive: true, force: true }) }
}

export const put = (dir: string, files: Record<string, string>): void => {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), text)
  }
}

type Command = { id?: string; bind?: string | false; enabled?: boolean | (() => boolean); slash?: { name: string; aliases?: string[] }; run: (input?: string) => unknown }
type Layer = { mode?: string; priority?: number; enabled?: boolean | (() => boolean); commands?: Command[] }

export type StartOptions = {
  dir: string
  /** A pasta de onde o OpenCode foi aberto, quando não é a da sessão. */
  location?: string
  width?: number
  height?: number
  /** Larguras: do terminal inteiro, e do painel. */
  terminal?: number
  session?: string | undefined
  options?: Record<string, unknown>
  saved?: Record<string, unknown>
  noPanel?: boolean
  noPrompt?: boolean
  draft?: string
  reply?: string
  theme?: unknown
  mode?: 'dark' | 'light'
}

const isOn = (flag: boolean | (() => boolean) | undefined): boolean => (typeof flag === 'function' ? flag() : flag !== false)

export const start = async (opts: StartOptions) => {
  const layers: (() => Layer)[] = []
  const slots: Record<string, (props: any) => any> = {}
  const pages: Record<string, (props: any) => any> = {}
  const toasts: string[] = []
  const alerts: { title: string; message: string }[] = []
  const sent: { sessionID: string; text: string }[] = []
  const answers: unknown[] = []
  const dispatched: string[] = []
  const saved: Record<string, any> = opts.saved ?? {}
  const events: Record<string, ((event?: any) => void)[]> = {}
  const modes: string[] = []
  const prompt = { text: opts.draft ?? '', focused: true }
  const session = 'session' in opts ? opts.session : 's1'
  const [route, setRoute] = createSignal<any>(session === undefined ? { type: 'home' } : { type: 'session', sessionID: session })
  const [panel, setPanel] = createSignal<{ name: string; mine: boolean } | undefined>()
  /** Uma sessão que o OpenCode ainda não carregou. */
  const [unknown, setUnknown] = createSignal('')
  const [focused, setFocused] = createSignal(false)
  const [full, setFull] = createSignal(false)
  const [terminal, setTerminal] = createSignal(opts.terminal ?? 160)
  const [theme, setTheme] = createSignal<any>(opts.theme)
  const field = {
    id: 'textarea-prompt',
    isDestroyed: false,
    get plainText() {
      return prompt.text
    },
    insertText(text: string) {
      prompt.text += text
    },
    setText(text: string) {
      prompt.text = text
    },
    getChildren: () => [],
  }
  const node = (id: string, children: unknown[]) => ({ id, getChildren: () => children })
  const answer = async () => answers.shift()

  const context: any = {
    options: opts.options ?? {},
    location: { directory: opts.location ?? opts.dir },
    app: { version: '2.5.1', channel: 'latest' },
    get theme() {
      return theme()
    },
    themeMode: opts.mode ?? 'dark',
    renderer: {
      get width() {
        return terminal()
      },
      height: opts.height ?? 60,
      get root() {
        return node('root', route().type === 'session' && opts.noPrompt !== true ? [node('session-pane', [field])] : [])
      },
      on: () => undefined,
      off: () => undefined,
    },
    client: {
      session: {
        create: async () => ({ id: 'nova' }),
        prompt: async (input: any) => {
          sent.push({ sessionID: input.sessionID, text: input.text })

          return { text: opts.reply ?? '' }
        },
        delete: async () => undefined,
      },
      generate: { text: async (input: any) => (sent.push({ sessionID: 'generate', text: input.prompt }), { text: opts.reply ?? '' }) },
    },
    data: {
      on: (type: string, run: () => void) => {
        ;(events[type] ??= []).push(run)

        return () => undefined
      },
      location: { default: () => ({ directory: opts.dir }) },
      session: { get: (id: string) => (id === unknown() ? undefined : { id, location: { directory: opts.dir } }) },
    },
    storage: {
      store: (key: string, given: { initial: any }) => {
        const [store, set] = createStore(structuredClone({ ...given.initial, ...saved[key] }))

        return [
          store,
          async (change: (draft: any) => void) => {
            set(produce(change))
            saved[key] = JSON.parse(JSON.stringify(store))
          },
        ]
      },
    },
    keymap: {
      layer: (factory: () => Layer) => void layers.push(factory),
      dispatch: (id: string) => {
        dispatched.push(id)
        if (id === 'pane.focus.left') {
          setFocused(false)
          prompt.focused = true
        }
        if (id === 'pane.focus.right' && panel()) setFocused(true)
      },
      shortcuts: (id: string) => {
        const bind = layers.flatMap(one => one().commands ?? []).find(one => one.id === id)?.bind

        return typeof bind === 'string' ? [bind.replace('<leader>', 'ctrl+x ')] : []
      },
      commands: () => [],
      mode: { current: () => modes.at(-1) ?? 'base', push: (mode: string) => (modes.push(mode), () => void modes.pop()) },
    },
    ui: {
      slot: (claim: any) => {
        slots[claim.append ?? claim.prepend ?? claim.replace] = claim.render

        return () => undefined
      },
      toast: { show: (one: { message: string }) => void toasts.push(one.message) },
      dialog: {
        show: () => undefined,
        clear: () => undefined,
        alert: async (one: any) => void alerts.push(one),
        confirm: answer,
        prompt: answer,
        select: async (one: any) => {
          const wanted = String(answers.shift())

          return one.options.find((option: any) => String(option.title ?? option.label).includes(wanted))?.value
        },
      },
      router: {
        current: route,
        register: (page: any) => {
          pages[page.name] = page.render

          return () => undefined
        },
        navigate: (to: any) => {
          setRoute(to.type === 'plugin' ? { id: 'ec-studio', ...to } : to)
          setFocused(false)
        },
      },
      model: { current: () => ({ providerID: 'teste', modelID: 'modelo' }) },
      tabs: { enabled: () => false, focus: () => false, list: () => [] },
      ...(opts.noPanel === true
        ? {}
        : {
            panel: {
              open: (name: string, how?: { presentation?: string }) => {
                if (route().type !== 'session') return false
                const wasOpen = panel()?.mine === true
                setPanel({ name, mine: true })
                setFull(how?.presentation === 'fullscreen' || terminal() < 108)
                // Medido no OpenCode: ao abrir com o painel fechado, ele toma o foco.
                if (!wasOpen) setFocused(true)

                return true
              },
              close: () => {
                if (panel()?.mine) {
                  setPanel(undefined)
                  setFocused(false)
                }
              },
              current: () => (panel()?.mine ? { name: panel()!.name, sessionID: route().sessionID } : undefined),
            },
          }),
    },
  }

  const [dock, setDock] = createSignal(opts.width ?? 60)
  const input = {
    get name() {
      return panel()?.name ?? ''
    },
    get sessionID() {
      return route().sessionID ?? ''
    },
    get width() {
      return full() ? terminal() : dock()
    },
    get presentation() {
      return full() ? 'fullscreen' : 'panel'
    },
    get focused() {
      return focused()
    },
    focus: () => void setFocused(true),
    close: () => {
      setPanel(undefined)
      setFocused(false)
    },
    toggleFullscreen: () => void setFull(!full()),
  }
  let stop: (() => unknown) | undefined
  const screen = await testRender(
    () => {
      stop = plugin.setup(context) as () => unknown

      return (
        <Show when={route().type === 'plugin'} fallback={
          <Show when={panel()} fallback={
            <box flexDirection="column">
              {slots['sidebar.content']?.({ sessionID: route().sessionID })}
              {slots['session.composer.top']?.({ sessionID: route().sessionID })}
              {slots['prompt.footer.status']?.({ sessionID: route().sessionID, mode: 'normal', showDetails: true })}
            </box>
          }>
            <box flexDirection="row" height="100%">
              <box flexDirection="column" width={input.width} height="100%">{slots['session.panel']?.(input)}</box>
              {slots['prompt.footer.status']?.({ sessionID: route().sessionID, mode: 'normal', showDetails: true })}
            </box>
          </Show>
        }>
          {pages[route().name ?? '']?.({})}
        </Show>
      )
    },
    { width: Math.max(opts.terminal ?? 160, dock()), height: opts.height ?? 60 },
  )

  const frame = async (): Promise<string> => {
    await screen.renderOnce()

    return screen.captureCharFrame()
  }
  const pause = (ms = 10) => new Promise(resolve => setTimeout(resolve, ms))
  /** Espera a tela (ou uma condição) ficar como dito; o erro mostra a tela. Uma leitura no meio de uma gravação ainda não é. */
  const until = async (what: RegExp | (() => unknown), ms = 6000): Promise<string> => {
    const limit = Date.now() + ms

    for (;;) {
      const now = await frame()

      if (what instanceof RegExp ? what.test(now) : await check(what)) return now
      if (Date.now() > limit) throw new Error(`não aconteceu: ${what}\nrecados: ${toasts.join(' | ')}\n${now}`)
      await pause()
    }
  }
  const check = async (what: () => unknown) => {
    try {
      return await what()
    } catch {
      return false
    }
  }
  const commands = () =>
    layers
      .map(factory => factory())
      .filter(layer => isOn(layer.enabled) && (layer.mode === 'global' || (layer.mode ?? 'base') === context.keymap.mode.current()))
      .sort((one, other) => (other.priority ?? 0) - (one.priority ?? 0))
      .flatMap(layer => layer.commands ?? [])
      .filter(command => isOn(command.enabled))
  /** Tecla: a primeira camada ligada que a tem; senão, o campo com foco. Diz se alguém a pegou. */
  const key = async (name: string): Promise<boolean> => {
    const command = commands().find(one => one.bind === name)
    if (command === undefined) {
      if (name === 'return') screen.mockInput.pressEnter()
      else screen.mockInput.pressKey(name)
      await pause()

      return false
    }
    const kept = command.run()
    await pause()

    return kept !== false
  }

  return {
    screen, context, slots, input, toasts, alerts, sent, answers, dispatched, saved, prompt, events,
    frame, until, key, pause, setRoute, setPanel, setFocused, setTerminal, setTheme, setDock, setUnknown, terminal, route, panel, focused, full,
    /** A cor de um texto da tela, como `#rrggbb`. */
    colorOf: async (text: string, which: 'fg' | 'bg' = 'fg'): Promise<string | undefined> => {
      await screen.renderOnce()
      const span = screen.captureSpans().lines.flatMap(line => line.spans).find(one => one.text.includes(text))

      return span === undefined ? undefined : `#${span[which].toInts().slice(0, 3).map(part => part.toString(16).padStart(2, '0')).join('')}`
    },
    bindings: () => commands().map(one => one.bind).filter(Boolean),
    allBindings: () => layers.flatMap(one => one().commands ?? []).map(one => one.bind).filter(Boolean) as string[],
    slash: async (name: string) => {
      const command = layers.flatMap(one => one().commands ?? []).find(one => one.slash?.name === name || one.slash?.aliases?.includes(name))
      if (command === undefined) throw new Error(`sem /${name}`)
      await command.run()
      await pause()
    },
    /** Desce o cursor até a linha (ou botão) que casa com o texto logo depois de ❯. */
    goTo: async (what: RegExp) => {
      const at = new RegExp(`❯ [^\\n❯]{0,6}?${what.source}`, what.flags)

      for (let step = 0; step < 150; step++) {
        if (at.test(await frame())) return
        await key('j')
      }
      throw new Error(`o cursor não chegou em ${what}\n${await frame()}`)
    },
    click: async (what: string, button: 0 | 2 = 0) => {
      const lines = (await frame()).split('\n')
      const y = lines.findIndex(line => line.includes(what))
      if (y === -1) throw new Error(`não achei "${what}" na tela\n${lines.join('\n')}`)
      await screen.mockMouse.click(lines[y]!.indexOf(what) + Math.min(1, what.length - 1), y, button)
      await pause()
    },
    type: async (text: string) => {
      await screen.mockInput.typeText(text)
      await pause()
    },
    stop: async () => {
      await stop?.()
      screen.renderer.destroy()
    },
  }
}

export type Studio = Awaited<ReturnType<typeof start>>
