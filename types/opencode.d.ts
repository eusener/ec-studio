// Ambient types for OpenCode v2 plugin APIs (@opencode/plugin, @opencode/plugin/tui,
// solid-js, @opentui/solid) so editors and tsc work out-of-the-box without installing
// packages locally. At runtime OpenCode resolves these modules directly.

declare module '@opencode/plugin' {
  export interface PluginLocation {
    directory: string
    workspaceID?: string
    project?: {
      id?: string
      directory?: string
      canonical?: string
    }
  }

  export interface PluginStorage {
    get<T = unknown>(key: string): Promise<T | undefined>
    set<T = unknown>(key: string, value: T): Promise<void>
    delete?(key: string): Promise<void>
  }

  export interface AgentInfo {
    id?: string
    name?: string
    description?: string
    mode?: 'primary' | 'subagent' | 'all'
    system?: string
    prompt?: string
    model?: string
    tools?: Record<string, boolean>
    permission?: Record<string, unknown>
    [key: string]: unknown
  }

  export interface AgentEditor {
    list(): AgentInfo[]
    get(id: string): AgentInfo | undefined
    default(id: string): void
    update(id: string, fn: (agent: AgentInfo) => void): void
    remove(id: string): void
  }

  export interface SkillInfo {
    id?: string
    name?: string
    description?: string
    content?: string
    prompt?: string
    location?: string
    [key: string]: unknown
  }

  export interface SkillEditor {
    list(): SkillInfo[]
    get(id: string): SkillInfo | undefined
    set?(id: string, value: SkillInfo): void
    update(id: string, fn: (skill: SkillInfo) => void): void
    remove(id: string): void
  }

  export type PromptDelivery = 'queue' | 'steer'

  /** What OpenCode v2 passes to a plugin command's `execute`. */
  export interface CommandInvocation {
    sessionID: string
    prompt: {
      text: string
      files?: unknown[]
      agents?: string[]
      skills?: string[]
    }
    delivery: PromptDelivery
  }

  export interface CommandDefinition {
    name: string
    description?: string
    /** The return value is ignored; act on the session yourself (e.g. `ctx.session.prompt`). */
    execute(invocation: CommandInvocation): unknown | Promise<unknown>
  }

  /** OpenCode v2.5 command editor: registration only, no get/list/update/remove. */
  export interface CommandEditor {
    add(command: CommandDefinition): void
  }

  export interface SessionPromptInput {
    sessionID: string
    text: string
    id?: string
    files?: unknown[]
    agents?: string[]
    skills?: string[]
    metadata?: Record<string, unknown>
    delivery?: PromptDelivery
    resume?: boolean
  }

  export interface ToolExecuteBeforeEvent {
    tool: string
    callID?: string
    sessionID?: string
    input?: Record<string, unknown>
    args?: Record<string, unknown>
  }

  export interface ToolExecuteAfterEvent {
    tool: string
    callID?: string
    sessionID?: string
    input?: Record<string, unknown>
    args?: Record<string, unknown>
    status?: 'completed' | 'error'
    result?: {
      output?: string
      title?: string
      metadata?: Record<string, unknown>
      [key: string]: unknown
    }
    output?: string
    error?: { message?: string }
  }

  export interface SessionPromptHookEvent {
    sessionID?: string
    prompt: {
      text: string
      files?: unknown[]
      skills?: string[]
      [key: string]: unknown
    }
    delivery?: 'queue' | 'steer'
  }

  export interface ServerPluginContext {
    app: { version: string; channel?: string }
    location?: PluginLocation
    options?: Record<string, unknown>
    storage: PluginStorage
    client?: Record<string, unknown>
    agent: {
      transform(fn: (editor: AgentEditor) => void | Promise<void>): Promise<unknown>
    }
    skill?: {
      list(): Promise<SkillInfo[]>
      transform(fn: (editor: SkillEditor) => void | Promise<void>): Promise<unknown>
    }
    command?: {
      transform(fn: (editor: CommandEditor) => void | Promise<void>): Promise<unknown>
    }
    tool: {
      hook(
        name: 'execute.before',
        cb: (event: ToolExecuteBeforeEvent, extra?: { args?: Record<string, unknown> }) => void | Promise<void>,
      ): Promise<unknown>
      hook(
        name: 'execute.after',
        cb: (event: ToolExecuteAfterEvent) => void | Promise<void>,
      ): Promise<unknown>
    }
    session?: {
      hook(
        name: 'prompt',
        cb: (event: SessionPromptHookEvent) => void | Promise<void>,
      ): Promise<unknown>
      prompt?(input: SessionPromptInput): Promise<unknown>
    }
  }

  export interface ServerPluginDefinition {
    id: string
    setup(ctx: ServerPluginContext): void | (() => void) | Promise<void | (() => void)>
  }

  export const Plugin: {
    define(def: ServerPluginDefinition): ServerPluginDefinition
  }
}

declare module '@opencode/plugin/tui' {
  export type SlotTarget =
    | 'app'
    | 'home.footer'
    | 'home.footer.status'
    | 'prompt.footer'
    | 'prompt.footer.status'
    | 'prompt.footer.file'
    | 'session.composer.top'
    | 'sidebar.content'
    | 'sidebar.footer'

  export interface SlotRenderProps {
    sessionID?: string
    [key: string]: unknown
  }

  export type SlotRegistration =
    | { append: SlotTarget; render: (props: SlotRenderProps) => unknown }
    | { prepend: SlotTarget; render: (props: SlotRenderProps) => unknown }
    | { before: SlotTarget; render: (props: SlotRenderProps) => unknown }
    | { after: SlotTarget; render: (props: SlotRenderProps) => unknown }
    | { replace: SlotTarget; render: (props: SlotRenderProps) => unknown }

