// security/group.ts: os alertas de segurança do GitHub como a lista os mostra: limpos, em grupos, em
// ordem, filtrados e resumidos. Só contas: nada aqui chama o `gh`.
import { cleanLine, cleanText } from '../forge/common.ts'
import type { ToneName } from '../ui-kit.ts'

export type SecurityKind = 'dependabot' | 'code-scanning' | 'secret-scanning'
export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'none'

export type SecurityAlert = {
  /** `dependabot#2`, como o INTENT.md de uma change o cita. */
  id: string
  kind: SecurityKind
  number: number
  severity: Severity
  /** A chave e o nome do grupo. */
  group: string
  groupName: string
  /** O manifest, ou o arquivo e a linha; vazio num segredo. */
  place: string
  url: string
  dependabot?: { ecosystem: string; pkg: string; manifest: string; scope: string; ghsa: string; cve: string; cvss: number; range: string; patched: string; summary: string; description: string }
  code?: { rule: string; ruleName: string; ruleDescription: string; tool: string; path: string; line: number; message: string }
  secret?: { typeName: string; validity: string; isBypassed: boolean }
}

/** Por que uma leitura falhou. Do que o `gh` escreveu, só isto e o status HTTP ficam. */
export type SecurityCause = 'rate-limit' | 'sso' | 'disabled' | 'no-analysis' | 'no-ghas' | 'no-permission' | 'timeout' | 'failed'
export type Fault = { cause: SecurityCause; status: number }

export type SecretLocation = { type: string; path: string; line: number; commit: string }
/** Os locais de um segredo. */
export type SecretPlaces = { isLoading: boolean; locations: readonly SecretLocation[]; fault?: Fault }

/** Um tipo de alerta: o que se leu dele e, se a última leitura falhou, a causa. */
export type KindRead = { alerts: readonly SecurityAlert[]; isCut: boolean; fault?: Fault }
export type Kinds = Readonly<Record<SecurityKind, KindRead>>

export const KINDS: readonly SecurityKind[] = ['dependabot', 'code-scanning', 'secret-scanning']
export const KIND_NAME: Readonly<Record<SecurityKind, string>> = { dependabot: 'Dependabot', 'code-scanning': 'code scanning', 'secret-scanning': 'secret scanning' }

/** Da mais grave para a menos. */
const SEVERITIES: readonly Severity[] = ['critical', 'high', 'medium', 'low', 'none']
export const SEVERITY_WORD: Readonly<Record<Severity, string>> = { critical: 'crítica', high: 'alta', medium: 'média', low: 'baixa', none: 'sem severidade' }
const SEVERITY_SHORT: Readonly<Record<Severity, string>> = { critical: 'crít', high: 'alta', medium: 'média', low: 'baixa', none: 's/ sev' }
export const SEVERITY_TONE: Readonly<Record<Severity, ToneName>> = { critical: 'bad', high: 'bad', medium: 'warn', low: 'note', none: 'dim' }

/** Os alertas guardados de cada tipo. */
export const MAX_ALERTS = 1000

// ── Do GitHub para cá ───────────────────────────────────────────────────────

const lineOf = (value: unknown): string => (typeof value === 'string' ? cleanLine(value) : '')
const textOf = (value: unknown): string => (typeof value === 'string' ? cleanText(value).trim() : '')
const numberOf = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0)
const urlOf = (value: unknown): string => (/^https?:\/\/\S+$/.test(lineOf(value)) ? lineOf(value) : '')
/** Alguns advisories dizem `moderate`; uma regra só de qualidade não diz nada. */
const severityOf = (value: unknown): Severity => {
  const word = lineOf(value).toLowerCase()

  return word === 'moderate' ? 'medium' : (SEVERITIES.find(one => one === word) ?? 'none')
}
export const placeOf = (path: string, line: number): string => (line > 0 ? `${path}:${line}` : path)

