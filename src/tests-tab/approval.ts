// tests-tab/approval.ts: os qualidade/config.json aprovados neste computador. Um repositório clonado
// não roda um comando que a pessoa não viu.
import type { Host } from '../host.ts'

/** Os hashes guardados por projeto; o 21º tira o mais antigo. */
export const MAX_APPROVED = 20

type Saved = { approved: Record<string, string[]> }
export type Approval = ReturnType<typeof createApproval>

/** Sem armazenamento, ou com ele ilegível, nada conta como aprovado. */
export const createApproval = (host: Host) => {
  let store: ReturnType<typeof host.store<Saved>> | undefined
  try {
    store = host.store<Saved>('tests', { approved: {} })
  } catch {
    store = undefined
  }
  const listOf = (saved: Saved | undefined, root: string): string[] => {
    const list: unknown = (saved?.approved as unknown as Record<string, unknown> | null | undefined)?.[root]

    return Array.isArray(list) ? list.filter(one => typeof one === 'string') : []
  }

  return {
    has: (root: string, hash: string): boolean => {
      try {
        return hash !== '' && listOf(store?.[0], root).includes(hash)
      } catch {
        return false
      }
    },
    add: async (root: string, hash: string): Promise<void> => {
      if (hash === '') return
      try {
        await store?.[1](draft => {
          const kept = [...listOf(draft, root).filter(one => one !== hash), hash].slice(-MAX_APPROVED)
          if (draft.approved === null || typeof draft.approved !== 'object' || Array.isArray(draft.approved)) draft.approved = { [root]: kept }
          else draft.approved[root] = kept
        })
      } catch {
        // Sem onde guardar, a próxima tecla pede de novo.
      }
    },
  }
}
