// project/collect.ts: coleta identidade, git, linguagens e stack do projeto para a aba Projeto e /ec-projeto.
import type { System } from '../host.ts'
import type { Overview, OverviewLang } from '../types.ts'

export const OVERVIEW_MS = 20_000
/** O limite de cada comando da leitura. */
const COMMAND_MS = 10_000
/** Os commits que o Resumo mostra. */
const LAST_COMMITS = 3

const LANGS: Record<string, [string, string]> = {
  py: ['Python', '#3572A5'],
  js: ['JavaScript', '#f1e05a'],
  mjs: ['JavaScript', '#f1e05a'],
  cjs: ['JavaScript', '#f1e05a'],
  jsx: ['JavaScript', '#f1e05a'],
  ts: ['TypeScript', '#3178c6'],
  tsx: ['TypeScript', '#3178c6'],
  mts: ['TypeScript', '#3178c6'],
  php: ['PHP', '#777bb4'],
  lua: ['Lua', '#51a0cf'],
  sh: ['Shell', '#89e051'],
  bash: ['Shell', '#89e051'],
  zsh: ['Shell', '#89e051'],
  fish: ['Shell', '#89e051'],
  rb: ['Ruby', '#cc342d'],
  rs: ['Rust', '#dea584'],
  go: ['Go', '#00ADD8'],
  java: ['Java', '#b07219'],
  kt: ['Kotlin', '#A97BFF'],
  c: ['C', '#a8b9cc'],
  h: ['C', '#a8b9cc'],
  cpp: ['C++', '#f34b7d'],
  cc: ['C++', '#f34b7d'],
  hpp: ['C++', '#f34b7d'],
  cs: ['C#', '#178600'],
  swift: ['Swift', '#F05138'],
  dart: ['Dart', '#00B4AB'],
  ex: ['Elixir', '#6e4a7e'],
  exs: ['Elixir', '#6e4a7e'],
  vue: ['Vue', '#41b883'],
  svelte: ['Svelte', '#ff3e00'],
  astro: ['Astro', '#ff5a03'],
  html: ['HTML', '#e34c26'],
  htm: ['HTML', '#e34c26'],
  css: ['CSS', '#8a5cf6'],
  scss: ['SCSS', '#c6538c'],
  yml: ['YAML', '#cb171e'],
  yaml: ['YAML', '#cb171e'],
  j2: ['Jinja', '#d4a94a'],
  jinja: ['Jinja', '#d4a94a'],
  qml: ['QML', '#44a51c'],
  nix: ['Nix', '#7e7eff'],
  sql: ['SQL', '#e38c00'],
  zig: ['Zig', '#ec915c'],
  hs: ['Haskell', '#5e5086'],
  scala: ['Scala', '#c22d40'],
}

const SKIPPED_DIRS = /(^|\/)(vendor|node_modules|dist|build|\.venv|third_party|public\/build)\//
const OTHER_COLOR = '#6b7280'

export const age = (unixSeconds: number, nowMs: number): string => {
  const s = Math.max(0, Math.round(nowMs / 1000 - unixSeconds))

  if (s < 60) return 'agora'
  if (s < 3600) return `${Math.floor(s / 60)}min`
  if (s < 86_400) return `${Math.floor(s / 3600)}h`
  if (s < 86_400 * 14) return `${Math.floor(s / 86_400)}d`
  if (s < 86_400 * 60) return `${Math.floor(s / (86_400 * 7))}sem`
  if (s < 86_400 * 365) return `${Math.floor(s / (86_400 * 30))}m`

  return `${Math.floor(s / (86_400 * 365))}a`
}

export const shortRemote = (url: string): string => {
  const m = url.trim().match(/[:/]([^/:]+\/[^/]+?)(\.git)?$/)

  return m?.[1] ?? url.trim()
}

export const languages = (listing: string): OverviewLang[] => {
  const bytes = new Map<string, number>()
  let total = 0

  for (const line of listing.split('\n')) {
    const space = line.indexOf(' ')

    if (space < 0) continue
    const size = Number(line.slice(0, space))
    const path = line.slice(space + 1)

    if (!Number.isFinite(size) || SKIPPED_DIRS.test(path) || path.endsWith('.min.js')) continue
    const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase()
    const lang = LANGS[ext]

    if (!lang) continue
    bytes.set(lang[0], (bytes.get(lang[0]) ?? 0) + size)
    total += size
  }
  if (total === 0) return []
  const colorOf = new Map(Object.values(LANGS).map(([name, color]) => [name, color]))
  const ranked = [...bytes].sort((a, b) => b[1] - a[1])
  const top = ranked.slice(0, 4).map(([name, size]) => ({
    name,
    share: size / total,
    color: colorOf.get(name) ?? OTHER_COLOR,
  }))
  const rest = ranked.slice(4).reduce((sum, [, size]) => sum + size, 0)

  return rest > 0 ? [...top, { name: 'outros', share: rest / total, color: OTHER_COLOR }] : top
}

