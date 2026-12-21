// spec/view.ts: o que a aba Specs mostra em cada sub-aba.
import type { DrawContext } from '../core.ts'
import { ICON } from '../icons.ts'
import type { Issues } from '../issues/state.ts'
import { draftLines, issueDetail, issuesLines } from '../issues/view.ts'
import { BLANK, bold, button, buttonRows, cell, filterLine, paragraph, seg, textLine, title, warning } from '../pane/lines.ts'
import type { Cell, Line, Seg } from '../pane/lines.ts'
import { fieldLines } from '../pane/ui.ts'
import type { Ui } from '../pane/ui.ts'
import type { Repo, SpecChange, SpecTask } from '../types.ts'
import type { ToneName } from '../ui-kit.ts'
import { markdownLines } from './markdown.ts'
import { buildOrder, fileLabel, forField } from './parse.ts'
import { blockersOf, depState } from './read.ts'
import type { DepState } from './read.ts'
import { MAX_DOC_CHARS, filesOfArtifact } from './state.ts'
import type { Doc, Specs } from './state.ts'

const BAR = 10
export const bar = (done: number, total: number): string => {
  const filled = total === 0 ? 0 : Math.round((done / total) * BAR)

  return `${'█'.repeat(filled)}${'░'.repeat(BAR - filled)}`
}
const artifactTone = (status: string): ToneName =>
  status === 'done' ? 'ok' : status === 'ready' ? 'warn' : status === 'skipped' ? 'dim' : 'bad'
const artifactMark = (status: string): string =>
  status === 'done' ? ICON.check : status === 'ready' ? ICON.open : status === 'skipped' ? '–' : ICON.lock

const DEP_LOOK: Readonly<Record<DepState, readonly [string, ToneName, string]>> = {
  archived: [ICON.check, 'ok', 'arquivada'],
  done: [ICON.check, 'link', 'tarefas prontas'],
  pending: [ICON.lock, 'warn', 'em andamento'],
  missing: [ICON.cross, 'bad', 'não encontrada'],
}

export type SpecParts = { specs: Specs; ui: Ui; repo: Repo; issues: Issues }

const isDone = (change: SpecChange) => change.totalTasks > 0 && change.completedTasks === change.totalTasks

const actionRows = ({ specs, ui, repo, issues }: SpecParts, change: SpecChange, width: number): Line[] => {
  const { actions } = specs
  const asking = (kind: string, label: string, tone: ToneName, press: () => unknown): Cell => {
    const key = `${kind}:${change.name}`

    return button(kind, ui.ask(key, label, label.replace(/ \(.\)$/, '')), ui.state.armed === key ? 'warn' : tone, press)
  }

  return [...draftLines(issues, change.name, width), ...buttonRows(
    [
      asking('apply', 'executar (x)', 'ok', actions.apply.run),
      button('review', 'revisar (v)', 'note', actions.review.run),
      button('validate', 'validar (y)', 'link', actions.validate.run),
      asking('archive', 'arquivar (z)', 'dim', actions.archive.run),
      ...(repo.isRepo ? [button('branch', 'branch (b)', 'git', actions.branch.run)] : []),
      ...(specs.pending().length > 0 ? [button('reconcile', `reconciliar (${specs.pending().length}) (s)`, 'note', actions.reconcile.run)] : []),
      button('new-issue', 'nova issue (a)', 'link', issues.actions['new-issue'].run),
    ],
    width,
  )]
}

const issuesOf = (change: SpecChange): string => change.issues.map(number => `#${number}`).join(' ')

/** Os números que ficaram por gravar no INTENT.md. */
const todoLines = ({ issues }: SpecParts, change: SpecChange, width: number): Line[] =>
  issues.todoOf(change).flatMap(words => paragraph(`${ICON.warn} ${words}`, width, 'warn', '  '))

