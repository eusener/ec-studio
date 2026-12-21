// exec.ts: o `System` do Node: processos, arquivos e relógio, sem dependências.
import { execFile, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { access, lstat, mkdir, readFile, readdir, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import type { Socket } from 'node:net'
import { dirname } from 'node:path'

import type { System } from './host.ts'

export type Ran = {
  exitCode: number
  stdout: string
  stderr: string
  /** Passou do limite de tempo e foi parado. */
  isLate?: boolean
  /** Escreveu mais que MAX_OUTPUT e foi parado: `stdout` traz o que coube. */
  isCut?: boolean
}

export const MAX_OUTPUT = 16 * 1024 * 1024

/** Programa ausente: -1 daqui, 127 de um shell. */
export const isMissing = (ran: Ran): boolean => ran.exitCode === -1 || ran.exitCode === 127

const run: System['process']['run'] = (argv, cwd, timeoutMs = 20_000, env) =>
  new Promise(resolve => {
    const [cmd = '', ...args] = argv

    execFile(
      cmd,
      args,
      { cwd: cwd || undefined, timeout: timeoutMs, maxBuffer: MAX_OUTPUT, encoding: 'utf8', ...(env === undefined ? {} : { env: { ...process.env, ...env } }) },
      (error, stdout, stderr) => {
        if (error === null) {
          resolve({ exitCode: 0, stdout, stderr })

          return
        }
        if (error.killed === true && typeof error.code !== 'string') {
          resolve({ exitCode: 1, stdout, stderr: `sem resposta em ${timeoutMs / 1000} s`, isLate: true })

          return
        }
        const exitCode = typeof error.code === 'number' ? error.code : (error.code as unknown) === 'ENOENT' ? -1 : 1
        const isCut = (error.code as unknown) === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER'
        resolve({ exitCode, stdout, stderr: stderr || error.message, ...(isCut ? { isCut } : {}) })
      },
    )
  })

const spawnWait: System['process']['spawn'] = (argv, cwd) =>
  new Promise(resolve => {
    const [cmd = '', ...args] = argv
    const child = spawn(cmd, args, { cwd: cwd || undefined, stdio: ['ignore', 'ignore', 'pipe'] })
    let stderr = ''
    child.stderr.setEncoding('utf8').on('data', (text: string) => {
      if (stderr.length < 2000) stderr += text
    })
    child.on('error', error => resolve({ exitCode: -1, stdout: '', stderr: error.message }))
    child.on('exit', code => resolve({ exitCode: code ?? 0, stdout: '', stderr }))
  })

/** O limite só encerra a espera. O programa tem sessão própria, e o fim do terminal não chega a ele. */
const detached: System['process']['detached'] = (argv, cwd, timeoutMs) =>
  new Promise(resolve => {
    const [cmd = '', ...args] = argv
    const child = spawn(cmd, args, { cwd, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
    const out = { stdout: '', stderr: '' }
    for (const name of ['stdout', 'stderr'] as const) child[name].setEncoding('utf8').on('data', (text: string) => void (out[name] += text))
    const timer = setTimeout(() => resolve({ exitCode: 1, ...out, isLate: true }), timeoutMs)
    const end = (ran: Ran) => {
      clearTimeout(timer)
      resolve(ran)
    }
    child.on('error', error => end({ exitCode: (error as NodeJS.ErrnoException).code === 'ENOENT' ? -1 : 1, stdout: '', stderr: error.message }))
    child.on('close', (code, signal) => end({ exitCode: code ?? 1, stdout: out.stdout, stderr: signal === null ? out.stderr : `o processo foi encerrado (${signal})` }))
    // Fechar o OpenCode não espera por ele.
    child.unref()
    for (const pipe of [child.stdout, child.stderr]) (pipe as Partial<Socket>).unref?.()
    timer.unref()
  })

export const nodeSystem: System = {
  process: { run, spawn: spawnWait, detached },
  fs: {
    read: path => readFile(path, 'utf8'),
    write: async (path, text) => {
      await mkdir(dirname(path), { recursive: true })
      const mode = await lstat(path).then(one => (one.isFile() ? one.mode & 0o777 : undefined), () => undefined)
      const draft = `${path}.${randomUUID()}.tmp`
      try {
        await writeFile(draft, text, { encoding: 'utf8', flag: 'wx', ...(mode === undefined ? {} : { mode }) })
        await rename(draft, path)
      } catch (error) {
        await rm(draft, { force: true })
        throw error
      }
    },
    real: path => realpath(path),
    modified: async path => (await stat(path)).mtimeMs,
    makeDir: async path => void (await mkdir(path, { recursive: true })),
    rename: (from, to) => rename(from, to),
    remove: path => rm(path, { recursive: true, force: true }),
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
