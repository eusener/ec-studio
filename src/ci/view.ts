// ci/view.ts: a sub-aba CI: os runs do commit lido, os jobs de um deles, o log e as outras telas. No
// Workbench, a coluna direita mostra o que se abriria a partir da linha do cursor.
import type { DrawContext } from '../core.ts'
import { LOG_CUT, LOG_LINES, durationOf, isDone } from '../forge/ci.ts'
import type { CiOp, CiRun, CiStatus } from '../forge/ci-types.ts'
import { NAME_OF, isOwnHost, troubleHint, troubleTitle } from '../forge/common.ts'
import { HOST_KINDS } from '../forge/detect.ts'
import { headLine } from '../git/tab.ts'
import type { GitSub } from '../git/tab.ts'
import { ICON } from '../icons.ts'
import { BLANK, bold, button, cell, paragraph, seg, textLine } from '../pane/lines.ts'
import type { Line, Seg } from '../pane/lines.ts'
import { CI_KEYS, keyName } from '../tabs.ts'
import type { ToneName } from '../ui-kit.ts'
import { truncate } from '../ui-kit.ts'
import { BIG_ARTIFACT, sizeOf } from './actions.ts'
import type { Ci, LogRead } from './actions.ts'

const LOOKS: Readonly<Record<CiStatus, readonly [mark: string, word: string, tone: ToneName]>> = {
  failed: ['✗', 'falhou', 'bad'], running: ['⟳', 'rodando', 'warn'], queued: ['◌', 'na fila', 'note'],
  cancelled: ['⊘', 'cancelado', 'dim'], skipped: ['–', 'pulado', 'dim'], passed: ['✓', 'passou', 'ok'],
}
/** Uma linha de log mais longa que isto é cortada na tela; no pedido ao agente, não. */
const MAX_LINE = 1000

const markSeg = (status: CiStatus): Seg => bold(`${LOOKS[status][0]} `, LOOKS[status][2])
const wordCell = (status: CiStatus) => cell(seg(LOOKS[status][1], LOOKS[status][2]))
const short = (sha: string): string => sha.slice(0, 7)
/** `2026-12-20 22:31`, na hora daqui. */
export const whenOf = (iso: string): string => {
  const at = new Date(iso)
  if (iso === '' || Number.isNaN(at.getTime())) return ''
  const two = (value: number) => String(value).padStart(2, '0')

  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())} ${two(at.getHours())}:${two(at.getMinutes())}`
}
const joined = (...parts: string[]): string => parts.filter(Boolean).join(' · ')

const lasted = (ci: Ci, { startedAt, updatedAt, status }: CiRun): string => durationOf(startedAt, isDone(status) ? updatedAt : '', ci.core.host.clock.now())
const isFollowed = (ci: Ci, run: CiRun): boolean => ci.followed().some(one => one.id === run.id && one.workflow === run.workflow)

/** A pergunta de uma ação armada sobre o run, inteira, embaixo dele. */
const askLines = (ci: Ci, run: CiRun, width: number): Line[] => {
  const { armed, armedBy } = ci.ui.state
  const words = armed === `ci-rerun-a:${run.id}` ? 'rodar tudo de novo' : armed === `ci-rerun-s:${run.id}` ? 'rodar de novo só os que falharam' : armed === `ci-cancel:${run.id}` ? 'cancelar' : ''

  return words === '' ? [] : paragraph(`${words}? ${armedBy} de novo`, width, 'warn', '    ')
}

const runRows = (ci: Ci, run: CiRun, width: number, isHistory: boolean): Line[] => [
  {
    cells: [{
      key: `run:${run.id}`, press: () => ci.open(run), flex: 'end',
      segs: [markSeg(run.status), seg(run.workflow), ...(run.earlier > 0 ? [seg(` +${run.earlier}`, 'dim')] : [])],
    }],
    right: [wordCell(run.status)],
  },
  textLine(
    `    ${isHistory ? joined(run.branch, short(run.sha), lasted(ci, run), whenOf(run.createdAt)) : joined(lasted(ci, run), run.actor, isFollowed(ci, run) ? 'acompanhando' : '')}`,
    'dim',
  ),
  ...askLines(ci, run, width),
]

/** O run aberto: de onde veio e os jobs, os que falharam primeiro. */
const jobLines = (ci: Ci, run: CiRun, on: DrawContext, isMain: boolean): Line[] => {
  const read = ci.jobsOf(run.id)
  const [mark, word, tone] = LOOKS[run.status]

  return [
    { cells: [{ segs: [bold(`${mark} ${run.workflow}`, tone), seg(` #${run.id}`, 'dim')], flex: 'end' }], right: [cell(seg(word, tone))] },
    ...paragraph(joined(run.event, run.branch, short(run.sha), run.actor, lasted(ci, run), run.attempt > 1 ? `tentativa ${run.attempt}` : ''), on.width, 'dim'),
    ...askLines(ci, run, on.width),
    BLANK,
    ...(read === undefined || (read.isLoading && read.jobs.length === 0) ? [textLine(`${ICON.spin} lendo os jobs…`, 'dim')] : []),
    ...(read?.error ? paragraph(`${ICON.warn} ${read.error}`, on.width, 'bad') : []),
    ...(read !== undefined && !read.isLoading && read.error === '' && read.jobs.length === 0 ? [textLine('nenhum job neste run', 'dim')] : []),
    ...(read?.jobs ?? []).map((job): Line => {
      const time = durationOf(job.startedAt, isDone(job.status) ? job.completedAt || job.startedAt : '', ci.core.host.clock.now())

      return {
        cells: [{ ...(isMain ? { key: `job:${job.id}`, press: ci.openLog } : {}), segs: [markSeg(job.status), seg(job.name)], flex: 'end' }],
        right: [cell(seg(time === '' ? '' : `${time} `, 'dim'), seg(LOOKS[job.status][1], LOOKS[job.status][2]))],
      }
    }),
  ]
}

