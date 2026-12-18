// helix.ts: opens a file in Helix (`hx`), in a zoomed herdr pane when running inside
// herdr, or in the desktop default terminal (`xdg-terminal-exec`) otherwise.
import { run, spawnWait } from './exec.ts'
import { ICON } from './icons.ts'
import { firstLine, join, shellQuote } from './paths.ts'

const HELIX_POLL_MS = 1500
const HELIX_MAX_MS = 12 * 60 * 60 * 1000

export type Notify = (message: string, variant?: 'info' | 'success' | 'warning' | 'error') => void

/**
 * Opens `relPath` (relative to `root`, or absolute if `relPath` starts with `/`)
 * in Helix and calls `onClosed` once the editor exits.
 */
export async function openHelix(
  root: string,
  relPath: string,
  notify: Notify,
  onClosed: () => void | Promise<void>,
): Promise<void> {
  const file = relPath.startsWith('/') ? relPath : join(root, relPath)
  const hasHx = await run(['sh', '-c', 'command -v hx'], root)

  if (hasHx.exitCode !== 0) {
    notify(`${ICON.warn} Helix (hx) não encontrado no PATH`, 'warning')

    return
  }

  const herdrPane = process.env.HERDR_PANE_ID ?? ''

  if (herdrPane === '') {
    void (async () => {
      try {
        await spawnWait(['xdg-terminal-exec', 'hx', file], root)
      } catch (error) {
        notify(`${ICON.warn} Helix: ${String(error)}`, 'error')
      }
      await onClosed()
    })()

    return
  }

  const split = await run(
    ['herdr', 'pane', 'split', herdrPane, '--direction', 'right', '--cwd', root, '--focus'],
    root,
  )

  if (split.exitCode !== 0) {
    notify(`${ICON.warn} herdr: ${firstLine(split.stderr || split.stdout) || `saiu com ${split.exitCode}`}`, 'error')

    return
  }
  const id = /"pane_id":"([^"]+)"/.exec(split.stdout)?.[1]

  if (id === undefined) {
    notify(`${ICON.warn} herdr não disse qual pane abriu`, 'warning')

    return
  }
  await run(['herdr', 'pane', 'zoom', id, '--on'], root)
  const started = await run(['herdr', 'pane', 'run', id, `hx ${shellQuote(file)}; exit`], root)

  if (started.exitCode !== 0) {
    await run(['herdr', 'pane', 'close', id], root)
    notify(`${ICON.warn} herdr: ${firstLine(started.stderr || started.stdout) || `saiu com ${started.exitCode}`}`, 'error')

    return
  }

  const startedAt = Date.now()
  const timer = setInterval(() => {
    void (async () => {
      if (Date.now() - startedAt > HELIX_MAX_MS) {
        clearInterval(timer)

        return
      }
      const alive = await run(['herdr', 'pane', 'get', id], root)

      if (alive.exitCode !== 0) {
        clearInterval(timer)
        await onClosed()
      }
    })()
  }, HELIX_POLL_MS)
}
