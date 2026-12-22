// forge/github.ts: as issues do GitHub, pelo `gh` da pessoa e o login dele.
import type { Host } from '../host.ts'
import { sessionDir } from '../activity.ts'
import { MAX_ISSUES, MAX_LABELLED, afterCreate, caller, cleanLine, errorOf, labelledOf, listIn, listedOf, markdownOf, objectIn, repoFailure, sameLabel } from './common.ts'
import type { Forge, IssueOps } from './types.ts'

type Got = { number?: number; title?: string; labels?: { name?: string }[]; updatedAt?: string; url?: string; createdAt?: string }

let files = 0

export const githubIssues = (host: Host, cwd: string, forge: Forge): IssueOps => {
  const call = caller(host, cwd)
  const at = ['-R', forge.repo]
  /** O texto vai por um arquivo passageiro: nem o shell nem a lista de processos o veem. */
  const withBody = async <T>(body: string, run: (path: string) => Promise<T>): Promise<T> => {
    const path = `${sessionDir(host, host.session.id())}/issue-${host.clock.now()}-${++files}.md`
    await host.fs.write(path, body)
    try {
      return await run(path)
    } finally {
      await host.fs.remove(path).catch(() => undefined)
    }
  }
  const hasLabel = async (name: string): Promise<boolean> =>
    listIn<{ name?: string }>(await call('gh', 'label', 'list', ...at, '--search', name, '--json', 'name', '--limit', '100'))?.some(one => sameLabel(one.name ?? '', name)) === true

  return {
    repo: async () => {
      const ran = await call('gh', 'repo', 'view', forge.repo, '--json', 'nameWithOwner,hasIssuesEnabled,url')
      const told = objectIn<{ nameWithOwner?: string; hasIssuesEnabled?: boolean }>(ran)
      const repo = told?.nameWithOwner ?? ''
      if (repo !== '') return { failure: told?.hasIssuesEnabled === false ? 'disabled' : '', error: '', repo }

      return repoFailure(ran, 'gh', /gh auth login/i.test(`${ran.stderr}\n${ran.stdout}`), ran.exitCode === 0 ? 'gh repo view: resposta inesperada' : undefined)
    },
    // O gh as devolve das criadas por último para as mais antigas.
    list: async () => {
      const ran = await call('gh', 'issue', 'list', ...at, '--state', 'open', '--limit', String(MAX_ISSUES + 1), '--json', 'number,title,labels,updatedAt,url')
      const listed = listIn<Got>(ran)
      if (listed === undefined) return { error: ran.exitCode === 0 ? 'gh issue list: resposta inesperada' : errorOf(ran, 'gh') }

      return listedOf(listed.map(one => ({
        number: one.number ?? 0, title: one.title ?? '', labels: (one.labels ?? []).map(label => label.name ?? ''), updatedAt: one.updatedAt ?? '', url: one.url ?? '',
      })))
    },
    labelled: async label => {
      const ran = await call('gh', 'issue', 'list', ...at, '--label', label, '--state', 'all', '--limit', String(MAX_LABELLED + 1), '--json', 'number,state,body')
      const listed = listIn<{ number?: number; state?: string; body?: string }>(ran)
      if (listed === undefined) return { error: ran.exitCode === 0 ? 'gh issue list: resposta inesperada' : errorOf(ran, 'gh') }

      return labelledOf(listed.map(one => ({ number: one.number ?? 0, isOpen: one.state === 'OPEN', body: one.body ?? '' })))
    },
    view: async number => {
      const ran = await call('gh', 'issue', 'view', String(number), ...at, '--json', 'number,title,state,url')
      const told = objectIn<{ title?: string; state?: string; url?: string }>(ran)
      if (told === undefined) return { number, title: '', state: /could not resolve to an issue/i.test(ran.stderr) ? 'missing' : 'unknown', url: '' }

      return { number, title: cleanLine(told.title ?? ''), state: told.state === 'OPEN' ? 'open' : 'closed', url: told.url ?? '' }
    },
    body: async number => {
      const ran = await call('gh', 'issue', 'view', String(number), ...at, '--json', 'body')
      const told = objectIn<{ body?: string }>(ran)

      return told === undefined ? { error: errorOf(ran, 'gh') } : { text: told.body ?? '' }
    },
    read: async number => {
      const ran = await call('gh', 'issue', 'view', String(number), ...at, '--json', 'title,body,url,author,createdAt,labels,comments')
      type Said = { author?: { login?: string } | null; createdAt?: string; body?: string }
      const told = objectIn<Said & { title?: string; url?: string; labels?: { name?: string }[]; comments?: Said[] }>(ran)
      if (told === undefined) return { error: errorOf(ran, 'gh') }
      const said = (one: Said) => ({ author: one.author?.login ?? '', createdAt: one.createdAt ?? '', body: one.body ?? '' })

      return {
        text: markdownOf(number, {
          ...said(told), title: told.title ?? '', url: told.url ?? '', labels: (told.labels ?? []).map(label => label.name ?? ''), comments: (told.comments ?? []).map(said),
        }),
      }
    },
    browse: number => (number === undefined ? call('gh', 'issue', 'list', ...at, '--web') : call('gh', 'issue', 'view', String(number), ...at, '--web')),
    comment: (number, body) =>
      withBody(body, async path => {
        const ran = await call('gh', 'issue', 'comment', String(number), ...at, `--body-file=${path}`)

        return ran.exitCode === 0 ? '' : errorOf(ran, 'gh')
      }),
    close: async number => {
      const ran = await call('gh', 'issue', 'close', String(number), ...at)

      return ran.exitCode === 0 ? '' : errorOf(ran, 'gh')
    },
    create: (title, body, labels = []) =>
      withBody(body, async path => {
        const ran = await call('gh', 'issue', 'create', ...at, `--title=${title}`, `--body-file=${path}`, ...labels.map(label => `--label=${label}`))

        // Sem --search: o índice de busca do GitHub demora a ver uma issue nova.
        return afterCreate(ran, title, errorOf(ran, 'gh'), host.clock.now, async () =>
          (listIn<Got>(await call('gh', 'issue', 'list', ...at, '--author', '@me', '--state', 'open', '--limit', '50', '--json', 'number,title,createdAt')) ?? [])
            .map(one => ({ number: one.number ?? 0, title: one.title ?? '', createdAt: one.createdAt ?? '' })),
        )
      }),
    ensureLabel: async label => {
      if (await hasLabel(label.name)) return ''
      const made = await call('gh', 'label', 'create', label.name, ...at, '--color', label.color, '--description', label.description)

      return made.exitCode === 0 || (await hasLabel(label.name)) ? '' : errorOf(made, 'gh')
    },
  }
}