const LACKS: readonly CiOp[] = ['log', 'rerun', 'artifacts']
/** O que o provedor não tem para um run, com a tecla e o motivo. */
const lackLines = (ci: Ci, width: number): Line[] =>
  LACKS.flatMap(op => {
    const why = ci.lacks(op)
    const def = CI_KEYS.find(one => one.id === op)

    return why === undefined || def === undefined ? [] : paragraph(`${keyName(def.keys[0] ?? '')} ${def.label} indisponível: ${why}`, width, 'dim')
  })

const TROUBLE = /\b(error|erro|fail|failed|failure|falhou|fatal|panic)\b/i
const logLines = (ci: Ci, log: LogRead, width: number): Line[] => {
  const isOver = log.total > LOG_LINES
  const note = log.isCut ? LOG_CUT : isOver ? `últimas ${LOG_LINES} de ${log.total} linhas` : ''
  const armed = `ci-ask:${log.job.id}`

  return [
    { cells: [{ segs: [markSeg(log.job.status), bold(`${log.run.workflow} › ${log.job.name}`)], flex: 'end' }] },
    BLANK,
    ...(log.isLoading ? [textLine(`${ICON.spin} lendo o log…`, 'dim')] : []),
    ...(log.error === '' ? [] : paragraph(`${ICON.warn} ${log.error} · o abrir no navegador`, width, 'warn')),
    ...log.lines.flatMap(line => (line === '' ? [BLANK] : paragraph(truncate(line, MAX_LINE), width, TROUBLE.test(line) ? 'bad' : 'fg'))),
    ...(!log.isLoading && log.error === '' && log.lines.length === 0 ? [textLine('o log está vazio · o abrir no navegador', 'dim')] : []),
    ...(note === '' ? [] : paragraph(`${note} · o abrir no navegador`, width, 'note')),
    ...(ci.ui.state.armed === armed ? paragraph(ci.ui.ask(armed, '', 'substituir rascunho'), width, 'warn') : []),
  ]
}

