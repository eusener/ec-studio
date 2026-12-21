// forge/index.ts: as operações das issues e do CI no provedor de cada repositório. Quem as usa nunca
// chama um CLI pelo nome.
import type { Host } from '../host.ts'
import type { CiOps } from './ci-types.ts'
import { giteaCi } from './gitea-ci.ts'
import { giteaIssues } from './gitea.ts'
import { githubCi } from './github-ci.ts'
import { githubIssues } from './github.ts'
import { gitlabCi } from './gitlab-ci.ts'
import { gitlabIssues } from './gitlab.ts'
import type { Forge, IssueOps } from './types.ts'

const ISSUES = { github: githubIssues, gitlab: gitlabIssues, gitea: giteaIssues } as const
const CI = { github: githubCi, gitlab: gitlabCi, gitea: giteaCi } as const

export const issuesOf = (host: Host, cwd: string, forge: Forge): IssueOps => ISSUES[forge.kind](host, cwd, forge)
export const ciOf = (host: Host, cwd: string, forge: Forge): CiOps => CI[forge.kind](host, cwd, forge)