/** Um alerta de um objeto do `gh`. Cada campo é pego pelo nome: um a mais, como o valor de um segredo, nunca é lido. */
const alertOf = (kind: SecurityKind, raw: Readonly<Record<string, unknown>>): SecurityAlert | undefined => {
  const number = numberOf(raw.number)
  if (!Number.isSafeInteger(number) || number === 0) return undefined
  const base = { id: `${kind}#${number}`, kind, number, url: urlOf(raw.html_url) }

  if (kind === 'dependabot') {
    const [ecosystem, pkg, manifest] = [lineOf(raw.ecosystem), lineOf(raw.package), lineOf(raw.manifest)]

    return {
      ...base, severity: severityOf(raw.severity), group: `${kind}:${ecosystem}/${pkg}`, groupName: ecosystem === '' ? pkg : `${pkg} (${ecosystem})`, place: manifest,
      dependabot: {
        ecosystem, pkg, manifest, scope: lineOf(raw.scope), ghsa: lineOf(raw.ghsa), cve: lineOf(raw.cve), cvss: numberOf(raw.cvss), range: lineOf(raw.range), patched: lineOf(raw.patched),
        summary: lineOf(raw.summary), description: textOf(raw.description),
      },
    }
  }
  if (kind === 'code-scanning') {
    const [rule, path, line] = [lineOf(raw.rule), lineOf(raw.path), numberOf(raw.line)]

    return {
      ...base, severity: severityOf(raw.security_severity), group: `${kind}:${rule}`, groupName: rule, place: placeOf(path, line),
      code: { rule, ruleName: lineOf(raw.rule_name), ruleDescription: textOf(raw.rule_description), tool: lineOf(raw.tool), path, line, message: textOf(raw.message) },
    }
  }
  const type = lineOf(raw.secret_type)
  const typeName = lineOf(raw.secret_type_display_name) || type

  // Todo segredo exposto conta como crítico.
  return { ...base, severity: 'critical', group: `${kind}:${type}`, groupName: typeName, place: '', secret: { typeName, validity: lineOf(raw.validity), isBypassed: raw.push_protection_bypassed === true } }
}

/** Os objetos da saída do `gh`, um por linha; o que não é objeto fica de fora. */
export const objectsOf = (stdout: string): Record<string, unknown>[] =>
  stdout.split('\n').flatMap(line => {
    if (line.trim() === '') return []
    try {
      const told: unknown = JSON.parse(line)

      return typeof told === 'object' && told !== null && !Array.isArray(told) ? [told as Record<string, unknown>] : []
    } catch {
      return []
    }
  })
export const alertsOf = (kind: SecurityKind, stdout: string): SecurityAlert[] => objectsOf(stdout).flatMap(raw => alertOf(kind, raw) ?? [])
export const locationsOf = (stdout: string): SecretLocation[] =>
  objectsOf(stdout).map(raw => ({ type: lineOf(raw.type), path: lineOf(raw.path), line: numberOf(raw.line), commit: lineOf(raw.commit) }))

// ── Grupos ──────────────────────────────────────────────────────────────────

export type AlertGroup = { key: string; kind: SecurityKind; name: string; severity: Severity; alerts: readonly SecurityAlert[] }

const bySeverity = (one: { severity: Severity }, other: { severity: Severity }): number => SEVERITIES.indexOf(one.severity) - SEVERITIES.indexOf(other.severity)

/** Os grupos pela severidade mais alta, depois os maiores, depois pelo nome; dentro deles, por severidade e número. */
export const groupsOf = (alerts: readonly SecurityAlert[]): AlertGroup[] =>
  [...Map.groupBy(alerts, one => one.group)]
    .map(([key, members]): AlertGroup => {
      const sorted = members.toSorted((one, other) => bySeverity(one, other) || one.number - other.number)
      const [first] = sorted

      return { key, kind: first!.kind, name: first!.groupName, severity: first!.severity, alerts: sorted }
    })
    .sort((one, other) => bySeverity(one, other) || other.alerts.length - one.alerts.length || one.name.localeCompare(other.name) || one.key.localeCompare(other.key))

/** O filtro da lista; vazio mostra todos os tipos. */
export type Filter = '' | SecurityKind
export const nextFilter = (filter: Filter): Filter => (filter === '' ? 'dependabot' : (KINDS[KINDS.indexOf(filter) + 1] ?? ''))
export const alertsIn = (kinds: Kinds, filter: Filter = ''): SecurityAlert[] => KINDS.filter(kind => filter === '' || kind === filter).flatMap(kind => kinds[kind].alerts)

export const countOf = (group: AlertGroup): string => (group.alerts.length === 1 ? '1 alerta' : `${group.alerts.length} alertas`)

// ── Resumo ──────────────────────────────────────────────────────────────────

