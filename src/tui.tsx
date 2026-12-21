// tui.tsx: a parte de tela do plugin: liga o ec-studio aos slots, à rota e às teclas do OpenCode.
import { Plugin } from '@opencode/plugin/tui'
import { useTerminalDimensions } from '@opentui/solid'
import { Show, createEffect, createMemo, createSignal, onCleanup, onMount } from 'solid-js'

import { PLUGIN_ID, createHost, createScreen, enterBind } from './host-opencode.ts'
import { omarchyReader } from './omarchy.ts'
import { CollapsedLine, NoticeLine, Status, Summary } from './pane/summary.tsx'
import { StudioView } from './pane/studio.tsx'
import type { PanelInput } from './pane/window.ts'
import { projectAsk } from './project/collect.ts'
import { createStudio } from './studio.ts'
import { ALL_KEYS, ENTER_COMMAND } from './tabs.ts'
import { makeTones, themePaint } from './ui-kit.ts'
import type { Paint } from './ui-kit.ts'

const THEME_MS = 2000

export default Plugin.define({
  id: PLUGIN_ID,
  setup(context) {
    const host = createHost(context)
    const screen = createScreen(context)
    const studio = createStudio(host, screen)
    const { ui, win } = studio

    // ── Cores ──
    const [omarchy, setOmarchy] = createSignal<Paint | undefined>()
    const tone = createMemo(() => makeTones(omarchy() ?? themePaint(context.theme, context.themeMode)))
    const [seen, setSeen] = createSignal(0)
    /** Conta o que está à mostra: sem ninguém para ver, o tema não é conferido. */
    const watched = () => {
      onMount(() => setSeen(count => count + 1))
      onCleanup(() => setSeen(count => count - 1))
    }
    if (context.options.omarchyTheme !== false) {
      const read = omarchyReader(host)
      const look = () => void read().then(setOmarchy)
      createEffect(() => {
        if (seen() === 0) return
        look()
        const timer = host.clock.every(THEME_MS, look)
        onCleanup(timer.cancel)
      })
    }

    // ── Lugares na tela ──
    const Panel = (props: { input: PanelInput }) => {
      watched()
      onMount(() => win.mounted(props.input))
      onCleanup(win.unmounted)

      return <StudioView studio={studio} width={props.input.width} tone={tone()} />
    }
    const Foreign = () => {
      onMount(() => win.taken(true))
      onCleanup(() => win.taken(false))

      return null
    }
    const Page = () => {
      watched()
      const size = useTerminalDimensions()

      return <StudioView studio={studio} width={size().width} height={size().height} tone={tone()} />
    }
    const Side = () => {
      watched()

      return <Summary studio={studio} tone={tone()} />
    }
    const stops = [
      context.ui.slot({
        append: 'session.panel',
        render: input => (
          <Show when={input.name === PLUGIN_ID} fallback={<Show when={input.name !== ''}><Foreign /></Show>}>
            <Panel input={input} />
          </Show>
        ),
      }),
      context.ui.slot({ append: 'sidebar.content', render: () => <Side /> }),
      context.ui.slot({ prepend: 'session.composer.top', render: () => <><NoticeLine studio={studio} tone={tone()} /><CollapsedLine studio={studio} tone={tone()} /></> }),
      context.ui.slot({ append: 'prompt.footer.status', render: () => <Status studio={studio} tone={tone()} /> }),
      context.ui.router.register({ name: PLUGIN_ID, render: () => <Page /> }),
      ...(['session.execution.succeeded', 'session.execution.failed', 'session.execution.interrupted'] as const).map(end => context.data.on(end, () => void studio.turnEnded())),
    ]

    // ── Teclas ──
    // As camadas saem sozinhas quando o OpenCode descarrega o plugin.
    const command = (id: string, title: string, name: string | undefined, run: () => unknown, more = {}) => ({
      id, title: `ec-studio: ${title}`, group: 'ec-studio', palette: true as const, run: () => void run(),
      ...(name === undefined ? {} : { slash: { name } }), ...more,
    })
    context.keymap.layer(() => ({
      mode: 'global',
      priority: 10,
      commands: [
        command(ENTER_COMMAND, 'abrir e entrar no painel', undefined, win.enter, { bind: enterBind(context.options) }),
        command('ec-studio.toggle', 'abrir ou fechar o painel', 'ec-studio', win.toggle),
        command('ec-studio.workbench', 'abrir ou fechar o Workbench', 'ec-workbench', win.toggleWorkbench, {
          slash: { name: 'ec-workbench', aliases: ['ec-wb'] },
        }),
        // O /ec-projeto é um comando do servidor; aqui ele só entra na paleta.
        command('ec-studio.project', 'resumo do projeto no chat', undefined, async () => host.prompt.submit(projectAsk(await studio.project.readOverview()))),
      ],
    }))
    context.keymap.layer(() => ({
      mode: 'global',
      priority: 100,
      enabled: () => win.mode() === 'code',
      commands: ALL_KEYS.map(key => ({ id: `ec-studio.key.${key}`, title: `ec-studio: ${key}`, bind: key, run: () => void studio.press(key) })),
    }))
    context.keymap.layer(() => ({
      mode: 'global',
      priority: 100,
      enabled: () => win.mode() === 'insert',
      commands: [
        {
          id: 'ec-studio.field.leave',
          title: 'ec-studio: sair do campo',
          bind: 'escape',
          run: () => {
            ui.pause()
            screen.focusPrompt()
          },
        },
      ],
    }))

    return () => {
      studio.stop()
      screen.stop()
      for (const stop of stops) stop()
    }
  },
})
