// files/badges.ts: o estado git de um arquivo, e o pior entre os arquivos de uma pasta.
import { isConflict } from '../git/commands.ts'
import type { Change } from '../types.ts'
import type { ToneName } from '../ui-kit.ts'

export type Badge = { mark: string; tone: ToneName }

/** Do mais grave ao menos grave. */
const CONFLICT: Badge = { mark: '!', tone: 'bad' }
const DELETED: Badge = { mark: 'D', tone: 'bad' }
const MODIFIED: Badge = { mark: 'M', tone: 'warn' }
const NEW: Badge = { mark: 'N', tone: 'ok' }
const STAGED: Badge = { mark: 'S', tone: 'ok' }
const IGNORED: Badge = { mark: 'I', tone: 'dim' }
const RANK = [CONFLICT, DELETED, MODIFIED, NEW, STAGED, IGNORED]

export const badgeOf = (change: Change): Badge => {
  if (isConflict(change)) return CONFLICT
  if (change.x === 'D' || change.y === 'D') return DELETED
  if (change.x === '?') return NEW
  if (change.y !== ' ') return MODIFIED

  return change.x === 'A' ? NEW : STAGED
}

/** Se o caminho, ou uma pasta acima dele, está entre os ignorados (`pasta/`). */
const isIgnored = (path: string, ignored: readonly string[]): boolean =>
  ignored.some(one => (one.endsWith('/') ? `${path}/`.startsWith(one) : path === one))

export const fileBadge = (path: string, changes: readonly Change[], ignored: readonly string[]): Badge | undefined => {
  const change = changes.find(one => one.path === path)

  return change !== undefined ? badgeOf(change) : isIgnored(path, ignored) ? IGNORED : undefined
}

export const folderBadge = (path: string, changes: readonly Change[], ignored: readonly string[]): Badge | undefined => {
  const found = new Set(changes.filter(one => one.path.startsWith(`${path}/`)).map(badgeOf))

  return RANK.find(one => found.has(one)) ?? (isIgnored(path, ignored) ? IGNORED : undefined)
}
