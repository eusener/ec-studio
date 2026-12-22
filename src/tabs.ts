// tabs.ts: as abas, as sub-abas e o mapa único de teclas. Daqui saem as camadas de teclas do
// OpenCode, o rodapé, a ajuda e a tabela do README.
import type { SpecSubTab, Tab } from './types.ts'

export type TabDef = { readonly tab: Tab; readonly label: string; readonly short: string }

export const TABS: readonly TabDef[] = [
  { tab: 'files', label: 'Arquivos', short: 'Arq' },
  { tab: 'diff', label: 'Diffs', short: 'Dif' },
  { tab: 'git', label: 'Git', short: 'Git' },
  { tab: 'spec', label: 'Specs', short: 'Spc' },
  { tab: 'project', label: 'Projeto', short: 'Prj' },
  { tab: 'tests', label: 'Testes', short: 'Tst' },
]

export const SPEC_SUBS: readonly { readonly sub: SpecSubTab; readonly label: string }[] = [
  { sub: 'changes', label: 'Changes' },
  { sub: 'detail', label: 'Detalhe' },
  { sub: 'docs', label: 'Docs' },
  { sub: 'deps', label: 'Deps' },
  { sub: 'issues', label: 'Issues' },
]

/** A partir daqui, a linha das abas mostra os rótulos longos. */
export const LONG_LABELS = 60
/** Abaixo disto, o Workbench empilha a lista e o detalhe. */
export const TWO_COLUMNS = 100
/** O painel abre sozinho a partir desta largura do terminal. */
export const AUTO_OPEN = 144
/** Abaixo disto, o OpenCode mostra qualquer painel em tela cheia. */
export const DOCKABLE = 108

/** O único acorde do prompt. A pessoa o troca pela opção `enterKey` do plugin. */
export const ENTER_COMMAND = 'ec-studio.enter'
export const ENTER_BIND = '<leader>j'

export const TAB_DIGITS = `1-${TABS.length}`

/** `<leader>j` ou `ctrl+x j` como `^x j`. */
export const formatChord = (chord: string): string => chord.replace('<leader>', '^x ').replace(/ctrl\+/g, '^')

export type KeyDef = {
  readonly id: string
  /** A primeira é a que os textos mostram; as outras são sinônimos. */
  readonly keys: readonly string[]
  readonly label: string
  /** O que a ajuda diz, quando o rótulo não basta. */
  readonly help?: string
}

export const COMMON_KEYS: readonly KeyDef[] = [
  { id: 'down', keys: ['j', 'down'], label: 'desce' },
  { id: 'up', keys: ['k', 'up'], label: 'sobe' },
  { id: 'open', keys: ['l', 'right', 'return'], label: 'aciona' },
  { id: 'back', keys: ['h', 'left', 'backspace'], label: 'volta' },
  { id: 'ends', keys: ['g'], label: 'topo/fim' },
  { id: 'sub-prev', keys: ['['], label: 'sub-aba anterior' },
  { id: 'sub-next', keys: [']'], label: 'próxima sub-aba' },
  { id: 'page-down', keys: ['pagedown'], label: 'rola o texto' },
  { id: 'page-up', keys: ['pageup'], label: 'rola de volta' },
  { id: 'workbench', keys: ['.'], label: 'workbench' },
  { id: 'refresh', keys: ['r'], label: 'atualiza' },
  { id: 'collapse', keys: ['-'], label: 'recolhe' },
  { id: 'quit', keys: ['q'], label: 'fecha o workbench' },
  { id: 'leave', keys: ['escape'], label: 'volta ao prompt' },
  { id: 'help', keys: ['0'], label: 'ajuda' },
]

const FILE_KEYS: readonly KeyDef[] = [
  { id: 'filter', keys: ['f'], label: 'filtro' },
  { id: 'helix', keys: ['e'], label: 'helix' },
  { id: 'agent', keys: ['y', '@'], label: 'agente' },
]