const stackOf = async (system: System, root: string): Promise<{ stack: string[]; version?: string }> => {
  const readText = (path: string): Promise<string | null> => system.fs.read(path).catch(() => null)
  let names: Set<string>

  try {
    names = new Set((await system.fs.list(root)).map(entry => entry.name))
  } catch {
    return { stack: [] }
  }
  const stack: string[] = []
  let version: string | undefined
  const has = (name: string) => names.has(name)

  if (has('package.json')) {
    const text = (await readText(`${root}/package.json`)) ?? '{}'
    let pkg: { version?: string; dependencies?: object; devDependencies?: object } = {}

    try {
      pkg = JSON.parse(text)
    } catch {
      // not JSON
    }
    version ??= pkg.version
    const deps = { ...pkg.dependencies, ...pkg.devDependencies } as Record<string, unknown>
    const frameworks: [string, string][] = [
      ['next', 'Next.js'],
      ['nuxt', 'Nuxt'],
      ['astro', 'Astro'],
      ['@sveltejs/kit', 'SvelteKit'],
      ['react', 'React'],
      ['vue', 'Vue'],
      ['svelte', 'Svelte'],
      ['express', 'Express'],
      ['vite', 'Vite'],
      ['tailwindcss', 'Tailwind'],
    ]
    const found = frameworks.filter(([dep]) => dep in deps).map(([, label]) => label)
    stack.push(...found.slice(0, 3))
    const manager =
      has('bun.lock') || has('bun.lockb')
        ? 'bun'
        : has('pnpm-lock.yaml')
          ? 'pnpm'
          : has('yarn.lock')
            ? 'yarn'
            : 'npm'
    stack.push(manager)
  }
  if (has('composer.json')) {
    const text = (await readText(`${root}/composer.json`)) ?? ''
    stack.push(has('artisan') || text.includes('laravel/framework') ? 'Laravel' : 'Composer')
    version ??= text.match(/"version"\s*:\s*"([^"]+)"/)?.[1]
  }
  if (has('pyproject.toml')) {
    const text = (await readText(`${root}/pyproject.toml`)) ?? ''
    version ??= text.match(/^version\s*=\s*"([^"]+)"/m)?.[1]
    stack.push(has('uv.lock') ? 'uv' : has('poetry.lock') ? 'Poetry' : 'pyproject')
  } else if (has('requirements.txt')) {
    stack.push('pip')
  }
  if (has('Cargo.toml')) {
    const text = (await readText(`${root}/Cargo.toml`)) ?? ''
    version ??= text.match(/^version\s*=\s*"([^"]+)"/m)?.[1]
    stack.push('Cargo')
  }
  if (has('go.mod')) stack.push('Go mod')
  if (has('Gemfile')) stack.push('Bundler')
  if (has('ansible.cfg') || has('site.yml') || has('playbook.yml')) stack.push('Ansible')
  if (has('Dockerfile') || has('compose.yml') || has('compose.yaml') || has('docker-compose.yml')) {
    stack.push('Docker')
  }
  if (has('flake.nix')) stack.push('Nix')
  if (has('justfile') || has('Justfile')) stack.push('just')
  else if (has('Makefile')) stack.push('make')
  if (!version && has('VERSION')) version = (await readText(`${root}/VERSION`))?.trim()

  return { stack: [...new Set(stack)], version }
}

/** A raiz do git da pasta; vazia fora de um repositório. */
export const gitRootOf = async (system: System, cwd: string): Promise<string> => {
  const ran = await system.process.run(['git', '--literal-pathspecs', 'rev-parse', '--show-toplevel'], cwd, COMMAND_MS)

  return ran.exitCode === 0 ? ran.stdout.trim() : ''
}

