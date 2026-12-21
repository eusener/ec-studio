// tests/tests-base.ts: projetos com um runner de mentira para a aba Testes. O `pest` daqui lê o plano
// em plan.json, grava o JUnit e o clover nos argumentos que recebe, e anota cada argv em ran.log.
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { SCRIPT } from '../src/tests-tab/script.ts'
import { docked, workbench } from './base.ts'
import type { Given } from './base.ts'
import { git, put } from './harness.tsx'

export type Case = { file?: string; name: string; state?: 'pass' | 'fail' | 'skip'; secs?: number; message?: string }
export type Plan = { tests?: Case[]; exit?: number; output?: string; sleep?: number; coverage?: [string, number, number][]; noCoverage?: boolean; /** Um processo filho que segura a suíte. */ child?: boolean }

const PEST = `#!/usr/bin/env python3
import json, os, re, subprocess, sys, time
from xml.sax.saxutils import quoteattr as q, escape
plan = json.load(open('plan.json'))
args = sys.argv[1:]
open('ran.log', 'a').write(json.dumps([os.path.relpath(sys.argv[0]), *args]) + '\\n')
if plan.get('child'):
    child = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(60)'])
    open('child.pid', 'w').write(str(child.pid))
def after(flag):
    return args[args.index(flag) + 1] if flag in args else None
def write(only):
    out = []
    for t in only:
        state = t.get('state', 'pass')
        inside = '<failure>%s</failure>' % escape(t.get('message', 'falhou')) if state == 'fail' else '<skipped/>' if state == 'skip' else ''
        out.append('<testcase name=%s file=%s time="%s">%s</testcase>' % (q(t['name']), q(t.get('file', 'tests/ATest.php')), t.get('secs', 0.01), inside))
    if after('--log-junit'):
        open(after('--log-junit'), 'w').write('<testsuites><testsuite>%s</testsuite></testsuites>' % ''.join(out))
tests = plan.get('tests')
if tests is not None:
    wanted = next((a[len('--filter='):] for a in args if a.startswith('--filter=')), None)
    path = args[-1] if args and args[-1].endswith('.php') else None
    write([t for t in tests if (wanted is None or re.search(wanted, t['name'])) and (path is None or t.get('file', 'tests/ATest.php') == path)])
if plan.get('coverage') and after('--coverage-clover'):
    files = ''.join('<file name=%s><line num="13" type="stmt" count="0"/><line num="20" type="stmt" count="0"/><line num="21" type="stmt" count="0"/><metrics statements="%d" coveredstatements="%d"/></file>' % (q(os.path.abspath(n)), a, c) for n, a, c in plan['coverage'])
    total, covered = sum(x[1] for x in plan['coverage']), sum(x[2] for x in plan['coverage'])
    open(after('--coverage-clover'), 'w').write('<coverage><project>%s<metrics statements="%d" coveredstatements="%d"/></project></coverage>' % (files, total, covered))
print(plan.get('output', ''), flush=True)
time.sleep(plan.get('sleep', 0))
sys.exit(plan.get('exit', 0))
`

export const plan = (dir: string, one: Plan): void => writeFileSync(join(dir, 'plan.json'), JSON.stringify(one))

/** O repositório com o runner, já com commit. */
export const withPest = (one: Plan, files: Record<string, string> = {}) => (dir: string): void => {
  put(dir, { 'vendor/bin/pest': PEST, ...files })
  chmodSync(join(dir, 'vendor/bin/pest'), 0o755)
  plan(dir, one)
  git(dir, 'add', '-Af')
  git(dir, 'commit', '-qm', 'runner')
}

/** Os argv com que o runner rodou. */
export const ranIn = (dir: string): string[][] =>
  existsSync(join(dir, 'ran.log')) ? readFileSync(join(dir, 'ran.log'), 'utf8').trim().split('\n').map(line => JSON.parse(line)) : []

export const recordsOf = (dir: string): string[] => (existsSync(join(dir, 'qualidade/execucoes')) ? readdirSync(join(dir, 'qualidade/execucoes')).sort() : [])

/** O script da skill, direto. */
export const script = (dir: string, ...args: string[]): any => {
  const ran = spawnSync('python3', [SCRIPT, ...args, '--raiz', dir], { encoding: 'utf8' })
  if (ran.status !== 0) throw new Error(ran.stderr)

  return JSON.parse(ran.stdout)
}

export type Recorded = { tipo?: string; testes?: { arquivo?: string; nome: string; estado?: string; ms?: number; mensagem?: string }[]; cobertura?: unknown; comando?: string[]; runner?: string; extra?: object }
/** Uma execução já gravada; `at` põe as gravações em ordem. */
export const record = (dir: string, at: number, one: Recorded = {}): void => {
  const carimbo = new Date(Date.UTC(2026, 0, 1, 0, at)).toISOString().replace(/[:.]/g, '-').replace('Z', '')
  put(dir, {
    [`qualidade/execucoes/${carimbo}.json`]: JSON.stringify({
      carimbo, runner: one.runner ?? 'pest', tipo: one.tipo ?? 'todos', comando: one.comando ?? ['vendor/bin/pest'], duracao_ms: 1300, saida: 0, tempo_esgotado: false,
      saida_inicio: '', sem_resultado: false, aviso: null, cobertura: one.cobertura ?? null,
      testes: (one.testes ?? []).map(test => ({ arquivo: 'tests/ATest.php', id: test.nome, estado: 'passou', ms: 10, mensagem: '', ...test })),
      ...one.extra,
    }),
  })
}

/** O painel já na aba Testes, com qualidade/ lida. */
export const onTests = async (prepare: (dir: string) => void, given: Given = {}) => {
  const made = await docked({ width: 90, terminal: 240, ...given, prepare })
  await made.s.key('6')
  await made.s.until(/Testes ·|nenhum runner|inválido/)

  return made
}
export const onWideTests = async (prepare: (dir: string) => void, given: Given = {}) => {
  const made = await workbench({ ...given, prepare })
  await made.s.key('6')
  await made.s.until(/Testes ·|nenhum runner/)

  return made
}
