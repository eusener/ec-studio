// host.ts: tudo o que o ec-studio pede ao ambiente. Os módulos das abas só conhecem este contrato:
// `host-opencode.ts` o cumpre dentro do OpenCode, e `tests/host-fake.ts` o simula.
import type { Ran } from './exec.ts'

export type DirEntry = { name: string; kind: 'file' | 'dir' | 'other'; isLink: boolean }
export type Timer = { cancel: () => void }
export type Variant = 'info' | 'success' | 'warning' | 'error'

/** O que também vale fora da tela, na parte servidor do plugin. */
export type System = {
  process: {
    /** Roda um programa e nunca rejeita: programa ausente sai com -1. */
    run: (argv: readonly string[], cwd?: string, timeoutMs?: number) => Promise<Ran>
    /** Roda um programa e resolve quando ele sai. */
    spawn: (argv: readonly string[], cwd?: string) => Promise<number>
  }
  fs: {
    read: (path: string) => Promise<string>
    write: (path: string, text: string) => Promise<void>
    list: (path: string) => Promise<DirEntry[]>
    size: (path: string) => Promise<number>
    exists: (path: string) => Promise<boolean>
  }
  clock: {
    now: () => number
    after: (ms: number, run: () => void) => Timer
    every: (ms: number, run: () => void) => Timer
  }
  env: (name: string) => string | undefined
}

export type Host = System & {
  session: {
    /** A sessão à mostra; undefined na tela inicial. */
    id: () => string | undefined
    cwd: () => string
  }
  prompt: {
    /** O texto do prompt; undefined quando ele não está ao alcance. */
    read: () => string | undefined
    /** Põe o texto no prompt sem enviar. Falso quando não deu. */
    fill: (text: string, mode: 'insert' | 'replace') => boolean
    /** Envia o texto como pedido da pessoa; sem sessão, cria uma e a mostra. */
    submit: (text: string) => Promise<void>
  }
  toast: (message: string, variant?: Variant) => void
  /** Janela com um texto para a pessoa copiar. */
  copy: (title: string, text: string) => Promise<void>
  /** Texto gerado pelo modelo atual, sem criar sessão. */
  generateText: (prompt: string) => Promise<string>
  openUrl: (url: string) => Promise<void>
  /** Um valor guardado entre execuções, no armazenamento do próprio plugin. */
  store: <T extends object>(key: string, initial: T) => readonly [T, (change: (draft: T) => void) => Promise<void>]
}