/** As duas severidades mais altas; `?` diz que algum tipo falhou, e `✓` só vale com os três lidos. */
export const summaryOf = (kinds: Kinds): { text: string; tone: ToneName } => {
  const alerts = alertsIn(kinds)
  const hasFailed = KINDS.some(kind => kinds[kind].fault !== undefined)
  if (alerts.length === 0) return hasFailed ? { text: '?', tone: 'warn' } : { text: '✓', tone: 'ok' }
  const found = SEVERITIES.map(severity => ({ severity, count: alerts.filter(one => one.severity === severity).length })).filter(one => one.count > 0)
  const parts = found.slice(0, 2).map(({ severity, count }) => `${count} ${SEVERITY_SHORT[severity]}`)

  return { text: `⚠ ${[...parts, ...(hasFailed ? ['?'] : [])].join(' · ')}`, tone: found[0]?.severity === 'critical' || found[0]?.severity === 'high' ? 'bad' : 'warn' }
}

// ── Vínculos ────────────────────────────────────────────────────────────────

/** As changes que citam um alerta. */
export type AlertLink = { active: readonly string[]; archived: readonly string[] }
export type Links = ReadonlyMap<string, AlertLink>

export const linksOf = (changes: readonly { name: string; alerts: readonly string[] }[], archived: readonly { name: string; date: string; alerts: readonly string[] }[]): Links => {
  const all = new Map<string, { active: string[]; archived: string[] }>()
  const at = (id: string) => {
    const link = all.get(id) ?? { active: [], archived: [] }
    all.set(id, link)

    return link
  }
  for (const { name, alerts } of changes) for (const id of alerts) at(id).active.push(name)
  for (const { name, alerts } of archived.toSorted((one, other) => one.date.localeCompare(other.date))) for (const id of alerts) at(id).archived.push(name)
  for (const link of all.values()) link.active.sort()

  return all
}

/** `⇐ fix-vitest`; duas ativas no mesmo alerta são um aviso; as arquivadas só aparecem sem nenhuma ativa. */
export const alertLinkOf = (links: Links, id: string): { text: string; tone: ToneName } | undefined => {
  const link = links.get(id)
  if (link === undefined) return undefined
  if (link.active.length > 1) return { text: `${link.active.length} changes: ${link.active.join(', ')}`, tone: 'warn' }
  if (link.active.length === 1) return { text: `⇐ ${link.active[0]}`, tone: 'link' }

  return { text: `⇐ ${link.archived.at(-1)} (arquivada)`, tone: 'dim' }
}

/** As changes ativas que citam algum alerta do grupo. */
export const changesOf = (links: Links, group: AlertGroup): string[] => [...new Set(group.alerts.flatMap(one => links.get(one.id)?.active ?? []))]
/** `⇐ fix-vitest 1/2`: cada change e quantos alertas do grupo ela cobre. */
export const groupLinkOf = (links: Links, group: AlertGroup): { text: string; tone: ToneName } | undefined => {
  const covered = (which: keyof AlertLink, name: string) => `${group.alerts.filter(one => links.get(one.id)?.[which].includes(name)).length}/${group.alerts.length}`
  const active = changesOf(links, group)
  if (active.length > 0) return { text: `⇐ ${active.map(name => `${name} ${covered('active', name)}`).join(', ')}`, tone: 'link' }
  const old = [...new Set(group.alerts.flatMap(one => links.get(one.id)?.archived ?? []))]

  return old.length === 0 ? undefined : { text: `⇐ ${old.map(name => `${name} (arquivada) ${covered('archived', name)}`).join(', ')}`, tone: 'dim' }
}

// ── Páginas ─────────────────────────────────────────────────────────────────

/** A página dos alertas abertos de um tipo, ou só dos de um grupo. */
export const pageOf = (web: string, kind: SecurityKind, group?: Pick<AlertGroup, 'key'>): string => {
  const base = `${web}/security/${kind}`
  if (group === undefined) return base
  const value = group.key.slice(kind.length + 1)
  if (kind === 'dependabot') return `${base}?q=${encodeURIComponent(`is:open package:${value.slice(value.indexOf('/') + 1)}`)}`

  return `${base}?query=${encodeURIComponent(`is:open ${kind === 'code-scanning' ? 'rule' : 'secret-type'}:${value}`)}`
}