const LINKED_WORDS = { open: '', closed: ' fechada', missing: ' não encontrada', unknown: '' } as const
/** As issues ligadas, com o que já se leu delas. */
const issueLines = ({ issues }: SpecParts, change: SpecChange, isPreview: boolean): Line[] =>
  change.issues.map((number): Line => {
    const known = issues.known(number)
    const state = known?.state ?? 'unknown'
    const segs = [seg(`${ICON.issue} #${number}${LINKED_WORDS[state]}${known === undefined || known.title === '' ? '' : ` ${known.title}`}`, state === 'closed' || state === 'missing' ? 'dim' : 'link')]

    return { cells: [isPreview ? { segs, flex: 'end' } : { key: `linked:${number}`, press: () => issues.openLinked(number), segs, flex: 'end' }] }
  })

const changeRows = (parts: SpecParts, change: SpecChange, width: number): Line[] => {
  const { specs } = parts
  const running = specs.isRunning(change.name)
  const blocked = blockersOf(change, specs.project).length > 0
  const { review } = change
  const reviewSeg: Seg = !review.exists
    ? seg(`${ICON.review}–`, 'dim')
    : review.open > 0 ? bold(`${ICON.review}${review.open}`, 'note') : seg(`${ICON.review}${ICON.check}`, 'ok')

  return [
    {
      cells: [{ key: `change:${change.name}`, press: () => specs.openChange(change.name), segs: [bold(change.name, running ? 'ok' : 'fg')], flex: 'end' }],
      right: [cell(...(running ? [seg(`${ICON.dot} em execução`, 'ok')] : []), ...(blocked ? [seg(` ${ICON.lock} bloqueada`, 'bad')] : []))],
    },
    {
      cells: [
        {
          segs: [
            ...(change.totalTasks === 0
              ? [seg('  sem tarefas ', 'dim')]
              : [seg(`  ${bar(change.completedTasks, change.totalTasks)}`, isDone(change) ? 'ok' : 'warn'), seg(` ${change.completedTasks}/${change.totalTasks} `, 'dim')]),
            bold('I', change.hasIntent ? 'ok' : 'bad'),
            ...change.artifacts.map(one => bold((one.id[0] ?? '?').toUpperCase(), artifactTone(one.status))),
            seg(' '),
            reviewSeg,
          ],
        },
        ...(change.issues.length === 0 ? [] : [{ segs: [seg(` ${ICON.issue} ${issuesOf(change)}`, 'link')], flex: 'end' as const }]),
      ],
    },
    ...(running && specs.activity().what !== '' ? [textLine(`  ${ICON.bolt} ${specs.activity().what}`, 'ok')] : []),
    ...todoLines(parts, change, width),
  ]
}

const newChange = (specs: Specs): Line => ({ cells: [button('new-change', 'nova change (n)', 'brand', specs.actions.new.run)] })

const changesLines = (parts: SpecParts, on: DrawContext): Line[] => {
  const { specs, ui } = parts
  const change = specs.current()

  return [
    ...filterLine(ui.state.filter, () => ui.set({ filter: '', cursor: '' })),
    ...(specs.all().length === 0
      ? [textLine('  nenhuma change ativa; n propõe uma', 'dim')]
      : specs.shown().length === 0 ? [textLine(`  nada com «${ui.state.filter}»; f troca o filtro`, 'dim')] : []),
    ...specs.shown().flatMap(one => changeRows(parts, one, on.width)),
    BLANK,
    ...(change === undefined ? [] : [textLine(change.name, 'dim'), ...actionRows(parts, change, on.width)]),
    newChange(specs),
  ]
}

/** As tarefas por seção; de uma seção pronta, só o título. */
const taskLines = (tasks: readonly SpecTask[], width: number): Line[] => {
  const sections: { heading: string | undefined; items: SpecTask[] }[] = []

  for (const task of tasks) {
    if (task.isHeading || sections.length === 0) sections.push({ heading: task.isHeading ? task.text : undefined, items: [] })
    if (!task.isHeading) sections.at(-1)?.items.push(task)
  }

  return sections.flatMap(({ heading, items }) => {
    const done = items.filter(item => item.isDone).length
    const isFinished = items.length > 0 && done === items.length

    return [
      ...(heading === undefined ? [] : [{ cells: [{ segs: [bold(`${isFinished ? ICON.check : ICON.dot} ${heading}`, isFinished ? 'ok' : 'fg')], flex: 'end' as const }], right: [cell(seg(`${done}/${items.length}`, 'dim'))] }]),
      ...(isFinished ? [] : items.flatMap(item => paragraph(`${item.isDone ? ICON.check : ICON.open} ${item.text}`, width, item.isDone ? 'dim' : 'fg', '  '))),
    ]
  })
}

