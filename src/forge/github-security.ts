// forge/github-security.ts: os alertas de segurança do GitHub, pelo `gh api` e o login da pessoa. O
// valor de um segredo nunca chega aqui: o próprio `gh` só devolve os campos das listas abaixo.
import type { Ran } from '../exec.ts'
import { isMissing } from '../exec.ts'
import type { Host } from '../host.ts'
import { MAX_ALERTS, alertsOf, locationsOf, objectsOf } from '../security/group.ts'
import type { Fault, SecretLocation, SecurityAlert, SecurityKind } from '../security/group.ts'

/** Os campos que o `gh` devolve de cada tipo. A de segredos é fechada, e não tem o valor dele. */
export const SECURITY_JQ: Readonly<Record<SecurityKind, string>> = {
  dependabot:
    '.[] | {number, html_url, severity: .security_advisory.severity, ecosystem: .dependency.package.ecosystem, package: .dependency.package.name, manifest: .dependency.manifest_path, scope: .dependency.scope, ghsa: .security_advisory.ghsa_id, cve: .security_advisory.cve_id, cvss: .security_advisory.cvss.score, range: .security_vulnerability.vulnerable_version_range, patched: .security_vulnerability.first_patched_version.identifier, summary: .security_advisory.summary, description: .security_advisory.description}',
  'code-scanning':
    '.[] | {number, html_url, rule: .rule.id, rule_name: .rule.name, rule_description: .rule.description, security_severity: .rule.security_severity_level, tool: .tool.name, path: .most_recent_instance.location.path, line: .most_recent_instance.location.start_line, message: .most_recent_instance.message.text}',
  'secret-scanning': '.[] | {number, html_url, secret_type, secret_type_display_name, validity, push_protection_bypassed, created_at}',
}
/** De um local, o tipo, o arquivo, a linha e o commit; nunca o conteúdo. */
export const LOCATIONS_JQ = '.[] | {type, path: .details.path, line: .details.start_line, commit: .details.commit_sha}'

/** O limite de cada leitura, com todas as páginas. */
export const SECURITY_MS = 60_000
/** Os locais lidos de um segredo. */
export const MAX_LOCATIONS = 20

const ACCEPT = ['-H', 'Accept: application/vnd.github+json']
export const securityArgv = (repo: string, kind: SecurityKind): string[] => ['gh', 'api', '--paginate', ...ACCEPT, `repos/${repo}/${kind}/alerts?state=open&per_page=100`, '--jq', SECURITY_JQ[kind]]
export const locationsArgv = (repo: string, number: number): string[] => ['gh', 'api', ...ACCEPT, `repos/${repo}/secret-scanning/alerts/${number}/locations?per_page=${MAX_LOCATIONS}`, '--jq', LOCATIONS_JQ]

/**
 * A causa de uma falha: o `gh` escreve `gh: <mensagem> (HTTP <n>)`. Do que ele disse só saem daqui a
 * causa e o status. As páginas lidas antes da que falhou ficam de fora: um advisory pode dizer "disabled".
 */
export const faultOf = (ran: Ran, kind: SecurityKind): Fault => {
  const body = objectsOf(ran.stdout).at(-1)
  const said = `${ran.stderr}\n${typeof body?.message === 'string' ? body.message : ''}`
  const status = Number(/\(HTTP (\d{3})\)/.exec(ran.stderr)?.[1] ?? (/^\d{3}$/.test(String(body?.status)) ? body?.status : 0))
  const isCode = kind === 'code-scanning'

  if (status === 429 || (status === 403 && /rate limit/i.test(said))) return { cause: 'rate-limit', status }
  if (status === 403 && /\b(SAML|SSO)\b/i.test(said)) return { cause: 'sso', status }
  if (/\bdisabled\b/i.test(said)) return { cause: 'disabled', status }
  if (isCode && status === 404 && /no analysis found/i.test(said)) return { cause: 'no-analysis', status }
  if (isCode && status === 403 && /Advanced Security/i.test(said)) return { cause: 'no-ghas', status }
  if (status === 403 || (status === 404 && /Not Found/i.test(said))) return { cause: 'no-permission', status }

  return { cause: ran.isLate === true ? 'timeout' : 'failed', status }
}

/** O `gh` não existe, ou não há login: vale para os três tipos. */
export type Blocked = 'no-cli' | 'no-login'
const blockedOf = (ran: Ran): Blocked | undefined => (isMissing(ran) ? 'no-cli' : ran.exitCode !== 0 && /gh auth login/i.test(ran.stderr) ? 'no-login' : undefined)

export type AlertsRead = { alerts: SecurityAlert[]; isCut: boolean } | { fault: Fault } | { blocked: Blocked }

/** Todos os alertas abertos de um tipo, até MAX_ALERTS; uma página que falha faz falhar o tipo inteiro. */
export const readAlerts = async (host: Pick<Host, 'process'>, cwd: string, repo: string, kind: SecurityKind): Promise<AlertsRead> => {
  const ran = await host.process.run(securityArgv(repo, kind), cwd, SECURITY_MS)
  const blocked = blockedOf(ran)
  if (blocked !== undefined) return { blocked }
  if (ran.exitCode !== 0) return { fault: faultOf(ran, kind) }
  const alerts = alertsOf(kind, ran.stdout)

  return { alerts: alerts.slice(0, MAX_ALERTS), isCut: alerts.length > MAX_ALERTS }
}

export const readLocations = async (host: Pick<Host, 'process'>, cwd: string, repo: string, number: number): Promise<{ locations: SecretLocation[] } | { fault: Fault }> => {
  const ran = await host.process.run(locationsArgv(repo, number), cwd, SECURITY_MS)

  return ran.exitCode === 0 ? { locations: locationsOf(ran.stdout).slice(0, MAX_LOCATIONS) } : { fault: faultOf(ran, 'secret-scanning') }
}
