// forge/detect.ts: de que remoto vêm as issues, e que provedor o atende. As respostas da pessoa ficam
// no armazenamento do plugin, por projeto; os logins dos CLIs são lidos uma vez, até um `r`.
import type { Host } from '../host.ts'
import { parseJson } from '../spec/parse.ts'
import { caller } from './common.ts'
import type { Forge, ForgeKind } from './types.ts'

/** A URL de um remoto. `scheme` é o da página web: `http` só para um remoto `http://`. */
export type Where = { host: string; path: string; isSsh: boolean; scheme: 'http' | 'https' }

const DEFAULT_PORT: Readonly<Record<string, string>> = { https: '443', http: '80' }

/** O host e o caminho de um remoto, sem usuário nem `.git`; undefined para um caminho local. */
export const whereOf = (url: string): Where | undefined => {
  const text = url.trim()
  const clean = (path: string) => path.replace(/\/+$/, '').replace(/\.git$/i, '').replace(/^\/+/, '')
  const web = /^(https?|ssh|git):\/\/(?:[^@/]*@)?([^/:]+)(?::(\d+))?\/(.+)$/i.exec(text)

  if (web !== null) {
    const [, protocol = '', name = '', port = '', path = ''] = web
    const scheme = protocol.toLowerCase()
    const isSsh = scheme === 'ssh' || scheme === 'git'
    const keepsPort = !isSsh && port !== '' && port !== DEFAULT_PORT[scheme]

    return { host: `${name.toLowerCase()}${keepsPort ? `:${port}` : ''}`, path: clean(path), isSsh, scheme: scheme === 'http' ? 'http' : 'https' }
  }
  const scp = /^(?:[^@/]+@)?([^/:]{2,}):(?!\/)(.+)$/.exec(text)

  return scp === null ? undefined : { host: (scp[1] ?? '').toLowerCase(), path: clean(scp[2] ?? ''), isSsh: true, scheme: 'https' }
}

/** Os hosts em que o `glab auth status` diz que há login. */
export const glabHostsOf = (said: string): string[] => [...said.matchAll(/Logged in to (\S+) as /g)].map(hit => (hit[1] ?? '').toLowerCase())

/** `path` é a pasta em que o servidor mora, quando não é a raiz do host. */
export type TeaLogin = { name: string; host: string; path: string }
export const teaLoginsOf = (stdout: string): TeaLogin[] => {
  const listed = parseJson(stdout)
  if (!Array.isArray(listed)) return []

  return (listed as { name?: string; url?: string }[]).flatMap(one => {
    const where = whereOf(`${(one.url ?? '').replace(/\/+$/, '')}/x`)

    return one.name === undefined || where === undefined ? [] : [{ name: one.name, host: where.host, path: where.path.replace(/\/?x$/, '') }]
  })
}

export type Logins = { glab: string[]; tea: TeaLogin[] }
/** Por SSH a porta da web não aparece: vale o nome do host. */
const isSameHost = (login: string, where: Where): boolean => login === where.host || (where.isSsh && login.split(':')[0] === where.host)

/** O tipo de um host; undefined quando nada o diz, ou os dois CLIs dizem. */
export const kindOf = (where: Where, answer: ForgeKind | undefined, logins: Logins): ForgeKind | undefined => {
  if (where.host === 'github.com') return 'github'
  if (where.host === 'gitlab.com') return 'gitlab'
  if (answer !== undefined) return answer
  const inGlab = logins.glab.some(host => isSameHost(host, where))
  const inTea = logins.tea.some(login => isSameHost(login.host, where))

  return inGlab === inTea ? undefined : inGlab ? 'gitlab' : 'gitea'
}

const teaLoginFor = (where: Where, logins: Logins): { login: string; repo: string } => {
  const login = logins.tea.find(one => isSameHost(one.host, where))
  const prefix = login?.path ?? ''

  return { login: login?.name ?? '', repo: prefix !== '' && where.path.startsWith(`${prefix}/`) ? where.path.slice(prefix.length + 1) : where.path }
}

/** Os dois tipos que um host próprio pode ter, na ordem da pergunta. */
export const HOST_KINDS = [
  { kind: 'gitlab', label: 'GitLab (glab)' },
  { kind: 'gitea', label: 'Gitea / Forgejo (tea)' },
] as const
export type HostKind = (typeof HOST_KINDS)[number]['kind']

type Choice = { remote?: string; hosts?: Record<string, HostKind> }