const detailLines = (parts: SpecParts, on: DrawContext, isPreview = false): Line[] => {
  const { specs, repo } = parts
  const change = specs.current()
  if (change === undefined) return [textLine('nenhuma change ativa; n propõe uma', 'dim'), newChange(specs)]
  const running = specs.isRunning(change.name)
  const blocked = blockersOf(change, specs.project).length > 0
  const { review } = change
  const branch = `feat/${change.name}`
  const hidden = review.open - review.openQuestions.length
  /** O que o INTENT.md traz fora do formato. */
  const ignored = (key: string, values: readonly string[], form: string): Line[] =>
    values.length === 0 ? [] : paragraph(`${ICON.warn} ignorado em ${key}: ${values.join(', ')} (${form})`, on.width, 'warn')
  /** A linha de um artefato; com arquivo, ela o abre. */
  const artifact = (id: string, ...segs: Seg[]): Line => ({
    cells: [
      filesOfArtifact(change, id).length === 0 || isPreview
        ? { segs: [seg('  '), ...segs], flex: 'end' }
        : { key: `artifact:${id}`, press: () => specs.openArtifact(id), segs, flex: 'end' },
    ],
  })

  return [
    { cells: [{ segs: [bold(`${ICON.changes} ${change.name}`, running ? 'ok' : 'brand')], flex: 'end' }] },
    textLine([change.schema, change.status, running ? specs.activity().what : ''].filter(Boolean).join(' · '), 'dim'),
    ...(change.hasIntent
      ? paragraph(`${ICON.intent} ${change.intent || 'INTENT.md sem objetivo'}`, on.width)
      : paragraph(`${ICON.intent} sem INTENT.md: a skill ec-studio-intent o escreve`, on.width, 'bad')),
    ...(change.dependsOn.length === 0
      ? []
      : paragraph(`${blocked ? ICON.lock : ICON.link} depende de ${change.dependsOn.join(', ')}`, on.width, blocked ? 'bad' : 'link')),
    ...issueLines(parts, change, isPreview),
    ...todoLines(parts, change, on.width),
    ...ignored('issues', change.badIssues, 'só números de issue'),
    ...(change.alerts.length === 0 ? [] : paragraph(`${ICON.alert} alertas ${change.alerts.join(', ')}`, on.width, 'note')),
    ...ignored('alerts', change.badAlerts, 'só dependabot#n, code-scanning#n ou secret-scanning#n'),
    ...(repo.branches.includes(branch) ? [textLine(`${ICON.branch} ${branch}${repo.branch === branch ? ' · atual' : ''}`, 'git')] : []),
    change.totalTasks === 0
      ? textLine('sem tarefas', 'dim')
      : { cells: [cell(seg(bar(change.completedTasks, change.totalTasks), isDone(change) ? 'ok' : 'warn'), seg(` ${change.completedTasks}/${change.totalTasks}`, 'dim'))] },
    ...(isPreview ? [] : actionRows(parts, change, on.width)),
    BLANK,
    title(ICON.file, 'Artefatos', 'note'),
    artifact('intent', seg(`${change.hasIntent ? ICON.check : ICON.cross} intent`, change.hasIntent ? 'ok' : 'bad')),
    ...change.artifacts.map(one =>
      artifact(one.id, seg(`${artifactMark(one.status)} ${one.id}`, artifactTone(one.status)), ...(one.requires.length > 0 ? [seg(` ⇐ ${one.requires.join(', ')}`, 'dim')] : [])),
    ),
    artifact(
      'review',
      review.exists
        ? seg(`${review.open > 0 ? ICON.review : ICON.check} review ${review.answered} respondida(s), ${review.open} aberta(s)`, review.open > 0 ? 'note' : 'ok')
        : seg(`${ICON.open} review pendente`, 'dim'),
    ),
    ...review.openQuestions.flatMap(question => paragraph(`? ${question}`, on.width, 'note', '    ')),
    ...(hidden > 0 ? [textLine(`    … mais ${hidden}`, 'dim')] : []),
    BLANK,
    title(ICON.changes, 'Tarefas', 'note', `${change.completedTasks}/${change.totalTasks}`, isDone(change) ? 'ok' : 'dim'),
    ...(change.tasks.length === 0 ? [textLine('  tasks.md ainda não existe', 'dim')] : taskLines(change.tasks, on.width)),
  ]
}

