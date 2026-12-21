// pane/window.ts: onde o ec-studio está à mostra (doca, tela cheia ou rota), quem tem o teclado, e
// quando ele abre e fecha. O modo sai do foco: não há um segundo estado para divergir dele.
import { createEffect, createMemo, createSignal, on, untrack } from 'solid-js'

import { runtimeDir } from '../activity.ts'
import type { Host } from '../host.ts'
import { ICON } from '../icons.ts'
import type { Prefs } from '../prefs.ts'
import { AUTO_OPEN, DOCKABLE } from '../tabs.ts'
import type { Ui } from './ui.ts'

export type Mode = 'normal' | 'code' | 'insert'
export type Presentation = 'panel' | 'fullscreen'

/** O painel do OpenCode, como o slot `session.panel` o entrega. */
export type PanelInput = {
  readonly name: string
  readonly width: number
  readonly presentation: Presentation
  readonly focused: boolean
  readonly focus: () => void
  readonly toggleFullscreen: () => void
}

/** O que a tela do OpenCode deixa fazer. */
export type Screen = {
  /** Se esta versão do OpenCode dá um painel lateral aos plugins. */
  hasPanel: boolean
  /** Se a rota à mostra é a do ec-studio. */
  isRoute: () => boolean
  width: () => number
  openPanel: (presentation: Presentation) => boolean
  closePanel: () => void
  focusPrompt: () => void
  /** O terminal embutido, que não passa pelo slot. */
  hasTerminal: () => boolean
  openRoute: () => void
  /** Volta para onde se estava antes da rota do ec-studio. */
  leaveRoute: () => void
  /** O atalho de entrada que está valendo, para os textos. */
  chord: () => string
}

/** O tempo para o OpenCode montar a sessão e os painéis dela antes da abertura automática. */
const SETTLE_MS = 120


export const createWindow = (host: Host, screen: Screen, ui: Ui, prefs: Prefs) => {
  const [panel, setPanel] = createSignal<PanelInput | undefined>()
  const [isTaken, setTaken] = createSignal(false)
  let wantsFocus = false

  const wide = createMemo(() => screen.isRoute() || panel()?.presentation === 'fullscreen')
  const focused = createMemo(() => screen.isRoute() || panel()?.focused === true)
  const mode = createMemo((): Mode => (!focused() ? 'normal' : ui.state.editing ? 'insert' : 'code'))
  const isOpen = () => screen.isRoute() || panel() !== undefined

  // Sem o teclado não há confirmação pendente nem campo ativo; o texto digitado fica.
  createEffect(
    on(focused, has => {
      if (has) return
      ui.disarm()
      ui.pause()
    }),
  )
  // Uma gravação por vez: a última mudança é a que fica no arquivo.
  let writing: Promise<unknown> = Promise.resolve()
  createEffect(() => {
    const path = `${runtimeDir(host)}/${host.session.id() ?? 'home'}/ec-studio.mode`
    const text = `${JSON.stringify({ mode: mode(), at: host.clock.now() })}\n`
    writing = writing.then(() => host.fs.write(path, text)).catch(() => undefined)
  })

  const openRoute = () => {
    if (!screen.hasPanel) {
      prefs.once('no-panel', () =>
        host.toast(`${ICON.warn} este OpenCode não dá painel lateral a plugins: o ec-studio abre só em tela cheia`, 'warning'),
      )
    }
    screen.openRoute()
  }
  const open = (presentation: Presentation, takesFocus: boolean) => {
    prefs.once('single-chord', () =>
      host.toast(`O ec-studio agora se abre com ${screen.chord()}; o Workbench é . dentro dele`, 'info'),
    )
    wantsFocus = takesFocus
    if (!screen.openPanel(presentation)) openRoute()
    else if (!takesFocus) screen.focusPrompt()
  }
  const enter = () => {
    const session = host.session.id()
    if (screen.isRoute()) return
    if (session === undefined || !screen.hasPanel) return openRoute()
    prefs.setCollapsed(session, false)
    const shown = panel()
    if (shown === undefined) open('panel', true)
    else shown.focus()
  }
  const close = () => {
    screen.closePanel()
    screen.focusPrompt()
  }
  const collapse = () => {
    const session = host.session.id()
    if (screen.isRoute()) return screen.leaveRoute()
    if (session !== undefined) prefs.setCollapsed(session, true)
    close()
  }
  /** Fecha o Workbench. A doca fica como estava; num terminal estreito não há doca para onde voltar. */
  const shrink = () => {
    if (screen.isRoute()) screen.leaveRoute()
    else if (screen.width() < DOCKABLE) close()
    else panel()?.toggleFullscreen()
  }
  const expand = () => {
    const shown = panel()
    if (host.session.id() === undefined || !screen.hasPanel) openRoute()
    else if (shown === undefined) open('fullscreen', true)
    else {
      if (shown.presentation === 'panel') shown.toggleFullscreen()
      shown.focus()
    }
  }

  // Ao entrar numa sessão: só com espaço, sem tomar o lugar de outro painel nem o teclado do prompt.
  createEffect(
    on(host.session.id, session => {
      if (session === undefined || !screen.hasPanel || screen.isRoute()) return
      host.clock.after(SETTLE_MS, () => {
        if (host.session.id() !== session || screen.isRoute() || isOpen() || prefs.isCollapsed(session)) return
        if (screen.width() < AUTO_OPEN || untrack(isTaken) || screen.hasTerminal()) return
        open('panel', false)
      })
    }),
  )

  return {
    wide,
    focused,
    mode,
    isOpen,
    enter,
    collapse,
    expand,
    shrink,
    toggle: () => (isOpen() ? collapse() : enter()),
    toggleWorkbench: () => (wide() ? shrink() : expand()),
    /** Dá o teclado ao painel já aberto, para um clique que abriu um campo ou menu. */
    focus: () => panel()?.focus(),
    /** O teclado volta ao prompt; do Workbench, a conversa volta à tela antes. */
    toPrompt: async () => {
      if (wide()) shrink()
      screen.focusPrompt()
      // O OpenCode monta o prompt de novo ao sair da tela cheia.
      await new Promise<void>(done => host.clock.after(0, done))
    },
    /** O slot passou a mostrar o nosso painel. */
    mounted: (input: PanelInput) => {
      setPanel(input)
      if (wantsFocus && !input.focused) input.focus()
      wantsFocus = false
    },
    unmounted: () => setPanel(undefined),
    /** Outro plugin está com o lugar do painel. */
    taken: setTaken,
  }
}
