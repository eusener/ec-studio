// project/manual.ts: o Manual Técnico do projeto como o manual.py da skill ec-studio-manual-tecnico o
// conta: a leitura, o que cada linha da sub-aba Manual tem por baixo e os pedidos que ela faz. O formato
// de manual_tecnico/ é o mesmo do ec-studio do Claude Code (skills/ORIGEM.md).
import { fileURLToPath } from 'node:url'

import { isMissing } from '../exec.ts'
import type { Ran } from '../exec.ts'
import type { System } from '../host.ts'
import { firstLine } from '../paths.ts'

export const MANUAL_SCRIPT = fileURLToPath(new URL('../../skills/ec-studio-manual-tecnico/scripts/manual.py', import.meta.url))
/** Quanto pode levar a leitura (`painel --json`) e a geração do índice. */
export const MANUAL_MS = 30_000
export const INDEX_MS = 120_000
/** O que um módulo custa ao agente, mais ou menos. */
const MODULE_MINUTES = 15
const MODULE_KTOKENS = 250
/** O texto dos campos de `n` e `b`. */
const MAX_FIELD_CHARS = 80
export const NO_PYTHON = 'o manual precisa do python3 3.9 ou mais novo'

export type Problem = { txt: string; evid: string }
export type ManualModule = {
  num: string
  titulo: string
  arquivo: string
  /** Os arquivos alterados desde a análise; null quando o git não acha o commit dela. */
  alteracoes: number | null
  alterados: { lado: string; arquivo: string }[]
  desatualizado: boolean
  pendente: boolean
  problemas: Record<string, Problem[]>
  avisos: string[]
}
export type ManualMessage = { txt: string; arquivo: string | null; linha: number | null }
/** A resposta de `painel --json`. */
export type ManualPanel = {
  raiz: string
  modulos: ManualModule[]
  criticos: (Problem & { modulos: string[] })[]
  benchmarks: { arquivo: string; data: string; titulo: string; resumo: string; destaques: string[] }[]
  contagem: Record<string, number>
  cobertura: { total: number; grupos: { grupo: string; arquivos: string[] }[] }
  validacao: { erros: ManualMessage[]; avisos: ManualMessage[] }
}

export type ManualRead = { kind: 'ok'; data: ManualPanel } | { kind: 'none' } | { kind: 'no-python' } | { kind: 'failed'; error: string }
type Called = Ran | 'late' | 'no-python'

// ── O script ────────────────────────────────────────────────────────────────

const OLD_PYTHON = ['python3', '-c', 'import sys; sys.exit(sys.version_info < (3, 9))']
/** A versão do python3 só se confere até dar certo uma vez. */
export const manualCaller = (system: System) => {
  let isGood = false

  return async (root: string, args: readonly string[], timeoutMs: number): Promise<Called> => {
    if (!isGood) {
      const ran = await system.process.run(OLD_PYTHON, root, 10_000)
      if (ran.isLate === true) return 'late'
      if (ran.exitCode !== 0) return 'no-python'
      isGood = true
    }
    const ran = await system.process.run(['python3', MANUAL_SCRIPT, ...args, '--raiz', root], root, timeoutMs)

    return ran.isLate === true ? 'late' : isMissing(ran) ? 'no-python' : ran
  }
}

/** A primeira linha do que o script disse. */
export const scriptError = (ran: Ran): string => firstLine(ran.stderr) || firstLine(ran.stdout) || `manual.py saiu com ${ran.exitCode}`

export const readOf = (ran: Ran): ManualRead => {
  if (ran.exitCode === 2) return { kind: 'none' }
  if (ran.exitCode !== 0) return { kind: 'failed', error: scriptError(ran) }
  try {
    const data = JSON.parse(ran.stdout) as ManualPanel | null
    if (Array.isArray(data?.modulos)) return { kind: 'ok', data }
  } catch {
    // Cai na resposta inesperada.
  }

  return { kind: 'failed', error: 'manual.py: resposta inesperada' }
}

// ── Os pedidos ──────────────────────────────────────────────────────────────

export const manualAsk = (mode: string): string => `use a skill ec-studio-manual-tecnico: ${mode}`

const tokensOf = (modules: number): string => {
  const thousands = MODULE_KTOKENS * modules
  const millions = thousands / 1000

  return thousands < 1000 ? `~${thousands} mil tokens` : `~${String(millions).replace('.', ',')} ${millions < 2 ? 'milhão' : 'milhões'} de tokens`
}
/** `(~30 min, ~500 mil tokens)` */
export const costOf = (modules: number): string => `(~${MODULE_MINUTES * modules} min, ${tokensOf(modules)})`

/** O texto de um campo, pronto para o prompt: numa linha, sem `/` no começo e curto. */
export const cleanField = (typed: string): string =>
  typed.replace(/\s+/g, ' ').trim().replace(/^[/\s]+/, '').slice(0, MAX_FIELD_CHARS).trim()

/** Um nome de arquivo ou de change sem pasta, e que não comece por `-` nem `.`. */
const isPlainName = (name: string): boolean => /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(name)
const isPage = (name: string): boolean => isPlainName(name) && name.endsWith('.html')