const docText = (doc: Doc | undefined, width: number): Line[] => {
  if (doc === undefined) return []
  if (doc.text === undefined) return warning(`${doc.file} não existe mais`, '', '', width)
  const isCut = doc.text.length > MAX_DOC_CHARS

  return [
    { cells: [{ segs: [bold(`${ICON.file} ${fileLabel(doc.file)}`, 'brand')], flex: 'end' }] },
    ...(isCut ? paragraph(`${ICON.warn} arquivo incompleto: só os primeiros ${MAX_DOC_CHARS} caracteres; abra no Helix (e) para ver e editar tudo`, width, 'warn') : []),
    ...markdownLines(forField(doc.text.slice(0, MAX_DOC_CHARS)), width),
  ]
}

const editLines = ({ specs, ui }: SpecParts, edit: { file: string; clash: boolean }, width: number): Line[] => {
  const field = ui.field()

  return [
    textLine(fileLabel(edit.file), 'dim'),
    ...(edit.clash ? paragraph(`${ICON.warn} o arquivo mudou no disco enquanto você editava`, width, 'warn') : []),
    ...(field === undefined ? [] : fieldLines(ui, field)),
    ...buttonRows(
      [
        ...(edit.clash ? [button('overwrite', 'sobrescrever', 'bad', specs.overwrite), button('reload', 'recarregar', 'fg', specs.reload)] : []),
        button('edit-cancel', 'cancelar', 'dim', specs.leaveEdit),
      ],
      width,
    ),
  ]
}

const docsLines = (parts: SpecParts, on: DrawContext): Line[] => {
  const { specs } = parts
  const { edit, helix, reconcile } = specs.actions
  const change = specs.current()
  const editing = specs.edit()
  const pending: Line[] = specs.pending().length === 0 ? [] : [{ cells: [button('reconcile', `reconciliar (${specs.pending().length}) (s)`, 'note', reconcile.run)] }]

  if (editing !== undefined) return editLines(parts, editing, on.width)
  if (change === undefined) return [textLine('nenhuma change ativa', 'dim')]
  if (specs.reading()) {
    return [
      {
        cells: [button('doc-back', `${ICON.back} voltar (h)`, 'dim', () => specs.back()?.())],
        right: [button('doc-helix', 'helix (e)', 'brand', helix.run), ...(specs.canEdit() ? [button('edit', ' editar aqui (i)', 'fg', edit.run)] : [])],
      },
      ...pending,
      ...docText(specs.doc(), on.width),
    ]
  }

  return [
    textLine(change.name, 'dim'),
    ...(change.files.length === 0 ? [textLine('  esta change ainda não tem documentos', 'dim')] : []),
    ...change.files.map((file): Line => ({
      cells: [{ key: `doc:${file}`, press: on.wide ? helix.run : () => specs.openFile(file), segs: [seg(`${ICON.file} `, file === 'INTENT.md' ? 'note' : 'brand'), seg(fileLabel(file))], flex: 'end' }],
    })),
    ...pending,
  ]
}

