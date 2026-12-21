// security/view.ts: a sub-aba Segurança: os grupos de alertas, o que falhou no lugar de cada tipo e o
// detalhe de um alerta, que no Workbench fica na coluna direita.
import type { DrawContext } from '../core.ts'
import { troubleHint, troubleTitle } from '../forge/common.ts'
import { headLine } from '../git/tab.ts'
import type { GitSub } from '../git/tab.ts'
import { ICON } from '../icons.ts'
import { BLANK, bold, cell, paragraph, seg, textLine } from '../pane/lines.ts'
import type { Line, Seg } from '../pane/lines.ts'
import { LONG_LABELS, SECURITY_KEYS } from '../tabs.ts'
import type { Repo } from '../types.ts'
import type { ToneName } from '../ui-kit.ts'
import { validityOf } from './ask.ts'
import { KINDS, KIND_NAME, MAX_ALERTS, SEVERITY_TONE, SEVERITY_WORD, alertLinkOf, countOf, groupLinkOf, placeOf } from './group.ts'
import type { AlertGroup, Fault, SecurityAlert, SecurityKind, Severity } from './group.ts'
import { rowOf } from './state.ts'
import type { Security } from './state.ts'

/** A descrição de um advisory pode ser um texto inteiro: a tela mostra o começo. */
const MAX_TEXT = 4000

const severitySeg = (severity: Severity): Seg => seg(SEVERITY_WORD[severity], SEVERITY_TONE[severity])

/** O que houve num tipo e o que fazer; nada do que o `gh` escreveu. */
export const faultWords = (kind: SecurityKind, { cause, status }: Fault): [title: string, hint: string] => {
  const name = KIND_NAME[kind]
  const http = status > 0 ? ` (HTTP ${status})` : ''

  switch (cause) {
    case 'rate-limit': return [`${name}: o limite de uso da API do GitHub foi atingido${http}`, 'tente mais tarde, com r']
    case 'sso': return [`${name}: a organização exige SSO, e o login do gh não foi autorizado${http}`, 'rode gh auth refresh e autorize o SSO da organização']
    case 'disabled': return [`${name}: desligado neste repositório${http}`, 'ligue nas configurações de segurança do repositório, no GitHub']
    case 'no-analysis': return [`o code scanning não está configurado: nenhuma análise${http}`, 'configure o CodeQL ou outra ferramenta, no GitHub']
    case 'no-ghas': return [`o code scanning exige o GitHub Advanced Security neste repositório${http}`, 'ligue o Advanced Security nas configurações do repositório']
    case 'no-permission': return [`${name}: sem permissão para ler os alertas${http}`, 'é preciso ter escrita no repositório: rode gh auth refresh -s security_events e tecle r']
    case 'timeout': return [`${name}: sem resposta em 60 s`, 'r tenta de novo']
    case 'failed': return [`${name}: o gh falhou${http}`, 'r tenta de novo']
  }
}

/** Uma linha comprida em que o cursor para: a primeira é a dela, as outras a continuam. */
const stop = (key: string, text: string, width: number, tone: ToneName): Line[] => {
  const [first = '', ...rest] = paragraph(text, width - 2, tone).map(line => line.cells[0]?.segs[0]?.text ?? '')

  return [{ cells: [{ key, press: () => undefined, segs: [seg(first, tone)], flex: 'end' }] }, ...rest.map(line => textLine(`  ${line}`, tone))]
}

const kindLines = (security: Security, width: number): Line[] =>
  KINDS.filter(kind => security.filter() === '' || security.filter() === kind).flatMap(kind => {
    const { fault, isCut, alerts } = security.state().kinds[kind]
    const words = fault === undefined ? undefined : faultWords(kind, fault)

    return [
      ...(words === undefined ? [] : [
        ...stop(rowOf.kind(kind), `${ICON.warn} ${words[0]}`, width, 'warn'),
        ...paragraph(words[1], width, 'dim', '    '),
        ...(alerts.length === 0 ? [] : paragraph('os alertas dele abaixo são da leitura anterior: desatualizados', width, 'warn', '    ')),
      ]),
      ...(isCut ? stop(rowOf.cut(kind), `${ICON.warn} ${KIND_NAME[kind]}: mais de ${MAX_ALERTS} alertas, a lista está cortada · o abre todos no navegador`, width, 'warn') : []),
    ]
  })