const listLines = (ci: Ci, on: DrawContext): Line[] => {
  const { commit, runs, failure, isLoading } = ci.state()
  if (commit?.kind !== 'ok') return []

  return [
    ...(commit.unpushed === 0
      ? [textLine(`commit ${short(commit.sha)}`, 'dim')]
      : paragraph(
          `${commit.unpushed === 1 ? '1 commit não está' : `${commit.unpushed} commits não estão`} no remoto: estes são os runs de ${short(commit.sha)}, o último enviado`, on.width, 'warn',
        )),
    BLANK,
    ...(runs.length > 0
      ? runs.flatMap(run => runRows(ci, run, on.width, false))
      : isLoading || failure !== '' ? [] : paragraph(`o commit ${short(commit.sha)} não tem runs · t histórico`, on.width, 'dim')),
  ]
}

const troubleLines = (ci: Ci, on: DrawContext): Line[] => {
  const { commit, failure, error, forge, remotes } = ci.state()
  const say = (title: string, hint: string, tone: ToneName = 'warn') => [...paragraph(`${ICON.warn} ${title}`, on.width, tone), ...paragraph(hint, on.width, 'dim')]

  switch (commit?.kind) {
    case 'no-commits': return say('o repositório ainda não tem commits', 'não há CI para mostrar')
    case 'no-upstream': return say(`a branch ${commit.branch} não tem upstream`, 'não há CI para mostrar: envie a branch (s, na sub-aba Status)')
    case 'unrelated': return say(`a branch ${commit.branch} não tem commit em comum com o upstream`, 'não há CI para mostrar')
    default:
  }
  switch (failure) {
    case '': return []
    case 'no-ci': return say(`o repositório ${forge?.repo ?? ''} não tem CI configurado`, 'nenhum workflow no provedor; r confere de novo')
    case 'no-api': return say(error, 'depois tecle r', 'bad')
    default:
      return [
        ...say(troubleTitle({ failure, error, forge }, 'o CI'), troubleHint({ failure, error, forge }), failure === 'unknown-host' ? 'warn' : 'bad'),
        ...(failure === 'unknown-host' ? HOST_KINDS.map(({ kind, label }): Line => ({ cells: [button(`kind:${kind}`, label, 'fg', () => ci.setKind(error, kind))] })) : []),
        ...(failure === 'no-repo' && remotes.length > 1 ? [{ cells: [button('ci-remote', 'escolher o remoto (t)', 'fg', ci.actions.history.run)] }] : []),
      ]
  }
}

const historyLines = (ci: Ci, on: DrawContext): Line[] => {
  const read = ci.history()
  if (read === undefined) return []

  return [
    textLine(`histórico de ${read.workflow.name} · do mais novo ao mais antigo`, 'fg', { bold: true }),
    BLANK,
    ...(read.isLoading ? [textLine(`${ICON.spin} lendo…`, 'dim')] : read.runs.length === 0 ? [textLine('nenhum run', 'dim')] : []),
    ...read.runs.flatMap(run => runRows(ci, run, on.width, true)),
  ]
}

const dispatchLines = (ci: Ci, on: DrawContext): Line[] => {
  const form = ci.form()
  if (form === undefined) return []
  const { workflow, ref, fields, values, isFree, free, notes } = form
  const isArmed = ci.ui.state.armed === ci.fireKey
  const count = free.split('\n').filter(line => line.trim() !== '')

  return [
    textLine(`${ICON.play} ${workflow.name} em ${ref}`, 'fg', { bold: true }),
    ...notes.flatMap(note => paragraph(`${ICON.warn} ${note}`, on.width, 'warn')),
    BLANK,
    ...fields.map((field, at): Line => ({
      cells: [{
        key: `din:${at}`, press: () => ci.editField(at), flex: 'end',
        segs: [bold(field.name), seg(field.required ? '* ' : ' ', 'warn'), seg('= ', 'dim'), seg(values[at] === '' ? '—' : (values[at] ?? ''), values[at] === '' ? 'dim' : 'link'), seg(`  ${field.type === 'choice' ? field.options.join(' | ') : field.type}`, 'dim')],
      }],
    })),
    ...(isFree
      ? [
          { cells: [{ key: 'din:free', press: ci.editFree, segs: [seg(count.length === 0 ? 'escrever chave=valor' : 'variáveis:')], flex: 'end' as const }] },
          ...count.map(line => textLine(`    ${line.trim()}`, 'link')),
        ]
      : fields.length === 0 ? [textLine('este workflow não tem inputs', 'dim')] : []),
    BLANK,
    ...(isArmed ? paragraph(ci.ui.ask(ci.fireKey, '', `disparar ${workflow.name} em ${ref}`), on.width, 'warn') : []),
    { cells: [button('ci-fire', 'disparar (d)', isArmed ? 'warn' : 'ok', ci.fire)] },
  ]
}

