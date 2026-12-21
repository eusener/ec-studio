// tests/security-base.ts: a sub-aba Segurança sobre o GitHub de mentira de manual-base.ts, com as
// respostas gravadas do `gh api`.
import type { Ran } from '../src/exec.ts'
import type { SecurityKind } from '../src/security/group.ts'
import { recorded } from './forge-base.ts'
import { fakeHub, open } from './manual-base.ts'
import type { Given as Opened, HubCall } from './manual-base.ts'

export const SECRET = 'ghp_SEGREDODETESTE0000000000000000000000'
export const said = (stdout: string): Ran => ({ exitCode: 0, stdout, stderr: '' })
/** A saída do `gh` para os alertas dados, um JSON por linha. */
export const linesOf = (...alerts: readonly object[]): Ran => said(alerts.map(one => `${JSON.stringify(one)}\n`).join(''))
export const dep = (number: number, more: object = {}) => ({
  number, html_url: `https://github.com/acme/app/security/dependabot/${number}`, severity: 'medium', ecosystem: 'npm', package: 'vitest', manifest: `p${number}/package.json`, scope: 'development',
  ghsa: 'GHSA-aaaa', cve: null, cvss: 5.9, range: '< 4', patched: '4.0.0', summary: 'Resumo', description: 'Descrição', ...more,
})
export const code = (number: number, more: object = {}) => ({
  number, html_url: `https://github.com/acme/app/security/code-scanning/${number}`, rule: 'js/sql-injection', rule_name: 'js/sql-injection', rule_description: 'Consulta montada com texto de fora', security_severity: 'high',
  tool: 'CodeQL', path: `src/${number}.ts`, line: number, message: 'Mensagem', ...more,
})
export const secret = (number: number, more: object = {}) => ({
  number, html_url: `https://github.com/acme/app/security/secret-scanning/${number}`, secret_type: 'github_personal_access_token', secret_type_display_name: 'GitHub Personal Access Token',
  validity: 'active', push_protection_bypassed: false, created_at: '2026-12-01T10:00:00Z', ...more,
})
export const NONE = said('')

type Answer = Ran | Promise<Ran>
export type Answers = Record<SecurityKind, Answer> & { locations: (number: number) => Answer }
export const RECORDED = (): Answers => ({
  dependabot: recorded('sintetico-github-security-dependabot-open'),
  'code-scanning': recorded('sintetico-github-security-code-scanning'),
  'secret-scanning': recorded('sintetico-github-security-secret-scanning'),
  locations: () => recorded('sintetico-github-security-locations'),
})
export const QUIET = (more: Partial<Answers> = {}): Answers => ({ dependabot: NONE, 'code-scanning': NONE, 'secret-scanning': NONE, locations: () => NONE, ...more })

/** Uma change, ativa ou arquivada, que cita alertas. */
export const citing = (name: string, alerts: readonly string[], date = ''): Record<string, string> => ({
  [`/app/openspec/changes/${date === '' ? name : `archive/${date}-${name}`}/INTENT.md`]: `---\nchange: ${name}\nalerts: [${alerts.join(', ')}]\n---\n# Intent: ${name}\n`,
})

const pathOf = ({ argv }: HubCall): string => argv.find(word => word.startsWith('repos/')) ?? ''
export type Given = Opened & { answers?: Answers; /** Fica na sub-aba Status. */ isStatus?: boolean }
export const onSecurity = async ({ answers = RECORDED(), isStatus = false, hub = fakeHub(), ...given }: Given = {}) => {
  hub.on ??= call => {
    const [, kind, number] = /^repos\/acme\/app\/([\w-]+)\/alerts(?:\/(\d+)\/locations)?\?/.exec(pathOf(call)) ?? []
    if (kind === undefined) return undefined

    return number === undefined ? answers[kind as SecurityKind] : answers.locations(Number(number))
  }
  const made = await open({ isDocked: true, ...given, hub })
  await made.key('3')
  if (!isStatus) await made.key(']', ']')

  const { text } = made

  return Object.assign(made, {
    // As linhas do painel não têm espaço entre as células; `text` põe um.
    text: () => text().replace(/ {2}·/g, ' ·'),
    answers,
    /** As listas de alertas pedidas ao GitHub, e os locais. */
    reads: () => hub.calls.filter(one => /\/alerts\?/.test(pathOf(one))).length,
    places: () => hub.calls.filter(one => pathOf(one).includes('/locations?')).length,
    badge: () => made.studio.subs().find(one => one.label === 'Segurança')?.badge?.text,
    prompt: () => made.fake.prompt.text,
    /** Leva o cursor, com `j`, à linha com o texto. */
    goTo: async (key: string) => {
      for (let step = 0; step < 60 && made.studio.cursor() !== key; step++) await made.key('j')
      if (made.studio.cursor() !== key) throw new Error(`o cursor não chegou a ${key}`)
    },
  })
}
export type Security = Awaited<ReturnType<typeof onSecurity>>
export { recorded }
