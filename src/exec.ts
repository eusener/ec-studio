// exec.ts: Node/Bun-compatible process runner without external dependencies.
import { execFile, spawn } from 'node:child_process'
import { access } from 'node:fs/promises'

export type Ran = { exitCode: number; stdout: string; stderr: string }

/** Runs one executable with arguments and timeout; never rejects. */
export const run = (argv: readonly string[], cwd?: string, timeoutMs = 20_000): Promise<Ran> =>
  new Promise(resolve => {
    const [cmd, ...args] = argv

    if (cmd === undefined || cmd === '') {
      resolve({ exitCode: -1, stdout: '', stderr: 'comando vazio' })

      return
    }
    execFile(
      cmd,
      args,
      {
        cwd: cwd === undefined || cwd === '' ? undefined : cwd,
        timeout: timeoutMs,
        maxBuffer: 16 * 1024 * 1024,
        encoding: 'utf8',
      },
      (error, stdout, stderr) => {
        if (error === null) {
          resolve({ exitCode: 0, stdout: String(stdout), stderr: String(stderr) })

          return
        }
        const err = error as NodeJS.ErrnoException & { status?: number; code?: string | number }
        const code =
          typeof err.code === 'number'
            ? err.code
            : err.code === 'ENOENT'
              ? -1
              : typeof err.status === 'number'
                ? err.status
                : 1

        resolve({
          exitCode: code,
          stdout: String(stdout ?? ''),
          stderr: String(stderr || err.message || ''),
        })
      },
    )
  })

/** Spawns a process and resolves when it exits. */
export const spawnWait = (argv: readonly string[], cwd?: string): Promise<number> =>
  new Promise((resolve, reject) => {
    const [cmd, ...args] = argv

    if (cmd === undefined || cmd === '') {
      reject(new Error('comando vazio'))

      return
    }
    const child = spawn(cmd, args, {
      cwd: cwd === undefined || cwd === '' ? undefined : cwd,
      stdio: 'ignore',
    })
    child.on('error', reject)
    child.on('close', code => resolve(code ?? 0))
  })

/** True when `path` exists on disk. */
export const pathExists = async (path: string): Promise<boolean> => {
  try {
    await access(path)

    return true
  } catch {
    return false
  }
}
