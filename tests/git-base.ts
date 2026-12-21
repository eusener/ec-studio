// tests/git-base.ts: abre a aba Git num repositório de teste, e põe programas de mentira no PATH.
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { docked, later, workbench } from './base.ts'
import type { Given } from './base.ts'
import type { Studio } from './harness.tsx'

/** O painel na aba Git, alto o bastante para mostrar tudo. */
export const onGit = async (given: Given = {}): Promise<{ s: Studio; dir: string }> => {
  const made = await docked({ height: 100, ...given })
  await made.s.key('3')
  await made.s.until(/Em stage/)

  return made
}
/** O Workbench na aba Git. */
export const wideGit = async (given: Given = {}): Promise<{ s: Studio; dir: string }> => {
  const made = await workbench({ height: 100, ...given })
  await made.s.key('3')
  await made.s.until(/Em stage/)

  return made
}

export const told = (s: Studio, what: RegExp): Promise<string> => s.until(() => s.toasts.some(one => what.test(one)))
/** Relê o repositório, depois de mexer nele por fora. */
export const reread = async (s: Studio, what: RegExp | (() => unknown)): Promise<string> => {
  await s.key('r')

  return s.until(what)
}
/** Escreve no campo aberto e confirma. */
export const fill = async (s: Studio, text: string): Promise<void> => {
  await s.until(/INSERT/)
  await s.type(text)
  await s.key('return')
}
/** Larga o campo aberto. */
export const cancel = async (s: Studio): Promise<void> => {
  await s.until(/INSERT/)
  // A recusa avisa antes de reabrir o campo.
  await s.pause(100)
  await s.key('escape')
  await s.key('<leader>j')
  await s.until(/h cancela/)
  await s.key('h')
}
/** Aciona a escolha de um menu, com os dois toques. */
export const choose = async (s: Studio, what: RegExp): Promise<void> => {
  await s.goTo(what)
  await s.key('l')
  await s.until(/\? l de novo/)
  await s.key('l')
}

/** Programas de mentira na frente do PATH; cada um anota o argv, uma linha por argumento. */
export const fakeBin = (programs: Record<string, string>): { log: (name: string) => string[] } => {
  const dir = mkdtempSync(join(tmpdir(), 'ec-bin-'))
  for (const [name, body] of Object.entries(programs)) {
    writeFileSync(join(dir, name), `#!/bin/sh\n${body.startsWith('#quiet') ? '' : `printf '%s\\n' "$@" >> '${dir}/${name}.log'\n`}${body}\n`)
    chmodSync(join(dir, name), 0o755)
  }
  const path = process.env.PATH
  process.env.PATH = `${dir}:${path}`
  later(() => {
    process.env.PATH = path
  })

  return { log: name => (existsSync(join(dir, `${name}.log`)) ? readFileSync(join(dir, `${name}.log`), 'utf8').trimEnd().split('\n') : []) }
}
/** Um terminal com o Helix que só anota o arquivo aberto. */
export const fakeHelix = (): (() => string | undefined) => {
  const { log } = fakeBin({ hx: 'exit 0', 'xdg-terminal-exec': 'exit 0' })

  return () => log('xdg-terminal-exec').at(-1)
}