const alertRow = (security: Security, alert: SecurityAlert, isMain: boolean): Line => {
  const link = isMain ? alertLinkOf(security.links(), alert.id) : undefined

  return {
    cells: [
      {
        ...(isMain ? { key: rowOf.alert(alert.id), press: () => security.open(alert) } : {}),
        segs: [seg(`${isMain ? '  ' : ''}#${alert.number} `, 'dim'), severitySeg(alert.severity), ...(alert.place === '' ? [] : [seg(` ${alert.place}`)])], flex: 'path',
      },
      ...(link === undefined ? [] : [{ segs: [seg(` ${link.text}`, link.tone)], flex: 'end' as const }]),
    ],
  }
}

const groupRows = (security: Security, group: AlertGroup, width: number): Line[] => {
  const { ui } = security
  const isOpen = security.isGroupOpen(group.key)
  const link = groupLinkOf(security.links(), group)
  const isArmed = ui.state.armed === security.askKey(group)

  return [
    {
      cells: [
        // O nome encolhe; a quantidade e a severidade ficam sempre à vista.
        { key: rowOf.group(group.key), press: () => security.toggle(group), segs: [seg(isOpen ? '▾ ' : '▸ ', 'dim'), bold(group.name)], flex: 'end' },
        cell(seg(` · ${countOf(group)} · `, 'dim'), severitySeg(group.severity)),
      ],
      right: width < LONG_LABELS ? [] : [cell(seg(KIND_NAME[group.kind], 'dim'))],
    },
    ...(link === undefined ? [] : paragraph(link.text, width, link.tone, '    ')),
    ...(isArmed ? paragraph(ui.ask(ui.state.armed, '', security.askWords(group)), width, 'warn', '    ') : []),
    ...(security.asking() === group.key ? [textLine(`    ${ICON.spin} lendo locais…`, 'dim')] : []),
    ...(isOpen ? group.alerts.map(alert => alertRow(security, alert, true)) : []),
  ]
}

/** O alerta inteiro, com os campos do tipo dele. */
const alertLines = (security: Security, alert: SecurityAlert, width: number): Line[] => {
  const { ui } = security
  const { dependabot, code, secret } = alert
  const link = alertLinkOf(security.links(), alert.id)
  const field = (label: string, value: string, tone: ToneName = 'fg'): Line[] => (value === '' ? [] : paragraph(`${label}: ${value}`, width, tone))
  const text = (value: string): Line[] => {
    const shown = value.length > MAX_TEXT ? `${value.slice(0, MAX_TEXT)}… (o resto no navegador)` : value

    return value === '' ? [] : [BLANK, ...shown.split('\n').flatMap(line => (line.trim() === '' ? [BLANK] : paragraph(line, width)))]
  }
  const armed = ui.state.armed.startsWith('sec-new:') ? ui.state.armed : ''
  const group = security.groupHere()

  return [
    { cells: [{ segs: [bold(alert.id, 'link')], flex: 'end' }], right: [cell({ ...severitySeg(alert.severity), bold: true })] },
    ...(link === undefined ? [] : paragraph(link.text, width, link.tone)),
    ...(armed !== '' && group !== undefined ? paragraph(ui.ask(armed, '', security.askWords(group)), width, 'warn') : []),
    ...(security.asking() === alert.group ? [textLine(`${ICON.spin} lendo locais…`, 'dim')] : []),
    BLANK,
    ...(dependabot === undefined ? [] : [
      ...field('pacote', dependabot.pkg),
      ...field('ecossistema', dependabot.ecosystem),
      ...field('manifest', dependabot.manifest),
      ...field('escopo', dependabot.scope),
      ...field('advisory', [dependabot.ghsa, dependabot.cve].filter(Boolean).join(' · ')),
      ...field('CVSS', dependabot.cvss === 0 ? '' : String(dependabot.cvss)),
      ...field('faixa vulnerável', dependabot.range),
      ...(dependabot.patched === '' ? paragraph('ainda não há versão corrigida', width, 'warn') : field('versão corrigida', dependabot.patched, 'ok')),
      ...field('resumo', dependabot.summary),
      ...text(dependabot.description),
    ]),
    ...(code === undefined ? [] : [
      ...field('regra', code.ruleName === '' || code.ruleName === code.rule ? code.rule : `${code.rule} (${code.ruleName})`),
      ...field('ferramenta', code.tool),
      ...field('local', placeOf(code.path, code.line)),
      ...text(code.message),
      ...text(code.ruleDescription),
    ]),
    ...(secret === undefined ? [] : [
      ...field('tipo do segredo', secret.typeName),
      ...field('validade', validityOf(secret.validity), secret.validity === 'active' ? 'bad' : 'fg'),
      ...field('bypass da proteção de push', secret.isBypassed ? 'sim' : 'não', secret.isBypassed ? 'warn' : 'fg'),
      ...placeLines(security, alert.id, width),
    ]),
  ]
}
const placeLines = (security: Security, id: string, width: number): Line[] => {
  const told = security.places(id)
  if (told === undefined || told.isLoading) return [textLine(`${ICON.spin} lendo os locais…`, 'dim')]
  if (told.fault !== undefined) return paragraph(`locais não lidos: ${faultWords('secret-scanning', told.fault)[0]} · o abre no navegador`, width, 'warn')
  if (told.locations.length === 0) return [textLine('o GitHub não informou os locais', 'dim')]

  return [
    textLine('locais:', 'dim'),
    ...told.locations.flatMap(({ type, path, line, commit }) => paragraph(`${path === '' ? type : placeOf(path, line)}${commit === '' ? '' : ` · commit ${commit.slice(0, 7)}`}`, width, 'fg', '  ')),
  ]
}

