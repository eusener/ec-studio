// git/parts.ts: o que todas as seções da aba Git usam: o repositório relido, os avisos e o cursor.
import { createStore, reconcile } from 'solid-js/store'

import type { Core } from '../core.ts'
import type { Ran } from '../exec.ts'
import { ICON } from '../icons.ts'
import { paragraph, seg } from '../pane/lines.ts'
import type { Cell, Line } from '../pane/lines.ts'
import { join } from '../paths.ts'
import { EMPTY_REPO, readRepoState } from '../repo.ts'
import type { Repo } from '../types.ts'
import type { ToneName } from '../ui-kit.ts'
import * as ops from './commands.ts'

export const DETACHED = 'HEAD solto'

/** O repositório à mostra, relido a cada atualização. */
export const createRepo = (core: Core) => {
  const [repo, setRepo] = createStore<Repo>(structuredClone(EMPTY_REPO))

  return {
    repo: repo as Repo,
    load: async () => {
      const cwd = core.host.session.cwd()
      const fresh = await readRepoState(core.host, cwd)
      if (cwd === core.host.session.cwd()) setRepo(reconcile(fresh))
    },
  }
}

export type Parts = ReturnType<typeof createParts>

export const createParts = (core: Core, repo: Repo) => {
  const { host, ui, busy, fail, notify } = core
  const git = (): ops.Git => ops.gitIn(host, repo.root)
  const refuse = (text: string): void => notify(`${ICON.warn} ${text}`, 'warning')
  const isHere = () => ui.state.tab === 'git'
  const after = (key: string, prefix: string) => (isHere() && key.startsWith(prefix) ? key.slice(prefix.length) : undefined)

  return {
    core,
    repo,
    git,
    refuse,
    say: (icon: string, text: string): void => notify(`${icon} ${text}`, 'success'),
    conflicts: () => repo.changes.filter(ops.isConflict),
    /** O que vem depois de `prefix` na linha do cursor. */
    under: (prefix: string) => after(ui.cursor(), prefix),
    /** O mesmo, com a linha de onde saiu o menu aberto no lugar da do menu. */
    around: (prefix: string) => after(ui.menu()?.at ?? ui.cursor(), prefix),

    /** Verdadeiro, com o aviso, quando o comando falhou ou parou em conflitos. */
    stopped: async (what: string, ran: Ran): Promise<boolean> => {
      if (ran.exitCode === 0) return false
      const left = await git()(['diff', '--name-only', '--diff-filter=U'])
      if (left.stdout.trim() === '') return fail(what, ran)
      refuse(`${what} parou em conflitos: resolva na aba Git`)

      return true
    },

    /** Faz com a linha de trabalho à mostra; `false` quando a ação recusou ou falhou. */
    attempt: async (line: string, act: () => Promise<boolean>): Promise<boolean> => {
      let isDone = false
      await busy(line, async () => {
        isDone = await act()
      })

      return isDone
    },

    /** Um arquivo da pasta do git, como `rebase-merge/onto`; vazio quando não existe. */
    readGitFile: async (name: string): Promise<string> => {
      const at = (await git()(['rev-parse', '--git-path', name])).stdout.trim()

      return at === '' ? '' : host.fs.read(at.startsWith('/') ? at : join(repo.root, at)).catch(() => '')
    },

    /** O botão de uma ação de dois toques. */
    asking: (key: string, armed: string, label: string, tone: ToneName, press: () => unknown): Cell => ({
      key,
      press,
      segs: [seg(ui.ask(armed, label, label.replace(/ \(.\)$/, '')), ui.state.armed === armed ? 'warn' : tone)],
    }),
    /** A pergunta de uma linha armada, inteira, embaixo dela. */
    question: (armed: string, words: string, width: number): Line[] =>
      ui.state.armed === armed ? paragraph(ui.ask(armed, '', words), width, 'warn', '    ') : [],
  }
}
