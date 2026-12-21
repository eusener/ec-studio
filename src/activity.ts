// activity.ts: a pasta de estado passageiro de cada sessão, e nela a change em que o agente mexe: a
// parte servidor a grava, e o painel a mostra.
import type { System } from './host.ts'

const KEEP_MS = 7 * 24 * 60 * 60 * 1000

/** A pasta do ec-studio para estado passageiro. */
export const runtimeDir = (system: Pick<System, 'env'>): string => `${system.env('XDG_RUNTIME_DIR') || '/tmp'}/opencode-ec-studio`
/** A de uma sessão; sem sessão, a da tela inicial. */
export const sessionDir = (system: Pick<System, 'env'>, session: string | undefined): string =>
  `${runtimeDir(system)}/${(session ?? 'home').replace(/[^\w-]/g, '_')}`
export const activityFilePath = (system: Pick<System, 'env'>, session: string): string => `${sessionDir(system, session)}/activity.json`

/** Apaga as pastas de sessões sem mudança há 7 dias. */
export const cleanSessions = async (system: System): Promise<void> => {
  const top = runtimeDir(system)
  const entries = await system.fs.list(top).catch(() => [])

  await Promise.all(
    entries
      .filter(entry => entry.kind === 'dir' && !entry.isLink)
      .map(async ({ name }) => {
        const dir = `${top}/${name}`
        try {
          // A data de uma pasta não muda quando só o conteúdo de um arquivo dela muda.
          const files = (await system.fs.list(dir)).map(one => `${dir}/${one.name}`)
          const last = Math.max(...(await Promise.all([dir, ...files].map(path => system.fs.modified(path)))))
          if (system.clock.now() - last > KEEP_MS) await system.fs.remove(dir)
        } catch {
          // Outra janela a apagou antes, ou ela não é nossa.
        }
      }),
  )
}
