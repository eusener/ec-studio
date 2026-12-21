// git/status.ts: stage, mensagem, commit, sincronização, descarte, histórico e blame.
import { conflictAsk, reviewAsk } from '../agent.ts'
import type { Agent } from '../agent.ts'
import { sessionDir } from '../activity.ts'
import type { DrawContext } from '../core.ts'
import { markOf } from '../diff/view.ts'
import type { Ran } from '../exec.ts'
import type { OpenHelix } from '../helix.ts'
import { ICON } from '../icons.ts'
import { BLANK, bold, button, buttonRows, cell, paragraph, seg, textLine, title } from '../pane/lines.ts'
import type { Line } from '../pane/lines.ts'
import { fieldLines } from '../pane/ui.ts'
import { basename, firstLine, join } from '../paths.ts'
import type { Change } from '../types.ts'
import * as ops from './commands.ts'
import type { Message } from './message.ts'
import { DETACHED } from './parts.ts'
import type { Parts } from './parts.ts'

/** As linhas de um arquivo: fora e dentro do stage, e os botões de um conflito. */
const FILE_ROWS = ['staged:', 'tree:', 'c-edit:', 'c-ours:', 'c-theirs:', 'c-done:', 'c-agent:']

export type Status = ReturnType<typeof createStatus>

export const createStatus = (parts: Parts, message: Message, agent: Agent, helix: OpenHelix) => {
  const { core, repo, git, say, refuse, stopped, conflicts, under, around } = parts
  const { host, ui, busy, fail } = core
  const staged = () => repo.changes.filter(change => !ops.isConflict(change) && ops.isStaged(change))
  const unstaged = () => repo.changes.filter(change => !ops.isConflict(change) && ops.isUnstaged(change))
  const at = (read: (prefix: string) => string | undefined) => FILE_ROWS.map(read).find(path => path !== undefined)

  const simple = (line: string, what: string, act: () => Promise<Ran>, done = '') =>
    busy(line, async () => {
      if (!fail(what, await act()) && done !== '') say(ICON.check, done)
    })

  const commit = (): unknown => {
    const words = message.text().trim()
    const isMerge = repo.operation === 'merge'
    if (isMerge && conflicts().length > 0) return refuse(`ainda há ${conflicts().length} arquivo(s) em conflito`)
    if (!isMerge && staged().length === 0) return refuse('nada em stage: marque os arquivos com l ou a')
    if (words === '') return message.generate()

    return busy('commit…', async () => {
      if (await stopped('commit', await ops.commit(git(), words))) return
      message.set('')
      say(ICON.commit, firstLine(words))
    })
  }

  const target = () => unstaged().find(change => change.path === under('tree:'))
  const verb = (change: Change | undefined) => (change !== undefined && ops.isNewFile(change) ? 'apagar' : 'descartar')
  const discard = () => {
    const change = target()
    if (change === undefined || !ui.confirmed(`discard:${change.path}`)) return undefined

    return busy(`${verb(change)} ${basename(change.path)}…`, async () => {
      if (fail(verb(change), await ops.discardChange(git(), change))) return
      if (!ops.isNewFile(change)) say(ICON.trash, `${change.path} voltou ao índice`)
      // O `git clean` sai com 0 também quando deixa o que não é dele, como outro repositório.
      else if (await host.fs.exists(join(repo.root, change.path))) refuse(`o git não apagou ${change.path}`)
      else say(ICON.trash, `${change.path} apagado`)
    })
  }

  const look = (which: 'history' | 'blame', path: string) =>
    busy(which === 'history' ? 'lendo o histórico…' : 'lendo o blame…', async () => {
      const got = which === 'history' ? await ops.fileHistory(git(), path) : await ops.fileBlame(git(), path)
      if (got.kind === 'no-commits') return refuse(`${basename(path)} ainda não tem commits`)
      if (got.kind === 'failed') return void fail(which === 'history' ? 'log' : 'blame', got.ran)
      const dir = `${sessionDir(host, host.session.id())}/git`
      const name = `${ops.lookSlug(path)}${which === 'history' ? '.history.diff' : '.blame.txt'}`
      await host.fs.write(`${dir}/${name}`, got.text)
      await helix(dir, name)
    })
  const fileMenu = () => {
    const path = under('staged:') ?? under('tree:') ?? ''
    ui.openMenu({
      at: ui.cursor(),
      title: basename(path),
      items: [
        { key: 'menu:history', label: 'histórico', hint: 'os últimos 50 commits do arquivo', run: () => look('history', path) },
        { key: 'menu:blame', label: 'blame', hint: 'quem mudou cada linha', run: () => look('blame', path) },
      ],
    })
  }

  const push = (): unknown => {
    if (repo.branch === DETACHED) return refuse('HEAD solto: crie um branch com n antes do push')
    const remote = ops.defaultRemote(repo)
    if (!repo.hasUpstream && remote === '') return refuse('não há remoto definido: nada foi enviado')

    return simple('push…', 'push', () => ops.push(git(), { ...repo, remote }), `push de ${repo.branch} feito`)
  }
  const pull = (): unknown =>
    repo.hasUpstream
      ? busy('pull…', async () => {
          if (!(await stopped('pull', await ops.pull(git())))) say(ICON.pull, `pull de ${repo.branch} feito`)
        })
      : refuse(`${repo.branch} ainda não tem upstream: faça push primeiro`)

  return {
    staged,
    unstaged,
    commit,
    push,
    pull,
    discard,
    verb,
    target,
    fileMenu,
    /** O arquivo da linha do cursor, em qualquer das listas. */
    file: () => at(under),
    /** O mesmo, também com o menu do arquivo aberto. */
    shown: () => at(around),
    isPlainFile: () => (under('staged:') ?? under('tree:')) !== undefined,
    editMessage: () => message.edit(commit),
    fetch: () => simple('fetch…', 'fetch', () => ops.fetchAll(git()), 'fetch feito'),
    stage: (path: string) => simple('stage…', 'git add', () => ops.stage(git(), path)),
    unstage: (path: string) => simple('unstage…', 'git restore', () => ops.unstage(git(), path)),
    stageAll: () => simple('stage…', 'git add', () => ops.stageAll(git())),
    unstageAll: () => simple('unstage…', 'git restore', () => ops.unstageAll(git())),
    askAgent: (path: string) => agent.ask(conflicts().some(one => one.path === path) ? conflictAsk(path, repo.operation) : reviewAsk(path)),
  }
}