const troubleLines = (security: Security, width: number): Line[] => {
  const { failure, error, forge } = security.state()
  const say = (title: string, hint: string, tone: ToneName = 'bad') => [BLANK, ...paragraph(`${ICON.warn} ${title}`, width, tone), ...paragraph(hint, width, 'dim')]

  switch (failure) {
    case '': return []
    case 'not-github': return say('os alertas de segurança só são lidos no GitHub', `este repositório está em ${error}`, 'note')
    case 'failed': return say('não consegui ler os alertas', 'r tenta de novo')
    default: return say(troubleTitle({ failure, error, forge }, 'os alertas'), troubleHint({ failure, error, forge }))
  }
}

const lines = (security: Security, repo: Repo, mark: () => Seg | undefined, on: DrawContext): Line[] => {
  const shown = security.shown()
  if (shown !== undefined) return alertLines(security, shown, on.width)
  const { readAt, isLoading, forge, failure, kinds } = security.state()
  const filter = security.filter()
  const groups = security.groups()
  const isWhole = KINDS.every(kind => (filter !== '' && kind !== filter) || kinds[kind].fault === undefined)

  return [
    headLine(repo, [mark()]),
    {
      cells: [
        { segs: [bold(forge === undefined ? 'Segurança' : `GitHub · ${forge.repo}`, 'link'), ...(isLoading ? [seg(` ${ICON.spin}`, 'warn')] : [])], flex: 'end' },
        ...(filter === '' ? [] : [{ segs: [seg('  só ', 'dim'), bold(KIND_NAME[filter], 'brand'), seg(' · t troca', 'dim')] }]),
      ],
    },
    ...troubleLines(security, on.width),
    ...(failure !== '' ? [] : readAt === undefined ? [textLine('lendo os alertas…', 'dim')] : [
      BLANK,
      ...kindLines(security, on.width),
      ...groups.flatMap(group => groupRows(security, group, on.width)),
      ...(groups.length === 0 && isWhole ? paragraph(filter === '' ? 'não há alertas de segurança abertos' : `não há alertas abertos de ${KIND_NAME[filter]}`, on.width, 'dim') : []),
    ]),
  ]
}

/** A coluna direita do Workbench. */
const detail = (security: Security, on: DrawContext): Line[] => {
  const alert = security.alertHere()
  const group = security.groupHere()
  if (alert !== undefined) return alertLines(security, alert, on.width)

  return group === undefined ? [] : [
    { cells: [{ segs: [bold(group.name, 'link')], flex: 'end' }], right: [cell(seg(KIND_NAME[group.kind], 'dim'))] },
    BLANK,
    ...group.alerts.map(one => alertRow(security, one, false)),
  ]
}

/** `mark` é o resumo do CI, no cabeçalho de toda a aba. */
export const securitySub = (security: Security, repo: Repo, mark: () => Seg | undefined): GitSub => ({
  id: 'security',
  label: 'Segurança',
  badge: () => {
    const summary = security.summary()

    return summary === undefined ? undefined : bold(summary.text, summary.tone)
  },
  lines: on => lines(security, repo, mark, on),
  detail: on => detail(security, on),
  reading: security.reading,
  actions: security.actions,
  keys: SECURITY_KEYS,
  back: security.back,
})
