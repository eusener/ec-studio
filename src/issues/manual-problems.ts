// issues/manual-problems.ts: os problemas do Manual Técnico como as Issues os listam: a ordem, a
// identidade de cada um, que a issue dele leva numa marca oculta, e o rascunho dessa issue. A marca é a
// mesma do ec-studio do Claude Code: uma issue criada por um é reconhecida no outro. Só funções puras.
import type { LabelDef, LabelledIssue } from '../forge/types.ts'
import type { ManualPanel } from '../project/manual.ts'
import { URGENCIES } from './urgency.ts'

export type Urgency = (typeof URGENCIES)[number]
export type ProblemRow = {
  /** `<módulo>:<12 hex>` */
  id: string
  module: string
  title: string
  file: string
  urgency: Urgency
  text: string
  evidence: string
}
export type ProblemLink = { number: number; isOpen: boolean }

const MAX_TITLE = 256
export const MANUAL_LABEL: LabelDef = { name: 'manual-tecnico', color: '5319E7', description: 'Problema do manual técnico' }
const URGENCY_LABELS: Readonly<Record<Urgency, LabelDef>> = {
  Crítica: { name: 'Crítica', color: 'B60205', description: 'Urgência crítica (manual técnico)' },
  Alta: { name: 'Alta', color: 'D93F0B', description: 'Urgência alta (manual técnico)' },
  Média: { name: 'Média', color: 'FBCA04', description: 'Urgência média (manual técnico)' },
  Baixa: { name: 'Baixa', color: 'C5DEF5', description: 'Urgência baixa (manual técnico)' },
}
/** Os rótulos da issue de um problema, na ordem em que são conferidos. */
export const labelsOf = (urgency: Urgency): readonly LabelDef[] => [MANUAL_LABEL, URGENCY_LABELS[urgency]]

// ── Identidade ──────────────────────────────────────────────────────────────

/** O texto pelo qual um problema é conhecido. */
export const normalizeProblem = (text: string): string => text.normalize('NFC').replace(/\s+/g, ' ').trim()

/** FNV-1a de 64 bits sobre o UTF-8 do texto, em 16 dígitos hexadecimais. */
export const fnv64 = (text: string): string => {
  let hash = 0xcbf29ce484222325n
  for (const byte of new TextEncoder().encode(text)) hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n)

  return hash.toString(16).padStart(16, '0')
}

/** `order` conta o mesmo texto no módulo: 1 no primeiro. */
export const problemId = (module: string, text: string, order = 1): string =>
  `${module}:${fnv64(`${normalizeProblem(text)}${order > 1 ? `\n#${order}` : ''}`).slice(0, 12)}`

const ID = /^\d{2,}:[0-9a-f]{12}$/
/** A linha oculta no fim do corpo da issue. */
export const markOf = (id: string): string => `<!-- ec-studio:manual-problema ${id} -->`
/** O que a marca e a linha em branco antes dela somam ao corpo. */
export const MARK_ROOM = `\n\n${markOf('00:000000000000')}`.length

/** A ligação de cada problema: a aberta de menor número; sem aberta, a fechada de maior. */
export const linksOf = (listed: readonly LabelledIssue[]): Readonly<Record<string, ProblemLink>> => {
  const links: Record<string, ProblemLink> = {}

  for (const { number, isOpen, body } of listed) {
    for (const [, id = ''] of body.matchAll(/<!--\s*ec-studio:manual-problema (\d{2,}:[0-9a-f]{12})\s*-->/g)) {
      const now = links[id]
      if (now === undefined || (isOpen ? !now.isOpen || number < now.number : !now.isOpen && number > now.number)) links[id] = { number, isOpen }
    }
  }

  return links
}

// ── A lista e o rascunho ────────────────────────────────────────────────────

/** Todos os problemas: por urgência, depois por módulo, depois na ordem do manual. */
export const problemsOf = (panel: ManualPanel): ProblemRow[] => {
  const seen = new Map<string, number>()
  // A ordem do mesmo texto no módulo é a do manual, em qualquer urgência.
  const rows = panel.modulos.flatMap(({ num, titulo, arquivo, problemas }) =>
    Object.entries(problemas ?? {}).flatMap(([urgency, problems]) =>
      problems.map(({ txt, evid }): ProblemRow => {
        const key = `${num}\n${normalizeProblem(txt)}`
        const order = (seen.get(key) ?? 0) + 1
        seen.set(key, order)

        return { id: problemId(num, txt, order), module: num, title: titulo, file: arquivo, urgency: urgency as Urgency, text: txt, evidence: evid }
      }),
    ),
  )

  return rows
    .filter(row => URGENCIES.includes(row.urgency) && ID.test(row.id))
    .sort((one, other) => URGENCIES.indexOf(one.urgency) - URGENCIES.indexOf(other.urgency) || Number(one.module) - Number(other.module))
}

export const matchesProblem = (row: ProblemRow, typed: string): boolean => {
  const wanted = typed.trim().toLowerCase()

  return [row.text, row.evidence, row.module, row.urgency].some(one => one.toLowerCase().includes(wanted))
}

/** Num bloco de código, menções, referências e HTML não valem. A cerca é maior que qualquer uma de dentro. */
const fenced = (text: string): string => {
  const fence = '`'.repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map(run => run[0].length + 1)))

  return `${fence}text\n${text}\n${fence}`
}

export const problemTitle = (text: string): string => {
  const line = text.replace(/\s+/g, ' ').trim()

  return line.length > MAX_TITLE ? `${line.slice(0, MAX_TITLE - 1)}…` : line
}

/** O título, uma linha em branco e o corpo, como o campo da issue nova os recebe. */
export const problemDraft = (row: ProblemRow): string =>
  [
    problemTitle(row.text),
    '',
    `**Urgência:** ${row.urgency}`,
    `**Módulo:** ${row.module} · ${row.title}`,
    `**Manual:** \`manual_tecnico/modulos/${row.file}\``,
    '',
    '**Problema:**',
    '',
    fenced(row.text),
    '',
    '**Evidência:**',
    '',
    fenced(row.evidence),
  ].join('\n')
