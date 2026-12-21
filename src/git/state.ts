// git/state.ts: o estado do repositório e as ações de stage, commit, sincronização, stash e operações.
import { createMemo, createSignal } from 'solid-js'
import { createStore, reconcile } from 'solid-js/store'

import { conflictAsk, reviewAsk } from '../agent.ts'
import type { Agent } from '../agent.ts'
import type { Action, Core } from '../core.ts'
import type { Ran } from '../exec.ts'
import * as ops from '../git.ts'
import type { OpenHelix } from '../helix.ts'
import { ICON } from '../icons.ts'
import type { MenuItem } from '../pane/ui.ts'
import { basename, firstLine, join } from '../paths.ts'
import { EMPTY_REPO, readRepoState } from '../repo.ts'
import type { Change, Repo } from '../types.ts'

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

export type Work = ReturnType<typeof createWork>

/** `about` diz a change em andamento, para a mensagem gerada a citar. */
export const createWork = (core: Core, repo: Repo, agent: Agent, helix: OpenHelix, about: () => string) => {
  const { host, ui, busy, fail, notify } = core
  const git = (): ops.Git => ops.gitIn(host, repo.root)
  const say = (icon: string, text: string) => notify(`${icon} ${text}`, 'success')
  const refuse = (text: string) => notify(`${ICON.warn} ${text}`, 'warning')
  const staged = () => repo.changes.filter(change => !ops.isConflict(change) && ops.isStaged(change))
  const unstaged = () => repo.changes.filter(change => !ops.isConflict(change) && ops.isUnstaged(change))
  const conflicts = () => repo.changes.filter(ops.isConflict)

  const under = (prefix: string): string | undefined =>
    ui.state.tab === 'git' && ui.cursor().startsWith(prefix) ? ui.cursor().slice(prefix.length) : undefined
  /** O arquivo da linha do cursor, em qualquer das listas. */
  const file = createMemo(() => ['staged:', 'tree:', 'c-edit:', 'c-ours:', 'c-theirs:', 'c-done:', 'c-agent:'].map(under).find(path => path !== undefined))

  /** Verdadeiro, com o aviso, quando a operação falhou ou parou em conflitos. */
  const stopped = async (what: string, ran: Ran): Promise<boolean> => {
    if (ran.exitCode === 0) return false
    if ((await ops.readOperation(git(), host.fs.exists, repo.root)) === '') return fail(what, ran)
    refuse(`${what} parou em conflitos: resolva na aba Git`)

    return true
  }

  const write = async (): Promise<string> => {
    const { stat, diff } = await ops.readStaged(git())
    const text = ops.cleanMessage(await host.generateText(`${ops.SYSTEM}\n\n${ops.buildPrompt(stat, diff, about())}`))
    if (text === '') refuse('o modelo não devolveu uma mensagem: digite com i')

    return text
  }
  const [saved, setSaved] = createSignal('')
  /** A mensagem: a do campo aberto, mesmo sem confirmar, ou a confirmada. */
  const message = () => (ui.field()?.id === 'message' ? ui.drafts.get('message') : undefined) ?? saved()
  const setMessage = (text: string) => {
    if (ui.field()?.id === 'message') ui.closeField()
    setSaved(text)
  }
  const generate = () => {
    if (staged().length === 0) return refuse('nada em stage para descrever: marque arquivos com l ou a')

    return busy('gerando mensagem…', async () => {
      const text = await write()
      if (text === '') return
      setMessage(text)
      say(ICON.magic, 'mensagem gerada: revise e faça o commit com c')
    })
  }
  const commit = () => {
    if (staged().length === 0) return refuse('nada em stage: marque os arquivos com l ou a')
    const text = message().trim()

    return text === ''
      ? generate()
      : busy('commit…', async () => {
          if (fail('commit', await ops.commit(git(), text))) return
          setMessage('')
          say(ICON.commit, firstLine(text))
        })
  }
  const editMessage = () =>
    ui.openField(
      { id: 'message', at: 'message', label: 'mensagem do commit', placeholder: 'feat(escopo): resumo', rows: 4, submit: text => setSaved(text.trim()) },
      message(),
    )

  const stash = () => {
    if (repo.changes.length > 0) {
      return busy('guardando no stash…', async () => {
        if (!fail('stash', await ops.stashPush(git()))) say(ICON.stash, 'alterações guardadas no stash')
      })
    }

    return repo.stashes > 0 ? pop() : refuse('nada para guardar nem restaurar')
  }
  const pop = (ref?: string) =>
    busy('restaurando o stash…', async () => {
      if (!(await stopped('stash pop', await ops.stashPop(git(), ref)))) say(ICON.pop, 'stash restaurado')
    })
  const stashes = async () => {
    const items = (await ops.listStashes(git())).flatMap(({ ref, message: told }): MenuItem[] => [
      { key: `menu:pop:${ref}`, label: `${ref} restaurar`, hint: told, run: () => pop(ref) },
      {
        key: `menu:apply:${ref}`,
        label: `${ref} aplicar e manter`,
        run: () =>
          busy(`aplicando ${ref}…`, async () => {
            if (!(await stopped('stash apply', await ops.stashApply(git(), ref)))) say(ICON.pop, `${ref} aplicado`)
          }),
      },
      {
        key: `menu:drop:${ref}`,
        label: `${ref} apagar`,
        tone: 'bad',
        confirm: 'apagar',
        run: () =>
          busy(`apagando ${ref}…`, async () => {
            if (!fail('stash drop', await ops.stashDrop(git(), ref))) say(ICON.trash, `${ref} apagado`)
          }),
      },
    ])
    ui.openMenu({ at: 'stash-list', title: 'stashes', items })
  }

  const discard = () => {
    const change = repo.changes.find(one => one.path === under('tree:'))
    if (change === undefined || !ui.confirmed(`discard:${change.path}`)) return undefined

    return busy(`descartando ${basename(change.path)}…`, async () => {
      if (!fail('descartar', await ops.discardChange(git(), change))) say(ICON.trash, `${change.path} descartado`)
    })
  }

  const proceed = () => {
    if (conflicts().length > 0) return refuse(`ainda há ${conflicts().length} arquivo(s) em conflito`)
    const { operation } = repo

    return busy(`continuando ${operation}…`, async () => {
      if (!(await stopped(operation, await ops.proceed(git(), operation)))) say(ICON.check, `${operation} concluído`)
    })
  }
  const skip = () =>
    busy('pulando o commit…', async () => {
      if (!(await stopped(`${repo.operation} --skip`, await ops.skip(git(), repo.operation)))) say(ICON.skip, 'commit pulado')
    })
  const abort = () => {
    const { operation } = repo
    if (!ui.confirmed('abort')) return undefined

    return busy(`abortando ${operation}…`, async () => {
      if (!fail(`${operation} --abort`, await ops.abort(git(), operation))) say(ICON.stop, `${operation} abortado`)
    })
  }
  const keep = (change: Change, side: 'ours' | 'theirs') => {
    if (!ui.confirmed(`${side}:${change.path}`)) return undefined

    return busy(side === 'ours' ? 'mantendo o nosso lado…' : 'mantendo o lado deles…', async () => {
      const kept = await ops.keepSide(git(), change, side)
      fail(`git ${kept.step}`, kept.ran)
    })
  }
  const resolved = (change: Change) =>
    busy('marcando como resolvido…', async () => {
      // Um arquivo removido não tem marcadores para procurar.
      const text = await host.fs.read(join(repo.root, change.path)).catch(() => '')

      if (ops.hasConflictMarkers(text)) refuse(`${basename(change.path)} ainda tem marcadores de conflito`)
      else fail('git add', await ops.markResolved(git(), change.path))
    })

  const simple = (line: string, what: string, act: () => Promise<Ran>, done = '') => () =>
    busy(line, async () => {
      if (!fail(what, await act()) && done !== '') say(ICON.check, done)
    })

  const ask = (path: string) =>
    agent.ask(conflicts().some(one => one.path === path) ? conflictAsk(path, repo.operation) : reviewAsk(path))

  const isReady = () => repo.isRepo
  const sync = {
    stageAll: simple('stage…', 'git add', () => ops.stageAll(git())),
    unstageAll: simple('unstage…', 'git restore', () => ops.unstageAll(git())),
    push: simple('push…', 'push', () => ops.push(git(), repo), 'push feito'),
    fetch: simple('fetch…', 'fetch', () => ops.fetchAll(git()), 'fetch feito'),
    pull: () =>
      repo.hasUpstream
        ? busy('pull…', async () => {
            if (!(await stopped('pull', await ops.pull(git())))) say(ICON.pull, `pull de ${repo.branch} feito`)
          })
        : refuse(`${repo.branch} ainda não tem upstream: faça push primeiro`),
  }

  return {
    git,
    staged,
    unstaged,
    conflicts,
    under,
    file,
    message,
    stopped,
    say,
    refuse,
    ...sync,
    stage: (path: string) => simple('stage…', 'git add', () => ops.stage(git(), path))(),
    unstage: (path: string) => simple('unstage…', 'git restore', () => ops.unstage(git(), path))(),
    editMessage,
    generate,
    commit,
    stash,
    pop,
    stashes,
    proceed,
    skip,
    abort,
    keep,
    resolved,
    ask,
    actions: {
      discard: { when: () => under('tree:') !== undefined, run: discard, label: () => ui.ask(`discard:${under('tree:')}`, 'descartar') },
      continue: { when: () => repo.operation !== '', run: proceed },
      commit: { when: isReady, run: commit },
      message: { when: isReady, run: editMessage },
      generate: { when: isReady, run: generate },
      'stage-all': { when: isReady, run: sync.stageAll },
      'unstage-all': { when: isReady, run: sync.unstageAll },
      push: { when: isReady, run: sync.push },
      fetch: { when: isReady, run: sync.fetch },
      pull: { when: isReady, run: sync.pull },
      stash: { when: isReady, run: stash },
      helix: { when: () => file() !== undefined, run: () => helix(repo.root, file() ?? '') },
      agent: {
        when: () => file() !== undefined,
        run: () => ask(file() ?? ''),
      },
    } satisfies Record<string, Action>,
  }
}
