// spec/view.ts: o que a aba Specs mostra em cada sub-aba.
import type { DrawContext } from '../core.ts'
import { ICON } from '../icons.ts'
import {
  MAX_DOC_CHARS, artifactMark, artifactTone, bar, blockersOf, buildOrder, depState, fileLabel, forField, isRunning,
} from '../openspec.ts'
import type { DepState } from '../openspec.ts'
import { BLANK, bold, button, buttonRows, cell, filterLine, paragraph, seg, textLine, title, warning } from '../pane/lines.ts'
import type { Cell, Line, Seg } from '../pane/lines.ts'
import { fieldLines } from '../pane/ui.ts'
import type { Ui } from '../pane/ui.ts'
import type { SpecChange, SpecTask } from '../types.ts'
import type { ToneName } from '../ui-kit.ts'
import { filesOfArtifact } from './state.ts'
import type { Doc, Specs } from './state.ts'

const DEP_LOOK: Readonly<Record<DepState, readonly [string, ToneName, string]>> = {
  archived: [ICON.check, 'ok', 'arquivada'],
  done: [ICON.check, 'link', 'pronta'],
  pending: [ICON.lock, 'warn', 'ativa'],
  missing: [ICON.cross, 'bad', 'ausente'],
}

export type SpecParts = { specs: Specs; ui: Ui; isRepo: boolean; now: () => number }

const isDone = (change: SpecChange) => change.totalTasks > 0 && change.completedTasks === change.totalTasks

const actionRows = ({ specs, ui, isRepo }: SpecParts, change: SpecChange, width: number): Line[] => {
  const { actions } = specs
  const asking = (kind: string, label: string, tone: ToneName, press: () => unknown): Cell => {
    const key = `${kind}:${change.name}`

    return button(kind, ui.ask(key, label, label.replace(/ \(.\)$/, '')), ui.state.armed === key ? 'warn' : tone, press)
  }

  return buttonRows(
    [
      asking('apply', 'executar (x)', 'ok', actions.apply.run),
      button('review', 'revisar (v)', 'note', actions.review.run),
      button('validate', 'validar (y)', 'link', actions.validate.run),
      asking('archive', 'arquivar (z)', 'dim', actions.archive.run),
      ...(isRepo ? [button('branch', 'branch (b)', 'git', actions.branch.run)] : []),
      ...(specs.pending().length > 0 ? [button('reconcile', `reconciliar (${specs.pending().length}) (s)`, 'note', actions.reconcile.run)] : []),
    ],
    width,
  )
}

const changeRows = ({ specs, now }: SpecParts, change: SpecChange): Line[] => {
  const running = isRunning(change.name, specs.activity(), now())
  const blocked = blockersOf(change, specs.project).length > 0
  const { review } = change
  const reviewSeg: Seg = !review.exists
    ? seg('revisão –', 'dim')
    : review.open > 0 ? seg(`revisão ${review.open} aberta(s)`, 'note') : seg(`revisão ${ICON.check}`, 'ok')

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
            bold(change.hasIntent ? 'I' : 'i', change.hasIntent ? 'ok' : 'bad'),
            ...change.artifacts.map(one => bold(one.status === 'done' ? (one.id[0] ?? '?').toUpperCase() : (one.id[0] ?? '?'), artifactTone(one.status))),
            seg('  '),
            reviewSeg,
          ],
          flex: 'end',
        },
      ],
    },
    ...(running && specs.activity().what !== '' ? [textLine(`  ${ICON.bolt} ${specs.activity().what}`, 'ok')] : []),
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
    ...specs.shown().flatMap(one => changeRows(parts, one)),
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
  const { specs } = parts
  const change = specs.current()
  if (change === undefined) return [textLine('nenhuma change ativa; n propõe uma', 'dim'), newChange(specs)]
  const running = isRunning(change.name, specs.activity(), parts.now())
  const blocked = blockersOf(change, specs.project).length > 0
  const { review } = change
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
      : paragraph(`${ICON.intent} sem INTENT.md: a skill ec-spec-intent o escreve`, on.width, 'bad')),
    ...(change.dependsOn.length === 0
      ? []
      : paragraph(`${blocked ? ICON.lock : ICON.link} depende de ${change.dependsOn.join(', ')}`, on.width, blocked ? 'bad' : 'link')),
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
    BLANK,
    title(ICON.changes, 'Tarefas', 'note', `${change.completedTasks}/${change.totalTasks}`, isDone(change) ? 'ok' : 'dim'),
    ...(change.tasks.length === 0 ? [textLine('  tasks.md ainda não existe', 'dim')] : taskLines(change.tasks, on.width)),
  ]
}

