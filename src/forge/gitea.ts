// forge/gitea.ts: as issues do Gitea e do Forgejo, pelo `tea`. As leituras vão por `tea api -i`, porque
// os comandos dele perdem dados; as escritas, pelos comandos. O `tea api` sai com 0 em qualquer
// resposta HTTP: quem diz se deu certo é o status na primeira linha do stderr.
import type { Ran } from '../exec.ts'
import type { Host } from '../host.ts'
import { parseJson } from '../spec/parse.ts'
import { MAX_ISSUES, MAX_LABELLED, afterCreate, caller, cleanLine, errorOf, labelledOf, listedOf, markdownOf, repoFailure, sameLabel, statusOf } from './common.ts'
import type { Failed, Forge, IssueOps } from './types.ts'

/** O máximo que uma página traz por padrão. */
export const GITEA_PAGE = 50
export const NO_API = 'o tea instalado não tem `tea api`, e sem ela o painel não lista issues nem confere duplicatas: atualize o tea (0.16 ou mais novo)'

/** Um tea antigo, sem o subcomando. */
export const isMissingCommand = (ran: Ran): boolean => /no help topic for|unknown command|not yet implemented/i.test(`${ran.stderr}\n${ran.stdout}`)

type Answer = { json: unknown; total: number } | { error: string; status: number; ran: Ran }
type Got = { number?: number; title?: string; body?: string; labels?: { name?: string }[] | null; updated_at?: string; created_at?: string; html_url?: string; state?: string }

