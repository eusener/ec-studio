// helix.ts: abre um arquivo no Helix: num pane do herdr em zoom, ou no terminal padrão fora dele.
import type { Core } from './core.ts'
import { isMissing } from './exec.ts'
import { ICON } from './icons.ts'
import { join, shellQuote } from './paths.ts'

const POLL_MS = 1500

export type OpenHelix = (root: string, path: string, onClose?: () => Promise<void>) => Promise<void>

export const createHelix = (core: Core): OpenHelix => {
  const { host, notify, fail, refresh } = core
  const { run, spawn } = host.process
  /** O mesmo arquivo nunca abre duas vezes. */
  const open = new Set<string>()

  return async (root, path, onClose) => {
    const file = join(root, path)

    if (open.has(file)) {
      notify(`${ICON.warn} ${path} já está aberto no Helix`, 'warning')

      return
    }
    open.add(file)
    const closed = async () => {
      open.delete(file)
      await onClose?.()
      await refresh()
    }

    if (isMissing(await run(['hx', '--version'], root, 5000))) {
      open.delete(file)
      notify(`${ICON.warn} Helix não encontrado: instale o hx para abrir arquivos`, 'warning')

      return
    }
    const herdr = host.env('HERDR_PANE_ID') ?? ''

    if (herdr === '') {
      void spawn(['xdg-terminal-exec', 'hx', file], root)
        .catch((error: unknown) => notify(`${ICON.warn} Helix: ${String(error)}`, 'error'))
        .then(closed)

      return
    }
    const split = await run(['herdr', 'pane', 'split', herdr, '--direction', 'right', '--cwd', root, '--focus'], root)
    const id = /"pane_id":"([^"]+)"/.exec(split.stdout)?.[1]

    if (fail('herdr', split) || id === undefined) {
      open.delete(file)
      if (split.exitCode === 0) notify(`${ICON.warn} herdr não disse qual pane abriu`, 'warning')

      return
    }
    await run(['herdr', 'pane', 'zoom', id, '--on'], root)

    if (fail('herdr', await run(['herdr', 'pane', 'run', id, `hx ${shellQuote(file)}; exit`], root))) {
      open.delete(file)
      await run(['herdr', 'pane', 'close', id], root)

      return
    }
    const watch = host.clock.every(POLL_MS, () => {
      void run(['herdr', 'pane', 'get', id], root).then(alive => {
        if (alive.exitCode === 0 || !open.has(file)) return
        watch.cancel()
        void closed()
      })
    })
  }
}
