// prefs.ts: o que o painel lembra entre execuções, no armazenamento do próprio plugin.
import type { Host } from './host.ts'
import type { Tab } from './types.ts'

/** Só as sessões recolhidas por último são lembradas. */
export const MAX_COLLAPSED = 200

type Saved = { tab: Tab; collapsed: string[]; told: string[] }
export type Prefs = ReturnType<typeof createPrefs>

export const createPrefs = (host: Host) => {
  const [saved, change] = host.store<Saved>('prefs', { tab: 'files', collapsed: [], told: [] })

  return {
    tab: (): Tab => saved.tab,
    setTab: (tab: Tab) => void change(draft => void (draft.tab = tab)),
    isCollapsed: (session: string): boolean => saved.collapsed.includes(session),
    setCollapsed: (session: string, isCollapsed: boolean) =>
      void change(draft => {
        const others = draft.collapsed.filter(one => one !== session)
        draft.collapsed = isCollapsed ? [...others, session].slice(-MAX_COLLAPSED) : others
      }),
    /** Um aviso que só aparece uma vez na vida. */
    once: (key: string, tell: () => void) => {
      if (saved.told.includes(key)) return
      void change(draft => void draft.told.push(key))
      tell()
    },
  }
}
