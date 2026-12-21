// tests/host-fake.ts: um `Host` de memória, com o relógio na mão do teste.
import type { Ran } from '../src/exec.ts'
import type { DirEntry, Host } from '../src/host.ts'

export type FakeOptions = {
  files?: Record<string, string>
  env?: Record<string, string>
  /** O que cada programa responde; sem resposta, sai com 0 e vazio. */
  run?: (argv: readonly string[]) => Partial<Ran> | undefined
  draft?: string
  /** O prompt não aceita escrita nem leitura. */
  noPrompt?: boolean
  saved?: Record<string, object>
}

export const fakeHost = (opts: FakeOptions = {}) => {
  const files = new Map(Object.entries(opts.files ?? {}))
  const ran: string[][] = []
  const toasts: string[] = []
  const copied: string[] = []
  const sent: string[] = []
  const saved: Record<string, object> = opts.saved ?? {}
  const prompt = { text: opts.draft ?? '' }
  const spawned: { argv: string[]; exit: () => void }[] = []
  const detached: { argv: string[]; end: (ran?: Partial<Ran>) => void }[] = []
  let now = 0
  let timers: { at: number; every?: number; run: () => void }[] = []

  const host: Host = {
    process: {
      run: async argv => {
        ran.push([...argv])

        return { exitCode: 0, stdout: '', stderr: '', ...opts.run?.(argv) }
      },
      spawn: argv => new Promise(done => void spawned.push({ argv: [...argv], exit: () => done({ exitCode: 0, stdout: '', stderr: '' }) })),
      detached: argv => new Promise(done => void detached.push({ argv: [...argv], end: ran => done({ exitCode: 0, stdout: '', stderr: '', ...ran }) })),
    },
    fs: {
      read: async path => {
        const text = files.get(path)
        if (text === undefined) throw new Error(`ENOENT: ${path}`)

        return text
      },
      write: async (path, text) => void files.set(path, text),
      list: async path => {
        const names = new Map<string, DirEntry>()
        for (const file of files.keys()) {
          if (!file.startsWith(`${path}/`)) continue
          const [name = '', ...rest] = file.slice(path.length + 1).split('/')
          names.set(name, { name, kind: rest.length > 0 ? 'dir' : 'file', isLink: false })
        }

        return [...names.values()]
      },
      size: async path => files.get(path)?.length ?? 0,
      exists: async path => files.has(path) || [...files.keys()].some(file => file.startsWith(`${path}/`)),
      real: async path => path,
      modified: async () => now,
      makeDir: async path => void files.set(`${path}/.`, ''),
      rename: async (from, to) => {
        for (const [file, text] of [...files]) {
          if (file !== from && !file.startsWith(`${from}/`)) continue
          files.delete(file)
          files.set(`${to}${file.slice(from.length)}`, text)
        }
      },
      remove: async path => {
        for (const file of [...files.keys()]) if (file === path || file.startsWith(`${path}/`)) files.delete(file)
      },
    },
    clock: {
      now: () => now,
      after: (ms, run) => {
        const timer = { at: now + ms, run }
        timers.push(timer)

        return { cancel: () => void (timers = timers.filter(one => one !== timer)) }
      },
      every: (ms, run) => {
        const timer = { at: now + ms, every: ms, run }
        timers.push(timer)

        return { cancel: () => void (timers = timers.filter(one => one !== timer)) }
      },
    },
    env: name => opts.env?.[name],
    session: { id: () => 's1', cwd: () => '/app' },
    prompt: {
      read: () => (opts.noPrompt === true ? undefined : prompt.text),
      fill: (text, mode) => {
        if (opts.noPrompt === true) return false
        prompt.text = mode === 'replace' ? text : `${prompt.text}${prompt.text === '' || /\s$/.test(prompt.text) ? '' : ' '}${text}`

        return true
      },
      submit: async text => void sent.push(text),
    },
    toast: message => void toasts.push(message),
    copy: async (_, text) => void copied.push(text),
    generateText: async () => '',
    openUrl: async () => undefined,
    store: (key, initial) => {
      const value = (saved[key] ??= structuredClone(initial)) as typeof initial

      return [value, async change => change(value)]
    },
  }

  return {
    host, files, ran, toasts, copied, sent, saved, prompt, spawned, detached,
    /** Passa o tempo, rodando o que vence no caminho. */
    tick: async (ms: number) => {
      const end = now + ms
      for (;;) {
        const next = timers.filter(one => one.at <= end).sort((one, other) => one.at - other.at)[0]
        if (next === undefined) break
        now = next.at
        if (next.every === undefined) timers = timers.filter(one => one !== next)
        else next.at += next.every
        next.run()
        await new Promise(done => setImmediate(done))
      }
      now = end
      await new Promise(done => setImmediate(done))
    },
  }
}
