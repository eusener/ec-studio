// exec.ts: o `System` do Node: processos, arquivos e relógio, sem dependências.
import { execFile, spawn } from 'node:child_process'
import { access, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

import type { System } from './host.ts'

export type Ran = { exitCode: number; stdout: string; stderr: string }

/** Programa ausente: -1 daqui, 127 de um shell. */
export const isMissing = (ran: Ran): boolean => ran.exitCode === -1 || ran.exitCode === 127

const run: System['process']['run'] = (argv, cwd, timeoutMs = 20_000) =>
  new Promise(resolve => {
    const [cmd = '', ...args] = argv

    execFile(
      cmd,
      args,
      { cwd: cwd || undefined, timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024, encoding: 'utf8' },
      (error, stdout, stderr) => {
        if (error === null) {
          resolve({ exitCode: 0, stdout, stderr })

          return
        }
        const exitCode = typeof error.code === 'number' ? error.code : (error.code as unknown) === 'ENOENT' ? -1 : 1
        resolve({ exitCode, stdout, stderr: stderr || error.message })
      },
    )
  })

const spawnWait: System['process']['spawn'] = (argv, cwd) =>
  new Promise((resolve, reject) => {
    const [cmd = '', ...args] = argv
    const child = spawn(cmd, args, { cwd: cwd || undefined, stdio: 'ignore' })
    child.on('error', reject)
    child.on('close', code => resolve(code ?? 0))
  })

export const nodeSystem: System = {
  process: { run, spawn: spawnWait },
  fs: {
    read: path => readFile(path, 'utf8'),
    write: async (path, text) => {
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, text, 'utf8')
    },
    list: async path =>
      (await readdir(path, { withFileTypes: true })).map(entry => ({
        name: entry.name,
        kind: entry.isDirectory() ? 'dir' : entry.isFile() ? 'file' : 'other',
        isLink: entry.isSymbolicLink(),
      })),
    size: async path => (await stat(path)).size,
    exists: path => access(path).then(() => true, () => false),
  },
  clock: {
    now: () => Date.now(),
    after: (ms, action) => {
      const timer = setTimeout(action, ms)

      return { cancel: () => clearTimeout(timer) }
    },
    every: (ms, action) => {
      const timer = setInterval(action, ms)

      return { cancel: () => clearInterval(timer) }
    },
  },
  env: name => process.env[name],
}
