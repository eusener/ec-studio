// tabs.ts: as 5 abas unificadas do ec-studio e seus atalhos <leader>.
import type { SpecSubTab, Tab } from './types.ts'

export type TabDef = {
  readonly tab: Tab
  readonly label: string
  readonly short: string
  readonly chord: string
  readonly digit: string
}

export const TABS: readonly TabDef[] = [
  { tab: 'files', label: 'Arquivos', short: 'Arq', chord: '<leader>1', digit: '1' },
  { tab: 'diff', label: 'Diffs', short: 'Dif', chord: '<leader>2', digit: '2' },
  { tab: 'git', label: 'Git', short: 'Git', chord: '<leader>3', digit: '3' },
  { tab: 'spec', label: 'Specs', short: 'Spc', chord: '<leader>4', digit: '4' },
  { tab: 'project', label: 'Projeto', short: 'Prj', chord: '<leader>5', digit: '5' },
]

export const SPEC_SUBS: readonly { readonly sub: SpecSubTab; readonly label: string; readonly short: string }[] = [
  { sub: 'changes', label: 'Changes', short: 'Chg' },
  { sub: 'detail', label: 'Detalhe', short: 'Det' },
  { sub: 'docs', label: 'Docs', short: 'Doc' },
  { sub: 'deps', label: 'Deps', short: 'Dep' },
]

export const ENTER_CHORD = '<leader>0'
export const WORKBENCH_CHORD = '<leader>w'
export const SIDEBAR_CHORD = '<leader>i'

export const TAB_DIGITS = `1-${TABS.length}`
export const RUN_CHORDS = `<leader>1-${TABS.length}`
export const labelsOf = (defs: readonly TabDef[]): string => defs.map(def => def.label).join(' · ')

/** Formats `<leader>x` into a compact human hint (`^x x`). */
export const formatChord = (chord: string): string => chord.replace(/^<leader>/, '^x ')