export type Found = {
  /** O projeto dono das escolhas: as worktrees dividem as do repositório principal. */
  project: string
  remotes: string[]
  /** O remoto que a pessoa escolheu e que não existe mais. */
  goneRemote: string
} & (
  /** `isPreset`: o repositório é o do `gh repo set-default`, não o do remoto. */
  | { kind: 'forge'; forge: Forge; isPreset: boolean }
  | { kind: 'no-repo'; error: string }
  | { kind: 'unknown-host'; host: string; remote: string }
)

export type Detect = ReturnType<typeof createDetect>

/** As Issues e o CI dividem um só: a escolha feita num vale no outro. */
export const createDetect = (host: Host) => {
  const [saved, change] = host.store<{ projects: Record<string, Choice> }>('forge', { projects: {} })
  let logins: Promise<Logins> | undefined

  const loginsOf = (cwd: string): Promise<Logins> =>
    (logins ??= (async () => {
      const call = caller(host, cwd)
      const [glab, tea] = await Promise.all([call('glab', 'auth', 'status'), call('tea', 'login', 'list', '-o', 'json')])

      return { glab: glabHostsOf(`${glab.stderr}\n${glab.stdout}`), tea: tea.exitCode === 0 ? teaLoginsOf(tea.stdout) : [] }
    })())
  const projectOf = async (cwd: string): Promise<string> => {
    const ran = await caller(host, cwd)('git', 'rev-parse', '--git-common-dir')
    const dir = ran.stdout.trim()
    if (ran.exitCode !== 0 || dir === '') return cwd
    const real = await host.fs.real(dir.startsWith('/') ? dir : `${cwd}/${dir}`).catch(() => cwd)

    return real.replace(/\/\.git$/, '')
  }
  const listeners: (() => void)[] = []
  const choose = async (project: string, edit: (choice: Choice) => void) => {
    await change(draft => {
      const choice = draft.projects[project] ?? {}
      edit(choice)
      draft.projects[project] = choice
    })
    for (const told of listeners) told()
  }

  return {
    onChange: (told: () => void) => void listeners.push(told),
    /** `r` pergunta de novo onde há login. */
    forget: () => {
      logins = undefined
    },
    setRemote: (project: string, remote: string) => choose(project, choice => void (choice.remote = remote)),
    setHost: (project: string, name: string, kind: HostKind) => choose(project, choice => void (choice.hosts = { ...choice.hosts, [name]: kind })),

    /** O remoto das issues e o provedor dele, sem consultar nenhum servidor de issues. */
    find: async (cwd: string): Promise<Found> => {
      const call = caller(host, cwd)
      const [project, listed] = await Promise.all([projectOf(cwd), call('git', 'remote')])
      const remotes = listed.exitCode === 0 ? listed.stdout.split('\n').map(line => line.trim()).filter(Boolean) : []
      const choice = saved.projects[project] ?? {}
      const chosen = choice.remote ?? ''
      const isThere = remotes.includes(chosen)
      const around = { project, remotes, goneRemote: chosen !== '' && !isThere ? chosen : '' }
      const remote = isThere ? chosen : remotes.includes('origin') ? 'origin' : remotes.length === 1 ? (remotes[0] ?? '') : ''

      if (remote === '') {
        return { ...around, kind: 'no-repo', error: remotes.length === 0 ? '' : `${remotes.length} remotos e nenhum origin: tecle t para escolher` }
      }
      const url = await call('git', 'remote', 'get-url', remote)
      const where = url.exitCode === 0 ? whereOf(url.stdout) : undefined
      if (where === undefined) return { ...around, kind: 'no-repo', error: `o remoto ${remote} não está num provedor: ${url.stdout.trim()}` }

      const answer = choice.hosts?.[where.host]
      const isKnown = where.host === 'github.com' || where.host === 'gitlab.com' || answer === 'gitlab'
      const all = isKnown ? { glab: [], tea: [] } : await loginsOf(cwd)
      const kind = kindOf(where, answer, all)
      if (kind === undefined) return { ...around, kind: 'unknown-host', host: where.host, remote }
      const base = { kind, host: where.host, remote, scheme: where.scheme }
      if (kind === 'gitea') return { ...around, kind: 'forge', forge: { ...base, ...teaLoginFor(where, all) }, isPreset: false }
      // O padrão do `gh repo set-default` vale mais que o remoto. Sem ele, a resposta vem vazia.
      const set = kind === 'github' ? await call('gh', 'repo', 'set-default', '--view') : undefined
      const preset = set?.exitCode === 0 ? /^[\w.-]+\/[\w.-]+$/.exec(set.stdout.trim())?.[0] : undefined

      return { ...around, kind: 'forge', forge: { ...base, repo: preset ?? where.path, login: '' }, isPreset: preset !== undefined && preset !== where.path }
    },
  }
}