/** Lê o projeto de `cwd`. O que um comando não responde fica de fora; sem nem a pasta, rejeita. */
export const collectOverview = async (system: System, cwd: string, nowMs = Date.now()): Promise<Overview> => {
  const runOk = async (argv: readonly string[], from: string): Promise<string | null> => {
    const ran = await system.process.run(argv, from, COMMAND_MS)

    return ran.exitCode === 0 ? ran.stdout : null
  }
  const top = await gitRootOf(system, cwd)
  const root = top || cwd
  if (top === '') await system.fs.list(cwd)
  const name = root.split('/').filter(Boolean).pop() ?? root
  const base: Overview = {
    name,
    root,
    isRepo: Boolean(top),
    isDetached: false,
    hasUpstream: false,
    ahead: 0,
    behind: 0,
    staged: 0,
    modified: 0,
    untracked: 0,
    conflicts: 0,
    stashes: 0,
    isStatusRead: false,
    commits: [],
    langs: [],
    stack: [],
  }
  const [{ stack, version }, status, log, remote, stash, files] = await Promise.all([
    stackOf(system, root),
    top ? runOk(['git', '--literal-pathspecs', 'status', '--porcelain=v2', '--branch'], cwd) : null,
    top ? runOk(['git', '--literal-pathspecs', 'log', `-${LAST_COMMITS}`, '--format=%h%x09%ct%x09%s'], cwd) : null,
    top ? runOk(['git', '--literal-pathspecs', 'remote', 'get-url', 'origin'], cwd) : null,
    top ? runOk(['git', '--literal-pathspecs', 'stash', 'list'], cwd) : null,
    top ? runOk(['git', '--literal-pathspecs', 'ls-files', '--format=%(objectsize) %(path)'], cwd) : null,
  ])
  const g: Overview = { ...base, stack, version, isStatusRead: status !== null }

  if (!top) return g

  for (const line of (status ?? '').split('\n')) {
    if (line.startsWith('# branch.head ')) {
      const head = line.slice(14)
      g.isDetached = head === '(detached)'
      g.branch = g.isDetached ? undefined : head
    } else if (line.startsWith('# branch.upstream ')) {
      g.hasUpstream = true
    } else if (line.startsWith('# branch.ab ')) {
      const m = line.match(/\+(\d+) -(\d+)/)

      if (m) {
        g.ahead = Number(m[1])
        g.behind = Number(m[2])
      }
    } else if (line.startsWith('? ')) {
      g.untracked += 1
    } else if (line.startsWith('u ')) {
      g.conflicts += 1
    } else if (line.startsWith('1 ') || line.startsWith('2 ')) {
      const xy = line.slice(2, 4)

      if (xy[0] !== '.') g.staged += 1
      if (xy[1] !== '.') g.modified += 1
    }
  }
  if (log) {
    g.commits = log.split('\n').filter(Boolean).map(line => {
      const [hash = '', at, ...subject] = line.split('\t')

      return { hash, subject: subject.join('\t'), age: age(Number(at), nowMs) }
    })
  }
  if (remote) g.remote = shortRemote(remote)
  g.stashes = stash ? stash.split('\n').filter(Boolean).length : 0
  g.langs = files ? languages(files) : []

  return g
}

export const UNREAD = 'Não consegui ler o projeto.'

/** O pedido do /ec-projeto: o agente mostra o resumo no chat. */
export const projectAsk = (info: Overview | undefined): string =>
  info === undefined
    ? `Responda só com esta frase: ${UNREAD}`
    : `Apresente exatamente o resumo do projeto abaixo, sem inventar dados:\n\n\`\`\`\n${summary(info)}\n\`\`\``

/** The /ec-projeto text summary. */
export const summary = (g: Overview): string => {
  const [commit] = g.commits
  const lines = [
    `${g.name}${g.version ? ` v${g.version}` : ''} — ${g.root}`,
    g.isRepo && !g.isStatusRead
      ? 'git: sem resposta'
    : g.isRepo
      ? `git: ${g.branch ?? 'HEAD destacado'}${g.hasUpstream ? ` (↑${g.ahead} ↓${g.behind})` : ' (sem upstream)'}` +
        ` · ${g.staged} staged · ${g.modified} modificados · ${g.untracked} novos` +
        (g.conflicts ? ` · ${g.conflicts} conflitos` : '') +
        (g.stashes ? ` · ${g.stashes} stash` : '')
      : 'git: não é um repositório',
    g.remote ? `remoto: ${g.remote}` : '',
    commit ? `último commit: ${commit.hash} ${commit.subject} (${commit.age})` : '',
    g.langs.length
      ? `linguagens: ${g.langs.map(l => `${l.name} ${Math.round(l.share * 100)}%`).join(', ')}`
      : '',
    g.stack.length ? `stack: ${g.stack.join(', ')}` : '',
  ]

  return lines.filter(Boolean).join('\n')
}
