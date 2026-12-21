// git/commits.ts: os últimos commits, e o menu de cada um: reverter e emendar.
import { ICON } from '../icons.ts'
import { BLANK, cell, seg, textLine, title } from '../pane/lines.ts'
import type { Line } from '../pane/lines.ts'
import { firstLine } from '../paths.ts'
import type { CommitEntry, Repo } from '../types.ts'
import * as ops from './commands.ts'
import type { Message } from './message.ts'
import { DETACHED } from './parts.ts'
import type { Parts } from './parts.ts'

export type Commits = ReturnType<typeof createCommits>

export const createCommits = (parts: Parts, message: Message) => {
  const { core, repo, git, say, refuse, stopped } = parts
  const { ui, busy, fail } = core
  /** Diz por que não dá; verdadeiro quando não há motivo. */
  const allowed = (why: string): boolean => {
    if (why !== '') refuse(why)

    return why === ''
  }
  const isParked = () => `${repo.operation} em andamento: termine ou aborte antes`

  const revert = (hash: string) =>
    busy(`revertendo ${hash}…`, async () => {
      if (!(await stopped('revert', await ops.revertCommit(git(), hash)))) say(ICON.check, `${hash} revertido num commit novo`)
    })
  const amend = () =>
    busy('emendando…', async () => {
      const words = message.text().trim()
      if (fail('emendar', await ops.amend(git(), words))) return
      if (words !== '') message.set('')
      say(ICON.commit, `último commit emendado${words === '' ? '' : `: ${firstLine(words)}`}`)
    })
  const whyNotAmend = async (): Promise<string> =>
    repo.operation !== '' ? isParked()
    : repo.branch === DETACHED ? 'HEAD solto: não há branch para emendar'
    : message.text().trim() === '' && !repo.changes.some(change => !ops.isConflict(change) && ops.isStaged(change))
      ? 'nada a emendar: nada em stage e o campo da mensagem vazio'
    : (await ops.isHeadPushed(git())) ? 'o commit já foi enviado: está num branch remoto'
    : ''

  return {
    open: ({ hash }: CommitEntry) =>
      ui.openMenu({
        at: `log:${hash}`,
        title: hash,
        items: [
          {
            key: 'menu:revert', label: 'reverter', hint: 'um commit novo que o desfaz', confirm: `reverter ${hash}`, run: () => revert(hash),
            guard: async () => allowed(repo.operation !== '' ? isParked() : (await ops.isMergeCommit(git(), hash)) ? `${hash} é um commit de merge: não dá para reverter por aqui` : ''),
          },
          ...(hash === repo.commits[0]?.hash
            ? [
                {
                  key: 'menu:amend', label: 'emendar', hint: 'junta o que está em stage', run: amend, guard: async () => allowed(await whyNotAmend()),
                  confirm: () => (message.text().trim() === '' ? 'emendar mantendo a mensagem' : 'emendar com a mensagem do campo'),
                },
              ]
            : []),
        ],
      }),
  }
}

/** Os últimos commits, para ler. */
export const commitLines = (commits: readonly CommitEntry[], heading = 'Últimos commits'): Line[] => [
  title(ICON.commit, heading, 'link', String(commits.length)),
  ...(commits.length === 0 ? [textLine('  nenhum commit ainda', 'dim')] : []),
  ...commits.map((one): Line => ({
    cells: [{ segs: [seg(`${one.hash} `, 'link'), seg(one.subject)], flex: 'end' }],
    right: [cell(seg(one.age, 'dim'))],
  })),
]

/** Os mesmos, com `↑` nos que o upstream ainda não tem, e o menu de cada um. */
export const logLines = (repo: Repo, made: Commits): Line[] => [
  BLANK,
  title(ICON.commit, 'Últimos commits', 'link', String(repo.commits.length)),
  ...(repo.commits.length === 0 ? [textLine('  nenhum commit ainda', 'dim')] : []),
  ...repo.commits.map((one): Line => ({
    cells: [
      {
        key: `log:${one.hash}`, press: () => made.open(one), flex: 'end',
        segs: [seg(repo.unpushed.includes(one.hash) ? '↑ ' : '  ', 'warn'), seg(`${one.hash} `, 'link'), seg(one.subject)],
      },
    ],
    right: [cell(seg(one.age, 'dim'))],
  })),
]
