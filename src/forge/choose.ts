// forge/choose.ts: as duas perguntas sobre o provedor, iguais nas Issues e no CI: o remoto e o tipo de
// um host próprio.
import type { Ui } from '../pane/ui.ts'
import { HOST_KINDS } from './detect.ts'
import type { HostKind } from './detect.ts'
import type { Forge } from './types.ts'

export const askKind = (ui: Ui, name: string, forge: Forge | undefined, choose: (kind: HostKind) => unknown): void =>
  ui.openMenu({
    at: ui.cursor(),
    title: `Qual é o tipo de ${name}?`,
    items: HOST_KINDS.map(({ kind, label }) => ({ key: `kind:${kind}`, label, ...(forge?.kind === kind ? { hint: 'atual' } : {}), run: () => choose(kind) })),
  })

export const askRemote = (ui: Ui, what: string, remotes: readonly string[], forge: Forge | undefined, choose: (name: string) => unknown): void =>
  ui.openMenu({
    at: ui.cursor(),
    title: `De qual remoto ${what}?`,
    items: remotes.map(name => ({ key: `remote:${name}`, label: name, ...(forge?.remote === name ? { hint: 'atual' } : {}), run: () => choose(name) })),
  })
