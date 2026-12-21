// tests/git-repo.ts: repositórios git de verdade, em pastas temporárias, com a configuração isolada: nada
// do git de quem roda os testes entra neles.
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { nodeSystem } from '../src/exec.ts'
import { gitIn } from '../src/git/commands.ts'
import type { Git } from '../src/git/commands.ts'

/** A pasta de tudo o que os testes gravam fora dos repositórios; também é o HOME deles. */
export const sandbox = mkdtempSync(join(tmpdir(), 'ec-studio-env-'))
process.once('exit', () => rmSync(sandbox, { recursive: true, force: true }))

for (const name of Object.keys(process.env)) if (/^(GIT|SSH|GH)_/.test(name)) delete process.env[name]
export const gitConfig = join(sandbox, 'gitconfig')
writeFileSync(
  gitConfig,
  '[user]\n\tname = Teste\n\temail = teste@exemplo.invalid\n[init]\n\tdefaultBranch = main\n[commit]\n\tgpgsign = false\n[advice]\n\tdetachedHead = false\n',
)
Object.assign(process.env, { HOME: sandbox, GIT_CONFIG_GLOBAL: gitConfig, GIT_CONFIG_NOSYSTEM: '1', LC_ALL: 'C.UTF-8' })

export const git = (dir: string, ...args: string[]): string =>
  execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trimEnd()

/** Um comando que pode parar num conflito. */
export const tryGit = (dir: string, ...args: string[]): void => {
  try {
    git(dir, ...args)
  } catch {
    // O conflito é o que o teste quer.
  }
}

export const put = (dir: string, files: Record<string, string>): void => {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), text)
  }
}

/** Grava os arquivos e faz um commit com tudo. */
export const commit = (dir: string, message: string, files: Record<string, string> = {}): string => {
  put(dir, files)
  git(dir, 'add', '-A')
  git(dir, 'commit', '-qm', message, '--allow-empty')

  return git(dir, 'rev-parse', '--short', 'HEAD')
}

/** Um repositório com um commit e os arquivos dados, em `<pasta temporária>/app`. */
export const makeRepo = (files: Record<string, string> = { 'a.ts': 'um\n' }): { dir: string; remove: () => void } => {
  const top = mkdtempSync(join(tmpdir(), 'ec-studio-'))
  const dir = join(top, 'app')
  mkdirSync(dir)
  git(dir, 'init', '-q', '-b', 'main')
  commit(dir, 'inicial', files)

  return { dir, remove: () => rmSync(top, { recursive: true, force: true }) }
}

/** Um remoto numa pasta ao lado do repositório, já com o `main`. */
export const addRemote = (dir: string, name = 'origin'): string => {
  const path = join(dirname(dir), `${name.replaceAll('/', '-')}.git`)
  git(dir, 'init', '-q', '--bare', '-b', 'main', path)
  git(dir, 'remote', 'add', name, path)
  git(dir, 'push', '-q', '-u', name, 'main')
  git(dir, 'remote', 'set-head', name, 'main')

  return path
}

/** Faz o remoto recusar todo push, como um branch protegido. */
export const protect = (remote: string): void => {
  const hook = join(remote, 'hooks/pre-receive')
  mkdirSync(dirname(hook), { recursive: true })
  writeFileSync(hook, '#!/bin/sh\necho "branch protegido" >&2\nexit 1\n')
  chmodSync(hook, 0o755)
}

/** O git como o painel o roda. */
export const runner = (dir: string): Git => gitIn(nodeSystem, dir)
