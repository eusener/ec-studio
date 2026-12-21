// tests/forge-base.ts: os CLIs dos provedores de mentira. Cada resposta vale só para o argv exato dela;
// um comando não previsto falha o teste, para um comando errado nunca passar com a resposta certa.
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import type { Ran } from '../src/exec.ts'
import { docked, later, workbench } from './base.ts'
import type { Given as BootOptions } from './base.ts'
import { git, put } from './harness.tsx'
import { fakeHost } from './host-fake.ts'

type Answer = Partial<Ran> & {
  /** Quanto demora, em milissegundos. */
  wait?: number
  /** Responde uma vez só; depois vale a próxima resposta para o mesmo argv. */
  once?: boolean
  /** Quantas vezes o `stdout` é escrito em seguida. */
  repeat?: number
  /** Um arquivo que ele grava, como faz quem baixa. */
  file?: string
}
/** O comando, com `*` no lugar do que muda a cada vez, e a resposta. */
export type Rule = readonly [argv: readonly string[] | string, answer?: Answer]

const words = (argv: readonly string[] | string): string[] => (typeof argv === 'string' ? argv.split(' ') : [...argv])
const fits = (wanted: string, given: string | undefined): boolean =>
  given !== undefined && (wanted.endsWith('*') ? given.startsWith(wanted.slice(0, -1)) : wanted === given)

/** Uma resposta gravada de um CLI de verdade (`sintetico-*`: escrita à mão). */
export const recorded = (name: string): Ran & { argv: string[] } =>
  JSON.parse(readFileSync(new URL(`fixtures/forge/${name}.json`, import.meta.url), 'utf8'))
export const answerOf = (name: string): Answer => {
  const { exitCode, stdout, stderr } = recorded(name)

  return { exitCode, stdout, stderr }
}
export const json = (value: unknown): Answer => ({ stdout: JSON.stringify(value) })
export const api = (value: unknown, status = 200, total?: number): Answer => ({
  stdout: JSON.stringify(value), stderr: `HTTP/1.1 ${status} X\n${total === undefined ? '' : `X-Total-Count: ${total}\n`}\n`,
})

/** Um `Host` de memória em que só os comandos previstos rodam. */
export const strictHost = (rules: readonly Rule[]) => {
  const left = rules.map(([argv, answer]) => ({ argv: words(argv), answer: answer ?? {} }))
  const fake = fakeHost({
    run: argv => {
      const at = left.findIndex(one => one.argv.length === argv.length && one.argv.every((word, index) => fits(word, argv[index])))
      if (at === -1) throw new Error(`comando não previsto: ${argv.join(' ')}`)
      const { answer } = left[at]!
      if (answer.once === true) left.splice(at, 1)

      return answer
    },
  })

  return fake
}

export type Call = { argv: string[]; body?: string }
export type Clis = {
  /** Troca o que os CLIs respondem dali em diante. */
  answer: (rules: readonly Rule[]) => void
  calls: () => Call[]
  /** Quantas vezes rodou um comando que começa assim. */
  count: (start: string) => number
}

const RUNNER = fileURLToPath(new URL('fixtures/forge/cli.mjs', import.meta.url))

/** Põe `gh`, `glab` e `tea` de mentira na frente do PATH; os de `missing` não existem. */
export const clis = (rules: readonly Rule[], missing: readonly string[] = []): Clis => {
  const dir = mkdtempSync(join(tmpdir(), 'ec-forge-'))
  const plan = join(dir, 'plan.json')
  const log = join(dir, 'log')
  const was = process.env.PATH ?? ''
  const answer = (now: readonly Rule[]) => {
    // Troca de uma vez: um CLI pode estar lendo o plano agora.
    writeFileSync(`${plan}.tmp`, JSON.stringify(now.map(([argv, one]) => ({ argv: words(argv), ...one }))))
    renameSync(`${plan}.tmp`, plan)
  }
  answer(rules)
  writeFileSync(log, '')
  for (const name of ['gh', 'glab', 'tea']) {
    if (missing.includes(name)) continue
    writeFileSync(join(dir, name), `#!/bin/sh\nexec "${process.execPath}" "${RUNNER}" "${dir}" ${name} "$@"\n`)
    chmodSync(join(dir, name), 0o755)
  }
  // Um CLI ausente é ausente de verdade: as pastas do PATH que o têm saem, e o que mais se usa delas entra por atalho.
  const others = was.split(':').filter(one => missing.every(name => !existsSync(join(one, name))))
  if (others.length < was.split(':').length) {
    for (const name of ['git', 'openspec', 'node', 'sh', 'env']) {
      const from = was.split(':').map(one => join(one, name)).find(path => existsSync(path))
      if (from !== undefined && !existsSync(join(dir, name))) {
        writeFileSync(join(dir, name), `#!/bin/sh\nexec "${from}" "$@"\n`)
        chmodSync(join(dir, name), 0o755)
      }
    }
  }
  process.env.PATH = [dir, ...others].join(':')
  const calls = (): Call[] => readFileSync(log, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line))
  later(() => {
    process.env.PATH = was
    const wrong = existsSync(join(dir, 'unexpected')) ? readFileSync(join(dir, 'unexpected'), 'utf8') : ''
    rmSync(dir, { recursive: true, force: true })
    assert.equal(wrong, '', `comandos não previstos:\n${wrong}`)
  })

  return { answer, calls, count: start => calls().filter(({ argv }) => argv.join(' ').startsWith(start)).length }
}