/** Uma change ativa, ou uma arquivada como `<data>-<nome>`, em alguma destas raízes. */
export const hasChange = async (system: System, roots: readonly string[], name: string): Promise<boolean> => {
  if (!isPlainName(name) || name === 'archive') return false
  for (const root of new Set(roots.filter(Boolean))) {
    if (await system.fs.exists(`${root}/openspec/changes/${name}`)) return true
    const archived = await system.fs.list(`${root}/openspec/changes/archive`).catch(() => [])
    if (archived.some(one => one.kind === 'dir' && /^\d{4}-\d{2}-\d{2}-/.test(one.name) && one.name.slice(11) === name)) return true
  }

  return false
}

// ── As linhas ───────────────────────────────────────────────────────────────

/** Uma linha da sub-aba, pela chave: `mod:05`, `crit:0`, `cob:src/`, `bench:x.html` ou `val:2`. */
const splitKey = (key: string): readonly [string, string] => {
  const at = key.indexOf(':')

  return [key.slice(0, Math.max(0, at)), key.slice(at + 1)]
}

/** Os erros antes dos avisos; o script já põe os segredos na frente. */
export const messagesOf = (data: ManualPanel): { message: ManualMessage; isError: boolean }[] => [
  ...data.validacao.erros.map(message => ({ message, isError: true })),
  ...data.validacao.avisos.map(message => ({ message, isError: false })),
]

export type Item =
  | { kind: 'mod'; module: ManualModule }
  | { kind: 'crit'; critical: ManualPanel['criticos'][number] }
  | { kind: 'cob'; group: ManualPanel['cobertura']['grupos'][number] }
  | { kind: 'bench'; bench: ManualPanel['benchmarks'][number] }
  | { kind: 'val'; message: ManualMessage; isError: boolean }

export const itemOf = (data: ManualPanel, key: string): Item | undefined => {
  const [kind, rest] = splitKey(key)
  const module = kind === 'mod' ? data.modulos.find(one => one.num === rest) : undefined
  const critical = kind === 'crit' ? data.criticos[Number(rest)] : undefined
  const group = kind === 'cob' ? data.cobertura.grupos.find(one => one.grupo === rest) : undefined
  const bench = kind === 'bench' ? data.benchmarks.find(one => one.arquivo === rest) : undefined
  const told = kind === 'val' ? messagesOf(data)[Number(rest)] : undefined

  return module !== undefined ? { kind: 'mod', module }
    : critical !== undefined ? { kind: 'crit', critical }
    : group !== undefined ? { kind: 'cob', group }
    : bench !== undefined ? { kind: 'bench', bench }
    : told !== undefined ? { kind: 'val', ...told }
    : undefined
}

/** Os módulos que `u` atualiza com o cursor em `item`; sem um módulo ali, os desatualizados. */
export const updateOf = (data: ManualPanel, item: Item | undefined): { mode: string; modules: string[]; label: string } => {
  if (item?.kind === 'mod') return { mode: `atualizar ${item.module.num}`, modules: [item.module.num], label: `atualizar ${item.module.num} ${costOf(1)}` }
  const modules = data.modulos.filter(one => one.desatualizado).map(one => one.num)

  return {
    mode: 'atualizar alterados',
    modules,
    label: modules.length === 0 ? 'atualizar' : `atualizar ${modules.length} ${modules.length === 1 ? 'módulo' : 'módulos'} ${costOf(modules.length)}`,
  }
}

export type Page = { dir: '' | 'modulos' | 'docs'; name: string }
/** A página que `o` abre com o cursor em `item`. */
export const pageOf = (data: ManualPanel, item: Item | undefined): Page => {
  const index: Page = { dir: '', name: 'index.html' }
  if (item?.kind === 'mod') return { dir: 'modulos', name: item.module.arquivo }
  if (item?.kind === 'bench') return { dir: 'docs', name: item.bench.arquivo }
  if (item?.kind === 'crit') {
    const module = data.modulos.find(one => one.num === item.critical.modulos[0])

    return module === undefined ? index : { dir: 'modulos', name: module.arquivo }
  }
  const [, dir, name] = item?.kind === 'val' ? (/^(modulos|docs)\/([^/]+\.html)$/.exec(item.message.arquivo ?? '') ?? []) : []

  return dir === undefined || name === undefined ? index : { dir: dir as 'modulos' | 'docs', name }
}

/** O caminho real da página, ou por que ela não abre: só um `.html` de nome simples, dentro do manual. */
export const pagePath = async (system: System, root: string, { dir, name }: Page): Promise<{ path: string } | { error: string }> => {
  const bad = { error: 'arquivo inválido no manifesto' }
  if (!isPage(name)) return bad
  const base = `${root.replace(/\/+$/, '')}/manual_tecnico`
  const [real, inside] = await Promise.all([[base, dir, name].filter(Boolean).join('/'), base].map(path => system.fs.real(path).catch(() => '')))
  if (real === undefined || real === '' || inside === '') return { error: `${name} não existe` }

  return real.startsWith(`${inside}/`) ? { path: real } : bad
}
