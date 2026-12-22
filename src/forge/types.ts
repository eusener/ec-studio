// forge/types.ts: o que as issues têm em comum nos três provedores. Cada um cumpre `IssueOps` com o
// CLI dele: `gh`, `glab` ou `tea`.
import type { Ran } from '../exec.ts'

export type ForgeKind = 'github' | 'gitlab' | 'gitea'

export type Forge = {
  kind: ForgeKind
  /** Com a porta, quando não é a do protocolo. */
  host: string
  /** O remoto do git de onde ele saiu. */
  remote: string
  /** `<dono>/<repo>`, ou o caminho todo no GitLab. */
  repo: string
  /** O nome do login do `tea` para o host. */
  login: string
  scheme: 'http' | 'https'
}

/** Por que as issues não podem ser lidas; vazio quando podem. */
export type Failure = '' | 'no-cli' | 'no-login' | 'no-repo' | 'unknown-host' | 'disabled' | 'failed'

export type Issue = { number: number; title: string; labels: string[]; updatedAt: string; url: string }
/** Uma issue lida sozinha; `unknown` quando a consulta falhou sem dizer se ela existe. */
export type LinkedIssue = { number: number; title: string; state: 'open' | 'closed' | 'missing' | 'unknown'; url: string }

export type Failed = { error: string }
export type RepoView = { failure: Failure; error: string; repo: string }
export type Listed = { issues: Issue[]; hasMore: boolean }
/** Uma issue de um rótulo, com o corpo, em que fica a marca do problema de que ela saiu. */
export type LabelledIssue = { number: number; isOpen: boolean; body: string }
export type LabelDef = { readonly name: string; readonly color: string; readonly description: string }

export type IssueOps = {
  repo: () => Promise<RepoView>
  /** As abertas, das criadas por último para as mais antigas. */
  list: () => Promise<Listed | Failed>
  /** As do rótulo, abertas e fechadas; `hasMore` acima de MAX_LABELLED. */
  labelled: (label: string) => Promise<{ issues: LabelledIssue[]; hasMore: boolean } | Failed>
  view: (number: number) => Promise<LinkedIssue>
  body: (number: number) => Promise<{ text: string } | Failed>
  /** O texto, os rótulos e os comentários, em Markdown para ler. */
  read: (number: number) => Promise<{ text: string } | Failed>
  /** A página da issue, ou a das issues do repositório. */
  browse: (number?: number) => Promise<Ran>
  /** Vazio quando deu certo; senão, a primeira linha do erro. */
  comment: (number: number, body: string) => Promise<string>
  close: (number: number) => Promise<string>
  /** Cria uma vez só. Sem o número na resposta do CLI, ele vem 0. */
  create: (title: string, body: string, labels?: readonly string[]) => Promise<{ number: number } | Failed>
  /** Cria o rótulo só quando ele falta. Vazio quando ele existe no fim. */
  ensureLabel: (label: LabelDef) => Promise<string>
}