const toneOf = (line: string): ToneName =>
  line.startsWith('#')
    ? 'brand'
    : line.startsWith('>')
      ? 'note'
      : /^\s*- \[x\]/i.test(line) ? 'ok' : /^\s*- \[ \]/.test(line) ? 'warn' : /^(```|---)/.test(line) ? 'dim' : 'fg'

const docText = (doc: Doc | undefined, width: number): Line[] => {
  if (doc === undefined) return []
  if (doc.text === undefined) return warning(`${doc.file} não existe mais`, '', 'h volta à lista', width)

  return [
    { cells: [{ segs: [bold(fileLabel(doc.file), 'brand')], flex: 'end' }] },
    ...forField(doc.text.slice(0, MAX_DOC_CHARS)).split('\n').flatMap(line => paragraph(line, width, toneOf(line))),
    ...(doc.text.length > MAX_DOC_CHARS ? [textLine('… o resto fica no Helix (e)', 'dim')] : []),
  ]
}

const docsLines = ({ specs, ui }: SpecParts, on: DrawContext): Line[] => {
  const change = specs.current()
  if (change === undefined) return [textLine('nenhuma change ativa; n propõe uma', 'dim'), newChange(specs)]
  const field = ui.field()
  const { edit } = specs.actions

  if (specs.edit()?.clash !== undefined && !ui.state.editing) {
    return [
      ...paragraph(`${ICON.warn} ${fileLabel(specs.file())} mudou no disco enquanto você editava`, on.width, 'warn'),
      ...buttonRows(
        [
          button('overwrite', 'sobrescrever', 'bad', specs.overwrite),
          button('reload', 'recarregar', 'fg', specs.reload),
          button('edit', 'voltar à edição (i)', 'brand', edit.run),
          button('edit-cancel', 'cancelar', 'dim', specs.leaveEdit),
        ],
        on.width,
      ),
    ]
  }
  if (field?.id === 'edit-file') return [textLine(fileLabel(specs.file()), 'dim'), ...fieldLines(ui, { ...field, rows: 14 }), { cells: [button('edit-cancel', 'cancelar', 'dim', specs.leaveEdit)] }]
  if (specs.reading()) {
    return [
      {
        cells: [button('doc-back', `${ICON.back} voltar (h)`, 'dim', () => specs.back()?.())],
        right: [button('doc-helix', 'helix (e)', 'brand', specs.actions.helix.run), button('edit', ' editar (i)', 'fg', edit.run)],
      },
      ...docText(specs.doc(), on.width),
    ]
  }

  return [
    textLine(change.name, 'dim'),
    ...(change.files.length === 0 ? [textLine('  esta change ainda não tem documentos', 'dim')] : []),
    ...change.files.map((file): Line => ({
      cells: [{ key: `doc:${file}`, press: on.wide ? specs.actions.helix.run : () => specs.openFile(file), segs: [seg(`${ICON.file} `, file === 'INTENT.md' ? 'note' : 'brand'), seg(fileLabel(file))], flex: 'end' }],
    })),
    ...(specs.pending().length > 0 ? [{ cells: [button('reconcile', `reconciliar (${specs.pending().length}) (s)`, 'note', specs.actions.reconcile.run)] }] : []),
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

  if (project.errorKind === 'missing') return warning('openspec não encontrado', 'o comando openspec não está no PATH', 'instale com npm i -g @fission-ai/openspec e atualize com r', on.width)
  if (project.errorKind === 'failed') return warning('openspec list falhou', project.error, 'corrija e atualize com r', on.width)
  if (!project.isProject) return warning('esta pasta não usa OpenSpec', '', 'rode openspec init para começar', on.width)
  switch (parts.ui.state.specSub) {
    case 'changes': return changesLines(parts, on)
    case 'detail': return detailLines(parts, on)
    case 'docs': return docsLines(parts, on)
    case 'deps': return [...depsLines(parts, on), ...(on.wide ? [] : [BLANK, ...artifactDeps(parts)])]
  }
}

export const specDetail = (parts: SpecParts, on: DrawContext): Line[] => {
  if (!parts.specs.project.isProject) return []
  switch (parts.ui.state.specSub) {
    case 'changes': return parts.specs.current() === undefined ? [] : detailLines(parts, on, true)
    case 'detail':
    case 'docs': return docText(parts.specs.doc(), on.width)
    case 'deps': return artifactDeps(parts)
  }
}