const depsLines = ({ specs }: SpecParts, on: DrawContext): Line[] => {
  const changes = specs.all()
  const { order, cycle } = buildOrder(changes)
  const shared = new Map<string, string[]>()

  for (const change of changes) {
    for (const name of change.capabilities) shared.set(name, [...(shared.get(name) ?? []), change.name])
  }
  const common = [...shared].filter(([, names]) => names.length > 1)

  return [
    title(ICON.link, 'Entre changes', 'link', String(changes.length)),
    ...(changes.length === 0 ? [textLine('  nenhuma change ativa; n propõe uma', 'dim')] : []),
    ...changes.flatMap((change): Line[] => {
      const blocks = changes.filter(one => one.dependsOn.includes(change.name)).map(one => one.name)
      const isBlocked = blockersOf(change, specs.project).length > 0

      return [
        { cells: [{ key: `change:${change.name}`, press: () => specs.openChange(change.name), segs: [bold(`${isBlocked ? ICON.lock : ICON.dot} ${change.name}`, isBlocked ? 'bad' : 'fg')], flex: 'end' }] },
        ...change.dependsOn.map((name): Line => {
          const [icon, tone, words] = DEP_LOOK[depState(name, specs.project)]

          return { cells: [{ segs: [seg(`    ⇐ ${icon} ${name}`, tone)], flex: 'end' }], right: [cell(seg(words, 'dim'))] }
        }),
        ...(blocks.length > 0 ? paragraph(`⇒ bloqueia ${blocks.join(', ')}`, on.width, 'link', '    ') : change.dependsOn.length === 0 ? [textLine('    sem dependências', 'dim')] : []),
      ]
    }),
    BLANK,
    title(ICON.play, 'Ordem sugerida', 'link'),
    ...order.map((name, at) => textLine(`${String(at + 1).padStart(3)}. ${name}`)),
    ...(cycle.length > 0 ? paragraph(`${ICON.warn} ciclo: ${cycle.join(' ⇄ ')}`, on.width, 'bad') : []),
    BLANK,
    title(ICON.stack, 'Capabilities em comum', 'link'),
    ...(common.length === 0 ? [textLine('  nenhuma', 'dim')] : common.flatMap(([name, names]) => paragraph(`${name}: ${names.join(', ')}`, on.width, 'fg', '  '))),
  ]
}

const artifactDeps = ({ specs }: SpecParts): Line[] => {
  const change = specs.current()

  return change === undefined
    ? []
    : [
        title(ICON.deps, `Artefatos de ${change.name}`, 'link'),
        ...change.artifacts.map((one): Line => ({
          cells: [{ segs: [seg(`${artifactMark(one.status)} ${one.id}`, artifactTone(one.status))], flex: 'end' }],
          right: [cell(seg(one.requires.length > 0 ? `⇐ ${one.requires.join(' + ')}` : 'raiz', 'dim'))],
        })),
      ]
}

export const specLines = (parts: SpecParts, on: DrawContext): Line[] => {
  const { project } = parts.specs

  if (parts.ui.state.specSub === 'issues') return issuesLines(parts.issues, parts.ui, on)
  if (project.errorKind === 'missing') return warning('openspec não encontrado', 'o comando openspec não está no PATH', 'instale com npm i -g @fission-ai/openspec e atualize com r', on.width)
  if (project.errorKind === 'failed') return warning('openspec list falhou', project.error, 'rode openspec doctor para ver o problema, corrija e atualize com r', on.width)
  if (!project.isProject) return warning('esta pasta não usa OpenSpec', '', 'rode openspec init para começar', on.width)
  switch (parts.ui.state.specSub) {
    case 'changes': return changesLines(parts, on)
    case 'detail': return detailLines(parts, on)
    case 'docs': return docsLines(parts, on)
    case 'deps': return [...depsLines(parts, on), ...(on.wide ? [] : [BLANK, ...artifactDeps(parts)])]
  }
}

export const specDetail = (parts: SpecParts, on: DrawContext): Line[] => {
  if (parts.ui.state.specSub === 'issues') return issueDetail(parts.issues, on)
  if (!parts.specs.project.isProject) return []
  switch (parts.ui.state.specSub) {
    case 'changes': return parts.specs.current() === undefined ? [] : detailLines(parts, on, true)
    case 'detail':
    case 'docs': return docText(parts.specs.doc(), on.width)
    case 'deps': return artifactDeps(parts)
  }
}
