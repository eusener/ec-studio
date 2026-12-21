// issues/urgency.ts: a urgência de uma issue, tirada dos rótulos dela.
import type { Issue } from '../forge/types.ts'

export const URGENCIES = ['Crítica', 'Alta', 'Média', 'Baixa'] as const
/** O lugar das que não têm rótulo de urgência: depois de todas. */
export const NO_URGENCY: number = URGENCIES.length

const keyOf = (name: string): string => name.normalize('NFC').toLowerCase()
const PLACES: ReadonlyMap<string, number> = new Map(URGENCIES.map((name, at) => [keyOf(name), at]))

/** A mais alta entre os rótulos. Sem acento não conta; maiúsculas e a forma do Unicode não importam. */
export const urgencyOf = (labels: readonly string[]): number =>
  labels.reduce((best, label) => Math.min(best, PLACES.get(keyOf(label)) ?? NO_URGENCY), NO_URGENCY)

/** Por urgência; dentro dela, a atualizada por último primeiro, e no empate a de número maior. */
export const byUrgency = (issues: readonly Issue[]): Issue[] =>
  issues
    .map(issue => ({ issue, urgency: urgencyOf(issue.labels) }))
    .sort((one, other) => one.urgency - other.urgency || other.issue.updatedAt.localeCompare(one.issue.updatedAt) || other.issue.number - one.issue.number)
    .map(one => one.issue)
