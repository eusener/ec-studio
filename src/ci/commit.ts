// ci/commit.ts: o commit cujo CI se lê: o último da branch atual que já está no remoto. Tudo aqui é
// git local, sem consultar o provedor.
import type { Git } from '../git/commands.ts'

export type CommitRead =
  /** `ref` é o nome da branch no remoto, vazio com o HEAD solto; `unpushed`, os commits que só existem aqui. */
  | { kind: 'ok'; sha: string; branch: string; ref: string; unpushed: number }
  | { kind: 'no-commits' }
  | { kind: 'no-upstream'; branch: string }
  | { kind: 'unrelated'; branch: string }

export const shaOf = (commit: CommitRead | undefined): string => (commit?.kind === 'ok' ? commit.sha : '')

export const readCommitRead = async (git: Git): Promise<CommitRead> => {
  const out = async (...args: string[]): Promise<string> => {
    const ran = await git(args)

    return ran.exitCode === 0 ? ran.stdout.trim() : ''
  }
  const head = await out('rev-parse', '--verify', '-q', 'HEAD^{commit}')
  if (head === '') return { kind: 'no-commits' }
  const branch = await out('symbolic-ref', '-q', '--short', 'HEAD')
  if (branch === '') return { kind: 'ok', sha: head, branch, ref: '', unpushed: 0 }
  const upstream = await out('rev-parse', '--verify', '-q', '@{upstream}^{commit}')
  if (upstream === '') return { kind: 'no-upstream', branch }
  const [sha, count, remote] = await Promise.all([
    out('merge-base', 'HEAD', '@{upstream}'),
    out('rev-list', '--count', '@{upstream}..HEAD'),
    out('for-each-ref', '--format=%(upstream:remoteref)', `refs/heads/${branch}`),
  ])
  if (sha === '') return { kind: 'unrelated', branch }

  return { kind: 'ok', sha, branch, ref: remote.replace(/^refs\/heads\//, '') || branch, unpushed: Number(count) || 0 }
}

/** Um arquivo como o upstream o tem, que é a versão que o provedor roda, e se o daqui é outro. */
export const readAtUpstream = async (git: Git, path: string): Promise<{ text: string; isDifferent: boolean } | undefined> => {
  const shown = await git(['show', `@{upstream}:${path}`])
  if (path === '' || shown.exitCode !== 0) return undefined

  return { text: shown.stdout, isDifferent: (await git(['diff', '--quiet', '@{upstream}', '--', path])).exitCode === 1 }
}