export const TAB_KEYS: Readonly<Record<Tab, readonly KeyDef[]>> = {
  files: FILE_KEYS,
  diff: FILE_KEYS,
  git: [
    { id: 'discard', keys: ['x'], label: 'descartar' },
    { id: 'continue', keys: ['o'], label: 'continuar' },
    { id: 'abort', keys: ['z'], label: 'abortar/remover', help: 'aborta a operação, ou remove a worktree do cursor' },
    { id: 'commit', keys: ['c'], label: 'commit' },
    { id: 'message', keys: ['i'], label: 'mensagem' },
    { id: 'generate', keys: ['m'], label: 'gerar', help: 'gera a mensagem do commit; com um merge à espera, a do merge' },
    { id: 'stage-all', keys: ['a'], label: 'stage' },
    { id: 'unstage-all', keys: ['u'], label: 'unstage' },
    { id: 'push', keys: ['s'], label: 'push' },
    { id: 'fetch', keys: ['t'], label: 'fetch' },
    { id: 'pull', keys: ['p'], label: 'pull' },
    { id: 'stash', keys: ['w'], label: 'stash' },
    { id: 'new', keys: ['n'], label: 'nova branch', help: 'nova branch; nas Worktrees, nova worktree' },
    { id: 'switch', keys: ['b'], label: 'trocar' },
    { id: 'merge', keys: ['v'], label: 'merge/rebase', help: 'num branch: merge, rebase e cherry-pick; num arquivo: histórico e blame' },
    { id: 'delete', keys: ['d'], label: 'deletar branch', help: 'deleta o branch do cursor; num remoto, apaga lá' },
    { id: 'helix', keys: ['e'], label: 'helix' },
    { id: 'agent', keys: ['y', '@'], label: 'agente', help: 'num arquivo: pede a revisão ou a resolução; fora deles, numa operação: resolver tudo ou revisar o merge' },
  ],
  spec: [
    { id: 'edit', keys: ['i'], label: 'editar' },
    { id: 'helix', keys: ['e'], label: 'helix', help: 'abre o documento no Helix; nas Issues, a issue com os comentários' },
    { id: 'reconcile', keys: ['s'], label: 'reconciliar' },
    { id: 'apply', keys: ['x'], label: 'executar', help: 'executa a change; nas Issues, fecha a issue de uma change arquivada' },
    { id: 'review', keys: ['v'], label: 'revisar' },
    { id: 'validate', keys: ['y'], label: 'validar' },
    { id: 'archive', keys: ['z'], label: 'arquivar' },
    { id: 'branch', keys: ['b'], label: 'branch' },
    { id: 'new', keys: ['n'], label: 'nova change', help: 'propõe uma nova change; numa issue, põe no prompt o pedido de uma change para ela' },
    { id: 'filter', keys: ['f'], label: 'filtro', help: 'filtra as changes; nas Issues, por título ou número' },
    { id: 'new-issue', keys: ['a'], label: 'nova issue', help: 'nova issue; o segundo a, depois do Enter, publica' },
    { id: 'browse', keys: ['o'], label: 'abrir', help: 'abre a issue no navegador' },
    { id: 'comment', keys: ['c'], label: 'comentar', help: 'comenta na issue; o segundo c, depois do Enter, publica' },
    { id: 'remote', keys: ['t'], label: 'remoto', help: 'escolhe o remoto de onde vêm as issues' },
    { id: 'host-kind', keys: ['p'], label: 'tipo do host', help: 'diz se um host próprio é GitLab ou Gitea' },
    { id: 'problems', keys: ['m'], label: 'problemas do manual', help: 'nas Issues: os problemas do manual técnico, quando o projeto tem um' },
  ],
  project: [],
  tests: [
    { id: 'all', keys: ['t'], label: 'todos', help: 'roda todos os testes' },
    { id: 'file', keys: ['a'], label: 'arquivo', help: 'roda os testes do arquivo do cursor, em Execução e Lentos' },
    { id: 'failed', keys: ['x'], label: 'falhados', help: 'roda só os que falharam na última execução' },
    { id: 'coverage', keys: ['c'], label: 'cobertura', help: 'roda todos os testes com cobertura' },
    { id: 'filter', keys: ['f'], label: 'filtro', help: 'filtra a lista da sub-aba' },
    { id: 'helix', keys: ['e'], label: 'helix', help: 'abre no Helix o arquivo do cursor' },
    { id: 'agent', keys: ['y', '@'], label: 'agente', help: 'põe no prompt a falha do cursor, pedindo a causa e a correção' },
  ],
}

/** As teclas da aba Specs que valem na sub-aba Issues; `issues/state.ts` tem uma ação para cada. */
export const ISSUE_ACTIONS = ['helix', 'new', 'browse', 'comment', 'apply', 'filter', 'new-issue', 'remote', 'host-kind', 'problems'] as const
export type IssueActionId = (typeof ISSUE_ACTIONS)[number]

