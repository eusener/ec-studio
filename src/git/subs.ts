// git/subs.ts: as sub-abas da aba Git além de Status, na ordem delas. Só aparecem as registradas aqui.
import type { Ci } from '../ci/actions.ts'
import { ciSub, markOf } from '../ci/view.ts'
import type { Security } from '../security/state.ts'
import { securitySub } from '../security/view.ts'
import type { Repo } from '../types.ts'
import type { GitSub } from './tab.ts'

export const GIT_SUBS: ((on: { ci: Ci; security: Security; repo: Repo }) => GitSub)[] = [({ ci }) => ciSub(ci), ({ ci, security, repo }) => securitySub(security, repo, () => markOf(ci))]
