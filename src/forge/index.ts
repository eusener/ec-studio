// forge/index.ts: as operações das issues no provedor de cada repositório. Quem as usa nunca chama um
// CLI pelo nome.
import type { Host } from '../host.ts'
import { giteaIssues } from './gitea.ts'
import { githubIssues } from './github.ts'
import { gitlabIssues } from './gitlab.ts'
import type { Forge, IssueOps } from './types.ts'

const MAKERS = { github: githubIssues, gitlab: gitlabIssues, gitea: giteaIssues } as const

export const issuesOf = (host: Host, cwd: string, forge: Forge): IssueOps => MAKERS[forge.kind](host, cwd, forge)
