// git/clone.ts: clonar um repositório para uma pasta ao lado do atual.
import { createSignal } from 'solid-js'

import { isMissing } from '../exec.ts'
import { ICON } from '../icons.ts'
import { paragraph } from '../pane/lines.ts'
import type { Line } from '../pane/lines.ts'
import { dirname } from '../paths.ts'
import { homePath } from '../ui-kit.ts'
import * as ops from './commands.ts'
import type { Parts } from './parts.ts'

export type Clone = ReturnType<typeof createClone>

/** `main` diz a pasta da worktree principal. */
export const createClone = ({ core, repo, say, refuse, attempt }: Parts, main: () => string) => {
  const { host, ui, fail } = core
  const { run } = host.process
  const [cloned, setCloned] = createSignal('')
  const base = () => (repo.isRepo ? dirname(main()) || '/' : host.session.cwd())

  const clone = async (typed: string): Promise<boolean> => {
    const target = ops.cloneTarget(typed, base(), !isMissing(await run(['gh', '--version'], base(), 5000)))
    if (target.kind !== 'ok') {
      refuse(target.kind === 'needs-gh' ? 'dono/repo precisa do gh: cole a URL do repositório' : target.why)

      return false
    }
    const shown = homePath(target.dest, host.env('HOME'))
    if (await host.fs.exists(target.dest)) {
      refuse(`${shown} já existe: nada foi clonado`)

      return false
    }
    if (fail('clonar', await run(target.argv, base(), ops.CLONE_MS, await ops.networkEnv(host, base())))) {
      if (await host.fs.exists(target.dest)) refuse(`a pasta ${shown} ficou depois da falha`)

      return false
    }
    setCloned(shown)
    say(ICON.check, `clonado em ${shown}`)

    return true
  }

  return {
    cloned,
    open: () =>
      ui.openField(
        {
          id: 'clone', at: 'clone', label: 'clonar', placeholder: 'URL ou dono/repo',
          submit: text => (text.trim() === '' ? undefined : attempt('clonando…', () => clone(text))),
        },
        '',
      ),
  }
}

export const cloneLines = (made: Clone, width: number): Line[] => (made.cloned() === '' ? [] : paragraph(`clonado em ${made.cloned()}`, width, 'dim', '  '))