  export interface KeymapCommand {
    id: string
    title: string
    group?: string
    bind?: string | string[]
    bindings?: string[]
    palette?: boolean
    suggested?: boolean
    enabled?: () => boolean
    slash?: {
      name: string
      aliases?: string[]
      arguments?: boolean
    }
    run: (input?: string, event?: unknown) => void | boolean | Promise<void | boolean>
  }

  export interface KeymapLayerConfig {
    mode?: string
    priority?: number
    target?: () => unknown
    commands?: KeymapCommand[]
    bindings?: string[]
  }

  export interface TuiTheme {
    text?: {
      base?: string
      muted?: string
      faint?: string
      accent?: string
      success?: string
      warning?: string
      danger?: string
      error?: string
      inverse?: string
      [key: string]: unknown
    }
    background?: {
      base?: string
      raised?: string
      accent?: string
      selection?: string
      success?: string
      warning?: string
      danger?: string
      [key: string]: unknown
    }
    border?: {
      base?: string
      subtle?: string
      focused?: string
      [key: string]: unknown
    }
    feedback?: {
      success?: string
      warning?: string
      danger?: string
      error?: string
      info?: string
      [key: string]: unknown
    }
    current?: Record<string, string>
    [key: string]: unknown
  }

  export interface TuiPluginContext {
    app: { version: string; channel?: string }
    options: Record<string, unknown>
    location?: {
      directory?: string
      workspaceID?: string
      project?: { id?: string; directory?: string; canonical?: string }
    }
    theme: TuiTheme
    renderer?: {
      nativeScene?: unknown
      width?: number
      height?: number
      [key: string]: unknown
    }
    client: {
      session?: {
        list?(params?: Record<string, unknown>): Promise<{ data?: Array<{ id: string; [key: string]: unknown }> }>
        create?(params?: Record<string, unknown>): Promise<{ data?: { id: string } } | { id: string }>
        prompt?(params: Record<string, unknown>): Promise<unknown>
        delete?(params: Record<string, unknown>): Promise<unknown>
      }
      [key: string]: unknown
    }
    data: {
      location?: {
        default(): { directory?: string; workspaceID?: string } | undefined
      }
      session?: {
        get(id: string): { id: string; title?: string; directory?: string; [key: string]: unknown } | undefined
      }
      on(event: string, cb: (payload?: unknown) => void): () => void
    }
    storage?: {
      store<T>(
        name: string,
        opts: { initial: T },
      ): [T, (updater: (draft: T) => void) => Promise<void>]
    }
    keymap: {
      /** Returns nothing: the layer is removed automatically when the plugin unloads. */
      layer(factory: () => KeymapLayerConfig): void
      dispatch?(id: string): void
      commands?(): KeymapCommand[]
      mode: {
        current(): string
        push(name: string): () => void
      }
    }
    ui: {
      slot(reg: SlotRegistration): () => void
      toast: {
        show(opts: { message: string; variant?: 'info' | 'success' | 'warning' | 'error'; duration?: number }): void
      }
      dialog: {
        show(render: () => unknown, onClose?: () => void): void
        clear(): void
        alert(opts: { title: string; message: string }): Promise<void>
        confirm(opts: {
          title: string
          message: string
          label?: { confirm?: string; cancel?: string }
        }): Promise<boolean>
        prompt(opts: {
          title: string
          placeholder?: string
          initial?: string
          value?: string
          multiline?: boolean
        }): Promise<string | undefined | null>
        select<T = string>(opts: {
          title: string
          options: Array<{ label: string; value: T; description?: string }>
        }): Promise<T | undefined | null>
      }
      router: {
        current(): { type: string; sessionID?: string; name?: string; data?: Record<string, unknown> }
        register(route: { name: string; render: (props: { data?: Record<string, unknown> }) => unknown }): () => void
        navigate(target: { type: string; name?: string; sessionID?: string; data?: Record<string, unknown> }): void
      }
      tabs?: {
        enabled(): boolean
        list(): unknown[]
        open(sessionID: string): void
        focus(sessionID: string): void
      }
    }
  }

  export interface TuiPluginDefinition {
    id: string
    setup(context: TuiPluginContext): void | (() => void) | Promise<void | (() => void)>
  }

  export const Plugin: {
    define(def: TuiPluginDefinition): TuiPluginDefinition
  }

  export function usePlugin(): TuiPluginContext
}

declare module 'solid-js' {
  export type Accessor<T> = () => T
  export type Setter<T> = (v: T | ((prev: T) => T)) => T
  export type Signal<T> = [Accessor<T>, Setter<T>]
  export function createSignal<T>(value: T): Signal<T>
  export function createMemo<T>(fn: () => T): Accessor<T>
  export function createEffect(fn: () => void): void
  export function onCleanup(fn: () => void): void
  export function batch<T>(fn: () => T): T
  export function Show<T>(props: {
    when: T | undefined | null | false
    fallback?: unknown
    children: unknown
  }): unknown
  export function For<T>(props: {
    each: readonly T[] | undefined | null
    fallback?: unknown
    children: (item: T, index: Accessor<number>) => unknown
  }): unknown
}

declare namespace JSX {
  type Element = unknown
  interface IntrinsicElements {
    box: Record<string, unknown>
    scrollbox: Record<string, unknown>
    text: Record<string, unknown>
    span: Record<string, unknown>
    b: Record<string, unknown>
    i: Record<string, unknown>
    u: Record<string, unknown>
    input: Record<string, unknown>
    textarea: Record<string, unknown>
    markdown: Record<string, unknown>
    code: Record<string, unknown>
  }
}