const workflowLines = (ci: Ci): Line[] => [
  textLine('workflows · l liga ou desliga', 'fg', { bold: true }),
  BLANK,
  ...(ci.workflowList().length === 0 ? [textLine('o repositório não tem workflows', 'dim')] : []),
  ...ci.workflowList().map((one): Line => {
    const key = `ci-wf:${one.id}`
    const verb = one.isEnabled ? 'desligar' : 'ligar'

    return {
      cells: [{ key: `wf:${one.id}`, press: () => ci.toggle(one), segs: [seg(one.isEnabled ? '● ' : '○ ', one.isEnabled ? 'ok' : 'dim'), seg(one.name)], flex: 'end' }],
      right: [cell(ci.ui.state.armed === key ? seg(ci.ui.ask(key, '', verb), 'warn') : seg(one.isEnabled ? 'ligado' : 'desligado', one.isEnabled ? 'ok' : 'dim'))],
    }
  }),
]

const artifactLines = (ci: Ci, on: DrawContext): Line[] => [
  textLine(`artefatos de ${ci.run()?.workflow ?? ''} · l baixa`, 'fg', { bold: true }),
  ...paragraph('para ~/Downloads/ci-artifacts', on.width, 'dim'),
  BLANK,
  ...(ci.artifactList().length === 0 ? [textLine('o run não tem artefatos', 'dim')] : []),
  ...ci.artifactList().flatMap((one): Line[] => {
    const key = `ci-art:${one.id}`

    return [
      {
        cells: [{ key: `art:${one.id}`, press: () => ci.download(one), segs: [seg(one.name, one.isExpired ? 'dim' : 'fg')], flex: 'end' }],
        right: [cell(seg(one.isExpired ? 'expirado' : sizeOf(one.size), one.size > BIG_ARTIFACT ? 'warn' : 'dim'))],
      },
      ...(ci.ui.state.armed === key ? paragraph(ci.ui.ask(key, '', `baixar ${sizeOf(one.size)}`), on.width, 'warn', '    ') : []),
    ]
  }),
]

const cacheLines = (ci: Ci, on: DrawContext): Line[] => {
  const all = ci.cacheList()
  const { armed } = ci.ui.state
  const ask = (id: string, words: string) => (armed === `ci-cache:${id}` ? paragraph(ci.ui.ask(armed, '', words), on.width, 'warn', '    ') : [])

  return [
    textLine('cache do CI · l apaga', 'fg', { bold: true }),
    BLANK,
    ...(all === null ? paragraph('o GitLab não lista as entradas: só limpa todo o cache de runners do projeto', on.width, 'dim') : all.length === 0 ? [textLine('o cache está vazio', 'dim')] : []),
    ...(all ?? []).flatMap((one): Line[] => [
      { cells: [{ key: `cache:${one.id}`, press: () => ci.clearCache(one.id), segs: [seg(one.key)], flex: 'end' }], right: [cell(seg(sizeOf(one.size), 'dim'))] },
      textLine(`    usado em ${whenOf(one.lastUsed) || '?'}`, 'dim'),
      ...ask(one.id, 'apagar'),
    ]),
    ...(all?.length === 0 ? [] : [BLANK, { cells: [button('cache-all', 'apagar todas', 'bad', () => ci.clearCache('all'))] }, ...ask('all', 'apagar todas')]),
  ]
}