/** As da sub-aba CI, da aba Git: valem no lugar das da aba. */
export const CI_KEYS: readonly KeyDef[] = [
  { id: 'log', keys: ['v'], label: 'log', help: 'mostra o log do job' },
  { id: 'agent', keys: ['y', '@'], label: 'agente', help: 'põe no prompt o pedido de corrigir a falha, com o log à mostra' },
  { id: 'rerun', keys: ['a'], label: 'rodar de novo', help: 'roda de novo o run inteiro; no GitLab, cria uma pipeline nova' },
  { id: 'rerun-failed', keys: ['s'], label: 'só os que falharam', help: 'roda de novo só os jobs que falharam' },
  { id: 'cancel', keys: ['x'], label: 'cancelar', help: 'cancela o run em andamento' },
  { id: 'dispatch', keys: ['d'], label: 'disparar', help: 'escolhe e dispara um workflow na branch atual; no GitLab, uma pipeline' },
  { id: 'history', keys: ['t'], label: 'histórico', help: 'os últimos runs de um workflow, de qualquer branch' },
  { id: 'artifacts', keys: ['b'], label: 'artefatos', help: 'os artefatos do run aberto; l baixa' },
  { id: 'workflows', keys: ['w'], label: 'workflows', help: 'liga e desliga workflows' },
  { id: 'cache', keys: ['c'], label: 'cache', help: 'o cache do CI; l apaga' },
  { id: 'browse', keys: ['o'], label: 'navegador', help: 'abre o run ou o job no navegador' },
  { id: 'host-kind', keys: ['p'], label: 'tipo do host', help: 'diz se um host próprio é GitLab ou Gitea' },
]

/** As da sub-aba Manual, da aba Projeto. */
export const MANUAL_KEYS: readonly KeyDef[] = [
  { id: 'update', keys: ['u'], label: 'atualizar', help: 'põe no prompt o pedido de atualizar o módulo do cursor; fora de um, os desatualizados' },
  { id: 'new-module', keys: ['n'], label: 'novo módulo', help: 'põe no prompt o pedido de um módulo novo' },
  { id: 'benchmark', keys: ['b'], label: 'benchmark', help: 'põe no prompt o pedido do benchmark de uma change' },
  { id: 'create', keys: ['c'], label: 'criar manual', help: 'sem manual: põe no prompt o pedido de criar um' },
  { id: 'index', keys: ['i'], label: 'índice', help: 'regenera o index.html (dois toques)' },
  { id: 'browse', keys: ['o'], label: 'abrir', help: 'abre no navegador a página do cursor, ou o índice' },
]

/** As da sub-aba Segurança, da aba Git. */
export const SECURITY_KEYS: readonly KeyDef[] = [
  { id: 'new-change', keys: ['n'], label: 'nova change', help: 'põe no prompt o pedido de corrigir o grupo do cursor: análise de segurança e change' },
  { id: 'browse', keys: ['o'], label: 'navegador', help: 'abre no navegador o alerta, ou os do grupo' },
  { id: 'filter', keys: ['t'], label: 'filtro', help: 'mostra todos, só Dependabot, só code scanning ou só secret scanning' },
]

/** As da lista de problemas do manual, dentro das Issues. */
export const PROBLEM_KEYS: readonly KeyDef[] = [
  { id: 'new-issue', keys: ['a'], label: 'nova issue', help: 'abre a issue do problema; o segundo a, depois do Enter, publica' },
  { id: 'browse', keys: ['o'], label: 'página', help: 'abre no navegador a página do módulo' },
  { id: 'filter', keys: ['f'], label: 'filtro', help: 'filtra por texto, evidência, módulo ou urgência' },
  { id: 'problems', keys: ['m'], label: 'issues', help: 'volta às issues, como o h' },
  { id: 'bulk', keys: ['i'], label: 'criar em lote', help: 'cria as issues dos problemas visíveis sem issue (dois toques)' },
]

const KEY_NAMES: Readonly<Record<string, string>> = {
  return: 'Enter', backspace: 'Backspace', escape: 'esc', down: '↓', up: '↑', right: '→', left: '←',
  pagedown: 'PgDn', pageup: 'PgUp',
}

export const keyName = (key: string): string => KEY_NAMES[key] ?? key

/** Todas as teclas soltas do painel, sem repetir. */
export const ALL_KEYS: readonly string[] = [
  ...new Set([
    ...COMMON_KEYS.flatMap(def => def.keys),
    ...TABS.map((_, index) => String(index + 1)),
    ...[...Object.values(TAB_KEYS), CI_KEYS, SECURITY_KEYS, MANUAL_KEYS, PROBLEM_KEYS].flatMap(defs => defs.flatMap(def => def.keys)),
  ]),
]

const hit = (defs: readonly KeyDef[], key: string): KeyDef | undefined => defs.find(def => def.keys.includes(key))
export const commonKey = (key: string): KeyDef | undefined => hit(COMMON_KEYS, key)
export const areaKey = (defs: readonly KeyDef[], key: string): KeyDef | undefined => hit(defs, key)