export const giteaIssues = (host: Host, cwd: string, forge: Forge): IssueOps => {
  const call = caller(host, cwd)
  const at = ['--login', forge.login, '--repo', forge.repo]
  const base = `/repos/${forge.repo}`
  const fail = (ran: Ran): string => errorOf(ran, 'tea')
  const done = (ran: Ran): string => (ran.exitCode === 0 ? '' : fail(ran))
  const isGood = (ran: Ran): boolean => ran.exitCode === 0 && statusOf(ran) >= 200 && statusOf(ran) <= 299
  const api = async (path: string): Promise<Answer> => {
    const ran = await call('tea', 'api', '-l', forge.login, '-i', path)
    if (!isGood(ran)) return { ran, status: statusOf(ran), error: isMissingCommand(ran) ? NO_API : fail(ran) }

    return { json: parseJson(ran.stdout), total: Number(/^x-total-count: *(\d+)/im.exec(ran.stderr)?.[1] ?? -1) }
  }
  /** Até `max`, o total que o servidor diz, ou uma página incompleta. */
  const pages = async (query: string, max: number): Promise<Got[] | Failed> => {
    const all: Got[] = []

    for (let page = 1; all.length < max; page++) {
      const got = await api(`${base}/issues?${query}&limit=${GITEA_PAGE}&page=${page}`)
      if ('error' in got) return got
      if (!Array.isArray(got.json)) return { error: 'tea api: resposta inesperada' }
      all.push(...(got.json as Got[]))
      if (got.json.length === 0 || (got.total >= 0 ? all.length >= got.total : got.json.length < GITEA_PAGE)) break
    }

    return all.slice(0, max)
  }
  const view = async (number: number): Promise<Got | { error: string; status: number }> => {
    const got = await api(`${base}/issues/${number}`)
    if ('error' in got) return got

    return typeof got.json === 'object' && got.json !== null ? (got.json as Got) : { error: 'tea api: resposta inesperada', status: 0 }
  }
  const hasLabel = async (name: string): Promise<boolean> => {
    for (let page = 1; page <= 20; page++) {
      const got = await api(`${base}/labels?limit=${GITEA_PAGE}&page=${page}`)
      if ('error' in got || !Array.isArray(got.json)) return false
      if ((got.json as { name?: string }[]).some(one => sameLabel(one.name ?? '', name))) return true
      if (got.json.length < GITEA_PAGE) return false
    }

    return false
  }

  return {
    repo: async () => {
      // Sem login no host não há a quem perguntar: só se vê se o tea existe.
      if (forge.login === '') return repoFailure(await call('tea', '--version'), 'tea', true)
      const got = await api(base)
      if ('error' in got) {
        return repoFailure(got.ran, 'tea', got.status === 401 || /no available login|login name .* does not exist/i.test(got.error), got.error)
      }
      const told = got.json as { full_name?: string; has_issues?: boolean } | undefined
      const repo = told?.full_name ?? ''

      return repo === '' ? { failure: 'failed', error: 'tea api: resposta inesperada', repo } : { failure: told?.has_issues === false ? 'disabled' : '', error: '', repo }
    },
    // A API as devolve das criadas por último para as mais antigas.
    list: async () => {
      const got = await pages('state=open&type=issues', MAX_ISSUES + 1)

      return 'error' in got
        ? got
        : listedOf(got.map(one => ({
            number: one.number ?? 0, title: one.title ?? '', labels: (one.labels ?? []).map(label => label.name ?? ''), updatedAt: one.updated_at ?? '', url: one.html_url ?? '',
          })))
    },
    labelled: async label => {
      const got = await pages(`state=all&type=issues&labels=${encodeURIComponent(label)}`, MAX_LABELLED + 1)

      return 'error' in got ? got : labelledOf(got.map(one => ({ number: one.number ?? 0, isOpen: one.state === 'open', body: one.body ?? '' })))
    },
    view: async number => {
      const told = await view(number)
      if ('error' in told) return { number, title: '', state: told.status === 404 ? 'missing' : 'unknown', url: '' }

      return { number, title: cleanLine(told.title ?? ''), state: told.state === 'open' ? 'open' : 'closed', url: told.html_url ?? '' }
    },
    body: async number => {
      const told = await view(number)

      return 'error' in told ? { error: told.error } : { text: told.body ?? '' }
    },
    read: async number => {
      type Said = { user?: { login?: string } | null; created_at?: string; body?: string }
      const [told, comments] = await Promise.all([view(number) as Promise<(Got & Said) | { error: string; status: number }>, api(`${base}/issues/${number}/comments`)])
      if ('error' in told) return { error: told.error }
      const said = (one: Said) => ({ author: one.user?.login ?? '', createdAt: one.created_at ?? '', body: one.body ?? '' })

      return {
        text: markdownOf(number, {
          ...said(told), title: told.title ?? '', url: told.html_url ?? '', labels: (told.labels ?? []).map(label => label.name ?? ''),
          comments: 'error' in comments || !Array.isArray(comments.json) ? undefined : (comments.json as Said[]).map(said),
        }),
      }
    },
    browse: number => call('tea', 'open', ...at, number === undefined ? 'issues' : String(number)),
    comment: async (number, body) => done(await call('tea', 'comment', ...at, String(number), `--description=${body}`)),
    close: async number => done(await call('tea', 'issues', 'close', ...at, String(number))),
    create: async (title, body, labels = []) => {
      const ran = await call('tea', 'issues', 'create', ...at, `--title=${title}`, `--description=${body}`, ...(labels.length > 0 ? [`--labels=${labels.join(',')}`] : []))

      // Por autor e data: a busca por texto espera o indexador, que atrasa no Forgejo.
      return afterCreate(ran, title, fail(ran), host.clock.now, async () => {
        const me = await api('/user')
        const user = 'error' in me ? '' : ((me.json as { login?: string } | undefined)?.login ?? '')
        const since = new Date(host.clock.now() - 10 * 60_000).toISOString().replace(/\.\d{3}Z$/, 'Z')
        const found = user === '' ? [] : await pages(`state=open&type=issues&created_by=${encodeURIComponent(user)}&since=${since}`, 50)

        return 'error' in found ? [] : found.map(one => ({ number: one.number ?? 0, title: one.title ?? '', createdAt: one.created_at ?? '' }))
      })
    },
    // O Gitea aceita dois rótulos com o mesmo nome: só a conferência de antes o mantém único.
    ensureLabel: async label => {
      if (await hasLabel(label.name)) return ''
      const made = await call('tea', 'labels', 'create', ...at, `--name=${label.name}`, `--color=#${label.color}`, `--description=${label.description}`)
      if (made.exitCode === 0) return ''
      if (!isMissingCommand(made)) return (await hasLabel(label.name)) ? '' : fail(made)
      const byApi = await call(
        'tea', 'api', '-l', forge.login, '-i', '-X', 'POST', `${base}/labels`, '-f', `name=${label.name}`, '-f', `color=#${label.color}`, '-f', `description=${label.description}`,
      )
      if (isGood(byApi)) return ''

      return isMissingCommand(byApi) ? `o tea instalado não cria rótulos: crie o rótulo ${label.name} na página do repositório` : fail(byApi)
    },
  }
}