const lines = (ci: Ci, on: DrawContext): Line[] => {
  const { forge, isLoading, isRead } = ci.state()
  const screen = ci.screen()
  const run = ci.run()
  const log = ci.log()
  const head = [
    headLine(ci.repo, [markOf(ci)]),
    {
      cells: [{
        segs: [bold(forge === undefined ? 'CI' : `${NAME_OF[forge.kind]} · ${forge.repo}${isOwnHost(forge) ? ` em ${forge.host}` : ''}`, 'link'), ...(isLoading ? [seg(` ${ICON.spin}`, 'warn')] : [])],
        flex: 'end' as const,
      }],
    },
  ]
  const said = ci.said() === '' ? [] : [BLANK, ...paragraph(ci.said(), on.width, ci.said().startsWith(ICON.warn) ? 'warn' : 'ok')]

  if (screen === 'log' && !on.wide && log !== undefined) return logLines(ci, log, on.width)
  if ((screen === 'detail' || screen === 'log') && run !== undefined) return [...head, BLANK, ...jobLines(ci, run, on, true), ...(ci.lacks('log') === undefined ? [] : [BLANK, ...lackLines(ci, on.width)]), ...said]
  if (screen === 'history') return [...head, BLANK, ...historyLines(ci, on), ...said]
  if (screen === 'dispatch') return [...head, BLANK, ...dispatchLines(ci, on), ...said]
  if (screen === 'workflows') return [...head, BLANK, ...workflowLines(ci), ...said]
  if (screen === 'artifacts') return [...head, BLANK, ...artifactLines(ci, on), ...said]
  if (screen === 'cache') return [...head, BLANK, ...cacheLines(ci, on), ...said]

  return [...head, ...(isRead ? [] : [textLine('lendo o CI…', 'dim')]), ...troubleLines(ci, on), ...listLines(ci, on), ...said]
}

/** A coluna direita do Workbench. */
const detail = (ci: Ci, on: DrawContext): Line[] => {
  const screen = ci.screen()
  const run = ci.runHere()

  if (screen === 'list' || screen === 'history') return run === undefined ? [] : [...jobLines(ci, run, on, false), BLANK, textLine('l abre o run', 'dim')]
  if (screen === 'detail' || screen === 'log') {
    const log = ci.log()
    if (log !== undefined) return logLines(ci, log, on.width)
    const job = ci.jobHere()

    return job === undefined ? [] : ci.lacks('log') === undefined ? [textLine(`v lê o log de ${job.name}`, 'dim')] : lackLines(ci, on.width)
  }
  const field = ci.form()?.fields[Number(/^din:(\d+)$/.exec(ci.ui.cursor())?.[1] ?? -1)]
  if (screen === 'dispatch' && field !== undefined) {
    return [
      textLine(field.name, 'fg', { bold: true }),
      ...(field.description === '' ? [] : paragraph(field.description, on.width)),
      ...paragraph(joined(field.type === 'choice' ? `um de: ${field.options.join(', ')}` : field.type, field.required ? 'obrigatório' : 'opcional', field.default === '' ? '' : `padrão ${field.default}`), on.width, 'dim'),
    ]
  }

  return []
}

/** O resumo do CI no cabeçalho da aba Git. */
export const markOf = (ci: Ci): Seg | undefined => {
  const summary = ci.summary()

  return summary === undefined ? undefined : bold(summary.text, summary.tone)
}

export const ciSub = (ci: Ci): GitSub => ({
  id: 'ci',
  label: 'CI',
  mark: () => markOf(ci),
  lines: on => lines(ci, on),
  detail: on => detail(ci, on),
  reading: ci.reading,
  actions: ci.actions,
  keys: CI_KEYS,
  back: ci.back,
})