export const statusLines = (parts: Parts, status: Status, message: Message, on: DrawContext): Line[] => {
  const { ui } = parts.core
  const staged = status.staged()
  const unstaged = status.unstaged()
  const row = (change: Change, key: string, mark: string, press: () => unknown): Line => {
    const armed = `discard:${change.path}`

    return {
      cells: [{ key, press, segs: [bold(`${mark} `, markOf(change).tone), seg(change.path)], flex: 'path' }],
      right: key.startsWith('tree:') && ui.state.armed === armed ? [cell(seg(ui.ask(armed, '', status.verb(change)), 'warn'))] : [],
    }
  }
  const field = ui.field()
  const words = message.text()

  return [
    title(ICON.check, 'Em stage', 'ok', String(staged.length), staged.length > 0 ? 'ok' : 'dim'),
    ...(staged.length === 0 ? [textLine('  nada em stage; l num arquivo marca, a marca tudo', 'dim')] : []),
    ...staged.map(change => row(change, `staged:${change.path}`, change.x, () => status.unstage(change.path))),
    title(ICON.dot, 'Alterações', 'warn', String(unstaged.length), unstaged.length > 0 ? 'warn' : 'dim'),
    ...(unstaged.length === 0 ? [textLine('  árvore limpa', 'dim')] : []),
    ...unstaged.map(change => row(change, `tree:${change.path}`, change.y, () => status.stage(change.path))),
    ...buttonRows(
      [button('stage-all', 'marcar tudo (a)', 'ok', status.stageAll), button('unstage-all', 'desmarcar tudo (u)', 'note', status.unstageAll)],
      on.width,
    ),
    BLANK,
    ...(field?.id === 'message'
      ? fieldLines(ui, field)
      : [
          {
            cells: [
              {
                key: 'message', press: status.editMessage, flex: 'end' as const,
                segs: [words === '' ? seg('mensagem do commit (i)', 'dim') : seg(words.split('\n')[0] ?? '')],
              },
            ],
          },
          ...words.split('\n').slice(1).flatMap(line => paragraph(line, on.width, 'fg', '  ')),
        ]),
  ]
}
