// forge/gitlab.ts: as issues do GitLab, na nuvem ou próprio, pelo `glab`. O projeto vai como
// `-R <host>/<caminho>`, que já escolhe o host; o número é o `iid`.
import type { Ran } from '../exec.ts'
import type { Host } from '../host.ts'
import { MAX_ISSUES, MAX_LABELLED, afterCreate, caller, cleanLine, errorOf, labelledOf, listIn, listedOf, markdownOf, objectIn, repoFailure, sameLabel } from './common.ts'
import type { Failed, Forge, IssueOps } from './types.ts'

/** O máximo que uma página do GitLab traz. */
export const GITLAB_PAGE = 100

type Note = { author?: { username?: string }; created_at?: string; body?: string; system?: boolean }
type Got = { iid?: number; title?: string; description?: string | null; labels?: string[]; updated_at?: string; created_at?: string; web_url?: string; state?: string }

export const gitlabIssues = (host: Host, cwd: string, forge: Forge): IssueOps => {
  const call = caller(host, cwd)
  const at = ['-R', `${forge.host}/${forge.repo}`]
  const fail = (ran: Ran): string => errorOf(ran, 'glab')
  const done = (ran: Ran): string => (ran.exitCode === 0 ? '' : fail(ran))
  const pages = async (args: readonly string[], max: number): Promise<Got[] | Failed> => {
    const all: Got[] = []

    for (let page = 1; all.length < max; page++) {
      const ran = await call('glab', 'issue', 'list', ...at, '-O', 'json', ...args, '--per-page', String(GITLAB_PAGE), '--page', String(page))
      const listed = listIn<Got>(ran)
      if (listed === undefined) return { error: ran.exitCode === 0 ? 'glab issue list: resposta inesperada' : fail(ran) }
      all.push(...listed)
      if (listed.length < GITLAB_PAGE) break
    }

    return all.slice(0, max)
  }
  const view = (number: number) => call('glab', 'issue', 'view', String(number), ...at, '-F', 'json')
  const hasLabel = async (name: string): Promise<boolean> => {
    for (let page = 1; page <= 10; page++) {
      const listed = listIn<{ name?: string }>(await call('glab', 'label', 'list', ...at, '-F', 'json', '--per-page', String(GITLAB_PAGE), '--page', String(page)))
      if (listed?.some(one => sameLabel(one.name ?? '', name)) === true) return true
      if (listed === undefined || listed.length < GITLAB_PAGE) return false
    }

    return false
  }

  return {
    repo: async () => {
      const ran = await call('glab', 'repo', 'view', ...at, '-F', 'json')
      const told = objectIn<{ path_with_namespace?: string; issues_enabled?: boolean }>(ran)
      const repo = told?.path_with_namespace ?? ''
      if (repo !== '') return { failure: told?.issues_enabled === false ? 'disabled' : '', error: '', repo }
      const isOut = /\b401\b|unauthorized|glab auth login|not authenticated|no token/i.test(`${ran.stderr}\n${ran.stdout}`)

      return repoFailure(ran, 'glab', isOut, ran.exitCode === 0 ? 'glab repo view: resposta inesperada' : undefined)
    },
    list: async () => {
      const got = await pages(['--order', 'created_at', '--sort', 'desc'], MAX_ISSUES + 1)

      return 'error' in got
        ? got
        : listedOf(got.map(one => ({
            number: one.iid ?? 0, title: one.title ?? '', labels: (one.labels ?? []).filter(label => typeof label === 'string'), updatedAt: one.updated_at ?? '', url: one.web_url ?? '',
          })))
    },
    labelled: async label => {
      const got = await pages(['--label', label, '--all'], MAX_LABELLED + 1)

      return 'error' in got ? got : labelledOf(got.map(one => ({ number: one.iid ?? 0, isOpen: one.state === 'opened', body: one.description ?? '' })))
    },
    view: async number => {
      const ran = await view(number)
      const told = objectIn<Got>(ran)
      if (told?.iid === undefined) return { number, title: '', state: /\b404\b/.test(`${ran.stderr}\n${ran.stdout}`) ? 'missing' : 'unknown', url: '' }

      return { number, title: cleanLine(told.title ?? ''), state: told.state === 'opened' ? 'open' : 'closed', url: told.web_url ?? '' }
    },
    body: async number => {
      const ran = await view(number)
      const told = objectIn<Got>(ran)

      return told?.iid === undefined ? { error: fail(ran) } : { text: told.description ?? '' }
    },
    read: async number => {
      const ran = await call('glab', 'issue', 'view', String(number), ...at, '-F', 'json', '--comments', '--per-page', String(GITLAB_PAGE))
      const told = objectIn<Got & Pick<Note, 'author'> & { Notes?: Note[] | null }>(ran)
      if (told?.iid === undefined) return { error: fail(ran) }
      const by = (one: Pick<Note, 'author' | 'created_at'>) => ({ author: one.author?.username ?? '', createdAt: one.created_at ?? '' })

      return {
        text: markdownOf(number, {
          ...by(told), title: told.title ?? '', body: told.description ?? '', url: told.web_url ?? '', labels: (told.labels ?? []).filter(label => typeof label === 'string'),
          // As notas que o próprio GitLab escreve (rótulo posto, issue fechada) não são comentários.
          comments: (told.Notes ?? []).filter(note => note.system !== true).map(note => ({ ...by(note), body: note.body ?? '' })).sort((one, other) => one.createdAt.localeCompare(other.createdAt)),
        }),
      }
    },
    // O glab não abre a lista de issues: sem número, abre o projeto.
    browse: number => (number === undefined ? call('glab', 'repo', 'view', ...at, '--web') : call('glab', 'issue', 'view', String(number), ...at, '--web')),
    comment: async (number, body) => done(await call('glab', 'issue', 'note', String(number), ...at, `--message=${body}`)),
    close: async number => done(await call('glab', 'issue', 'close', String(number), ...at)),
    create: async (title, body, labels = []) => {
      const ran = await call('glab', 'issue', 'create', ...at, `--title=${title}`, `--description=${body}`, ...labels.map(label => `--label=${label}`), '--yes')

      return afterCreate(ran, title, fail(ran), host.clock.now, async () => {
        const user = objectIn<{ username?: string }>(await call('glab', 'api', '--hostname', forge.host, 'user'))?.username ?? ''
        const found = user === '' ? [] : await pages(['--author', user, '--created-after', '-10m'], 50)

        return 'error' in found ? [] : found.map(one => ({ number: one.iid ?? 0, title: one.title ?? '', createdAt: one.created_at ?? '' }))
      })
    },
    ensureLabel: async label => {
      if (await hasLabel(label.name)) return ''
      const made = await call('glab', 'label', 'create', ...at, `--name=${label.name}`, `--color=#${label.color}`, `--description=${label.description}`)

      // 409: outra pessoa o criou enquanto isso.
      return made.exitCode === 0 || /\b409\b|already exists/i.test(`${made.stderr}\n${made.stdout}`) || (await hasLabel(label.name)) ? '' : fail(made)
    },
  }
}
