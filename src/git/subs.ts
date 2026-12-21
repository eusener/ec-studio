// git/subs.ts: as sub-abas da aba Git além de Status, na ordem delas. Só aparecem as registradas aqui.
import type { Ci } from '../ci/actions.ts'
import { ciSub } from '../ci/view.ts'
import type { GitSub } from './tab.ts'

export const GIT_SUBS: ((on: { ci: Ci }) => GitSub)[] = [({ ci }) => ciSub(ci)]