// ── GitHub ──────────────────────────────────────────────────────────────────
// Escritas à mão, no formato que o gh 2.106 devolve nas mesmas consultas a um repositório público.

export type Given = { number: number; title?: string; labels?: string[]; updatedAt?: string }
export const issue = (number: number, more: Partial<Given> = {}): Given => ({ number, title: `Issue ${number}`, updatedAt: '2026-12-01T10:00:00Z', ...more })
const hubIssue = ({ number, title, labels = [], updatedAt }: Given) => ({
  number, title, labels: labels.map(name => ({ id: `L${name}`, name, description: '', color: 'ededed' })), updatedAt, url: `https://github.com/acme/app/issues/${number}`,
})
export const HUB_LIST = 'gh issue list -R acme/app --state open --limit 1001 --json number,title,labels,updatedAt,url'
export const HUB_RECENT = 'gh issue list -R acme/app --author @me --state open --limit 50 --json number,title,createdAt'
export const hubList = (issues: readonly Given[]): Rule => [HUB_LIST, json(issues.map(hubIssue))]
export const hubView = (number: number, state: 'OPEN' | 'CLOSED', title = `Issue ${number}`): Rule => [
  `gh issue view ${number} -R acme/app --json number,title,state,url`, json({ number, title, state, url: `https://github.com/acme/app/issues/${number}` }),
]
/** O repositório acme/app lido, sem as issues. */
export const HUB: readonly Rule[] = [
  ['gh repo set-default --view', { stderr: 'X No default remote repository has been set.\n' }],
  ['gh repo view acme/app --json nameWithOwner,hasIssuesEnabled,url', json({ hasIssuesEnabled: true, nameWithOwner: 'acme/app', url: 'https://github.com/acme/app' })],
]
export const hub = (...issues: Given[]): Rule[] => [...HUB, hubList(issues)]

/** Liga os remotos do repositório de teste. */
export const remotes = (urls: Readonly<Record<string, string>> = { origin: 'https://github.com/acme/app.git' }) => (dir: string): void => {
  for (const [name, url] of Object.entries(urls)) git(dir, 'remote', 'add', name, url)
}

/** Uma change arquivada, como o OpenSpec a deixa. */
export const archived = (name: string, issues: readonly number[], date = '2026-12-10') => (dir: string): void =>
  put(dir, { [`openspec/changes/archive/${date}-${name}/INTENT.md`]: `---\nchange: ${name}\nissues: [${issues.join(', ')}]\n---\n# Intent: ${name}\n` })

type Opened = Omit<Partial<BootOptions>, 'prepare'> & {
  rules: readonly Rule[]
  urls?: Readonly<Record<string, string>>
  missing?: readonly string[]
  prepare?: ((dir: string) => void)[]
  isWide?: boolean
  /** O que a tela mostra quando a lista está pronta. */
  ready?: RegExp
}
/** Abre o painel na sub-aba Issues. */
export const onIssues = async ({ rules, urls, missing, prepare = [], isWide = false, ready = /#\d+ /, ...more }: Opened) => {
  const cli = clis(rules, missing)
  const { s, dir } = await (isWide ? workbench : docked)({
    ...more,
    prepare: made => {
      remotes(urls)(made)
      for (const one of prepare) one(made)
    },
  })
  await s.key('4')
  // Antes da primeira leitura do OpenSpec, a aba ainda diz que não há projeto.
  await s.until(existsSync(join(dir, 'openspec')) ? /Changes\s+Detalhe/ : /openspec init/)
  await s.key('[')
  await s.until(ready)

  return { s, dir, cli }
}
