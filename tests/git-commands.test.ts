// tests/git-commands.test.ts: os comandos de src/git/commands.ts em repositórios de verdade.
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'

import { isMissing, nodeSystem } from '../src/exec.ts'
import type { System } from '../src/host.ts'
import * as ops from '../src/git/commands.ts'
import { errorLine } from '../src/paths.ts'
import { readRepoState } from '../src/repo.ts'
import { addRemote, commit, git, gitConfig, makeRepo, protect, put, runner, sandbox, tryGit } from './git-repo.ts'

let undo: (() => unknown)[] = []
afterEach(() => {
  for (const one of undo.reverse()) one()
  undo = []
})
const repoWith = (files?: Record<string, string>): string => {
  const made = makeRepo(files)
  undo.push(made.remove)

  return made.dir
}
const changeOf = async (dir: string, path: string) => {
  const found = (await readRepoState(nodeSystem, dir)).changes.find(one => one.path === path)
  assert.ok(found, `${path} não está na lista`)

  return found
}
const read = (dir: string, path: string) => readFileSync(join(dir, path), 'utf8')
/** O `System` de verdade, com os comandos anotados. */
const spied = () => {
  const ran: { argv: readonly string[]; env: Readonly<Record<string, string>> | undefined }[] = []
  const system: System = {
    ...nodeSystem,
    process: { ...nodeSystem.process, run: (argv, cwd, ms, env) => (ran.push({ argv, env }), nodeSystem.process.run(argv, cwd, ms, env)) },
  }

  return { system, ran }
}

describe('repositório de teste', () => {
  it('nenhum teste lê o git da máquina', () => {
    const dir = repoWith()
    const origins = new Set(git(dir, 'config', '--list', '--show-origin').split('\n').map(line => line.split('\t')[0]))
    assert.deepEqual([...origins].sort(), ['file:.git/config', `file:${gitConfig}`].sort())
    assert.equal(process.env.HOME, sandbox)
    // Quem chama o git direto passa pelo ajudante, que isola o ambiente.
    for (const name of readdirSync('tests', { recursive: true }) as string[]) {
      if (!/\.tsx?$/.test(name) || name === 'git-repo.ts') continue
      const text = readFileSync(join('tests', name), 'utf8')
      if (/execFileSync\('git'/.test(text)) assert.match(text, /harness\.tsx|git-repo\.ts|base\.ts/, name)
    }
  })
})

describe('git-workflow: caminho literal', () => {
  it('git-workflow · Descartar arquivo com colchetes no nome', async () => {
    const dir = repoWith({ 'a1.txt': 'um\n' })
    put(dir, { 'a1.txt': 'editado\n', 'a[0-9].txt': 'novo\n' })
    git(dir, '--literal-pathspecs', 'add', '-N', '--', 'a[0-9].txt')
    const ran = await ops.discardChange(runner(dir), await changeOf(dir, 'a[0-9].txt'))
    assert.equal(ran.exitCode, 0, ran.stderr)
    assert.equal(existsSync(join(dir, 'a[0-9].txt')), false)
    assert.equal(read(dir, 'a1.txt'), 'editado\n')
    assert.equal(git(dir, 'status', '--porcelain'), ' M a1.txt')
  })
  it('git-workflow · Stage de arquivo com asterisco no nome', async () => {
    const dir = repoWith({ 'x*.ts': 'um\n', 'xy.ts': 'um\n' })
    put(dir, { 'x*.ts': 'dois\n', 'xy.ts': 'dois\n' })
    await ops.stage(runner(dir), 'x*.ts')
    assert.equal(git(dir, 'diff', '--cached', '--name-only'), 'x*.ts')
    await ops.stageAll(runner(dir))
    await ops.unstage(runner(dir), 'x*.ts')
    assert.equal(git(dir, 'diff', '--cached', '--name-only'), 'xy.ts')
  })
  it('git-workflow · Descartar arquivo rastreado com colchetes no nome', async () => {
    const dir = repoWith({ 'a1.txt': 'um\n', 'a[0-9].txt': 'um\n' })
    put(dir, { 'a1.txt': 'dois\n', 'a[0-9].txt': 'dois\n' })
    await ops.discardChange(runner(dir), await changeOf(dir, 'a[0-9].txt'))
    assert.equal(read(dir, 'a[0-9].txt'), 'um\n')
    assert.equal(read(dir, 'a1.txt'), 'dois\n')
  })
  it('nomes com ?, acento, espaço e aspas em stage, diff, histórico e descarte', async () => {
    const names = ['a?.ts', 'ação.ts', 'com espaço.ts', 'aspas".ts', '-traço.ts']
    const dir = repoWith(Object.fromEntries(['ab.ts', ...names].map(name => [name, 'um\n'])))
    put(dir, Object.fromEntries(['ab.ts', ...names].map(name => [name, 'dois\n'])))
    for (const name of names) {
      const change = await changeOf(dir, name)
      assert.ok((await ops.readDiff(runner(dir), 'HEAD', change)).includes('+dois'), name)
      assert.equal((await ops.fileHistory(runner(dir), name)).kind, 'done', name)
      assert.equal((await ops.stage(runner(dir), name)).exitCode, 0, name)
      assert.equal((await ops.unstage(runner(dir), name)).exitCode, 0, name)
      assert.equal((await ops.discardChange(runner(dir), change)).exitCode, 0, name)
      assert.equal(read(dir, name), 'um\n')
    }
    assert.equal(git(dir, 'status', '--porcelain'), ' M ab.ts')
  })
  it('um não rastreado dentro de uma pasta nova é apagado sozinho', async () => {
    const dir = repoWith()
    put(dir, { 'nova/x[1].ts': 'a\n', 'nova/x1.ts': 'b\n' })
    await ops.discardChange(runner(dir), await changeOf(dir, 'nova/x[1].ts'))
    assert.deepEqual(readdirSync(join(dir, 'nova')), ['x1.ts'])
  })
  it('o conflito num nome com colchetes só resolve aquele arquivo', async () => {
    const dir = repoWith({ 'a1.txt': 'um\n', 'a[0-9].txt': 'um\n' })
    git(dir, 'switch', '-qc', 'outra')
    commit(dir, 'deles', { 'a1.txt': 'deles\n', 'a[0-9].txt': 'deles\n' })
    git(dir, 'switch', '-q', 'main')
    commit(dir, 'nosso', { 'a1.txt': 'nosso\n', 'a[0-9].txt': 'nosso\n' })
    tryGit(dir, 'merge', 'outra')
    await ops.keepSide(runner(dir), await changeOf(dir, 'a[0-9].txt'), 'theirs')
    assert.equal(read(dir, 'a[0-9].txt'), 'deles\n')
    assert.equal(git(dir, 'diff', '--name-only', '--diff-filter=U'), 'a1.txt')
  })
  it('git-workflow · Comando com a opção', async () => {
    const dir = repoWith({ 'a.ts': 'um\n' })
    addRemote(dir)
    put(dir, { 'a.ts': 'dois\n', 'novo.ts': 'n\n' })
    const { system, ran } = spied()
    const run = ops.gitIn(system, dir)
    await readRepoState(system, dir)
    const change = await changeOf(dir, 'a.ts')
    await ops.stage(run, 'a.ts')
    await ops.unstage(run, 'a.ts')
    await ops.readDiff(run, 'HEAD', change)
    await ops.fileHistory(run, 'a.ts')
    await ops.fileBlame(run, 'a.ts')
    await ops.markResolved(run, 'a.ts')
    await ops.keepSide(run, change, 'ours')
    await ops.discardChange(run, change)
    await ops.push(run, { hasUpstream: true, branch: 'main', remote: 'origin' })
    assert.ok(ran.length > 20)
    for (const { argv } of ran) assert.deepEqual(argv.slice(0, 2), ['git', '--literal-pathspecs'], argv.join(' '))
    // A exceção: o `stash push`, sem a opção e sem caminho, tira o arquivo novo da pasta e o `pop` o devolve.
    ran.length = 0
    await ops.stashPush(run)
    assert.deepEqual(ran.map(({ argv }) => argv), [['git', 'stash', 'push', '-u']])
    assert.equal(existsSync(join(dir, 'novo.ts')), false)
    await ops.stashPop(run)
    assert.equal(read(dir, 'novo.ts'), 'n\n')
    // Fora daqui, ninguém roda o git com um arquivo.
    const source = (readdirSync('src', { recursive: true }) as string[]).filter(name => /\.tsx?$/.test(name))
    for (const name of source) {
      for (const [line] of readFileSync(join('src', name), 'utf8').matchAll(/\['git',.*/g)) {
        // A exceção é o `stash push`, sem caminho: ver `gitIn`.
        if (!line.startsWith("['git', ...args] : ['git', '--literal-pathspecs'")) assert.match(line, /^\['git', '--literal-pathspecs'/, name)
      }
    }
  })
})

describe('git-workflow: descarte', () => {
  it('um arquivo de git add -N é apagado, sem tocar no resto do índice', async () => {
    const dir = repoWith({ 'a.ts': 'um\n', 'b.ts': 'um\n' })
    put(dir, { 'b.ts': 'em stage\n', 'novo.txt': 'conteúdo\n' })
    git(dir, 'add', 'b.ts')
    git(dir, 'add', '-N', 'novo.txt')
    const change = await changeOf(dir, 'novo.txt')
    assert.deepEqual([change.x, change.y], [' ', 'A'])
    await ops.discardChange(runner(dir), change)
    assert.equal(existsSync(join(dir, 'novo.txt')), false)
    assert.equal(git(dir, 'status', '--porcelain'), 'M  b.ts')
  })
  it('a renomeação lida de um git add -N não engole o arquivo antigo', async () => {
    const dir = repoWith({ 'antigo.txt': 'várias\nlinhas\nde texto\n' })
    git(dir, 'mv', 'antigo.txt', 'novo.txt')
    git(dir, 'reset', '-q')
    git(dir, 'add', '-N', 'novo.txt')
    const change = await changeOf(dir, 'novo.txt')
    assert.deepEqual([change.x, change.y], [' ', 'R'])
    assert.equal((await readRepoState(nodeSystem, dir)).changes.length, 1)
    await ops.discardChange(runner(dir), change)
    assert.equal(git(dir, 'status', '--porcelain'), ' D antigo.txt')
  })
})

describe('git-workflow: como o git roda', () => {
  it('duas ações seguidas não disputam o index.lock, e outro repositório não espera', async () => {
    const dir = repoWith()
    const files = Object.fromEntries(Array.from({ length: 12 }, (_, at) => [`f${at}.ts`, 'x\n']))
    put(dir, files)
    const all = await Promise.all(Object.keys(files).map(name => ops.stage(runner(dir), name)))
    assert.deepEqual(all.map(ran => ran.stderr).filter(Boolean), [])
    assert.equal(git(dir, 'diff', '--cached', '--name-only').split('\n').length, 12)

    // Com o tempo na mão: a segunda escrita só começa quando a primeira termina; a leitura não espera.
    const began: string[] = []
    const ends: (() => void)[] = []
    const system: System = {
      ...nodeSystem,
      process: {
        ...nodeSystem.process,
        run: (argv, cwd) => {
          began.push(`${cwd} ${argv[2]}`)

          return new Promise(done => void ends.push(() => done({ exitCode: 0, stdout: '', stderr: '' })))
        },
      },
    }
    const turn = () => new Promise(done => setImmediate(done))
    void ops.gitIn(system, '/um')(['add', '-A'])
    void ops.gitIn(system, '/um')(['commit', '-m', 'x'])
    void ops.gitIn(system, '/um')(['status'])
    void ops.gitIn(system, '/dois')(['add', '-A'])
    await turn()
    assert.deepEqual(began.sort(), ['/dois add', '/um add', '/um status'])
    ends[0]?.()
    ends[1]?.()
    ends[2]?.()
    await turn()
    assert.ok(began.includes('/um commit'))
  })
  it('um comando preso é parado no limite, e diz isso', async () => {
    const at = Date.now()
    const ran = await nodeSystem.process.run(['sleep', '30'], undefined, 200)
    assert.ok(Date.now() - at < 3000)
    assert.equal(ran.isLate, true)
    assert.equal(isMissing(ran), false)
    assert.equal(ran.stderr, 'sem resposta em 0.2 s')
  })
  it('as leituras não travam o índice, e a rede nunca pergunta', async () => {
    const dir = repoWith()
    const { system, ran } = spied()
    const run = ops.gitIn(system, dir)
    await run(['status'])
    assert.equal(ran.at(-1)?.env?.GIT_OPTIONAL_LOCKS, '0')
    await run(['fetch', '--all'])
    assert.equal(ran.at(-1)?.env?.GIT_TERMINAL_PROMPT, '0')
    assert.equal(ran.at(-1)?.env?.GIT_SSH_COMMAND, 'ssh -o BatchMode=yes')
    // O ssh da pessoa fica, com a chave dela; outro programa não recebe uma opção que não conhece.
    git(dir, 'config', 'core.sshCommand', 'ssh -i ~/.ssh/outra')
    assert.equal((await ops.networkEnv(system, dir)).GIT_SSH_COMMAND, 'ssh -i ~/.ssh/outra -o BatchMode=yes')
    git(dir, 'config', 'core.sshCommand', '/usr/bin/plink -v')
    assert.equal((await ops.networkEnv(system, dir)).GIT_SSH_COMMAND, undefined)
  })
  it('o editor da pessoa nunca abre', async () => {
    const dir = repoWith()
    const editor = join(dirname(dir), 'editor')
    writeFileSync(editor, `#!/bin/sh\ntouch ${dirname(dir)}/abriu\n`)
    chmodSync(editor, 0o755)
    git(dir, 'switch', '-qc', 'x')
    commit(dir, 'um', { 'a.ts': 'x\n' })
    git(dir, 'switch', '-q', 'main')
    commit(dir, 'dois', { 'a.ts': 'main\n' })
    git(dir, 'switch', '-q', 'x')
    process.env.GIT_EDITOR = editor
    try {
      await ops.rebase(runner(dir), 'main')
      put(dir, { 'a.ts': 'os dois\n' })
      await ops.markResolved(runner(dir), 'a.ts')
      const ran = await ops.proceed(runner(dir), 'rebase')
      assert.equal(ran.exitCode, 0, ran.stderr)
    } finally {
      delete process.env.GIT_EDITOR
    }
    assert.equal(existsSync(join(dirname(dir), 'abriu')), false)
  })
  it('a primeira linha de um push recusado diz a causa, não o endereço', () => {
    assert.equal(errorLine('To github.com:x/y.git\n ! [rejected] main -> main (fetch first)\nerror: failed'), '! [rejected] main -> main (fetch first)')
    assert.equal(errorLine('fatal: não deu\nmais'), 'fatal: não deu')
  })
})

describe('git-workflow: leituras', () => {
  it('separa remotos com barra, esconde o que já tem local, e ignora uma tag de mesmo nome', async () => {
    const dir = repoWith()
    addRemote(dir)
    addRemote(dir, 'team/up')
    git(dir, 'push', '-q', 'team/up', 'main:feat/x')
    git(dir, 'branch', 'dev')
    git(dir, 'tag', 'dev')
    const repo = await readRepoState(nodeSystem, dir)
    assert.deepEqual(repo.branches, ['dev'])
    assert.deepEqual(repo.remotes, ['team/up/feat/x'])
    assert.deepEqual(repo.remoteNames, ['origin', 'team/up'])
    assert.equal(repo.mainBranch, 'main')
    assert.equal((await ops.trackBranch(runner(dir), 'team/up/feat/x', repo.remoteNames)).exitCode, 0)
    assert.equal(git(dir, 'branch', '--show-current'), 'feat/x')
  })
  it('o stash tem a referência certa com o log.date da pessoa', async () => {
    const dir = repoWith()
    git(dir, 'config', 'log.date', 'iso')
    put(dir, { 'a.ts': 'dois\n' })
    git(dir, 'stash')
    const [entry] = (await readRepoState(nodeSystem, dir)).stashes
    assert.equal(entry?.ref, 'stash@{0}')
    assert.equal(await ops.isSameStash(runner(dir), entry!), true)
    put(dir, { 'a.ts': 'três\n' })
    git(dir, 'stash')
    assert.equal(await ops.isSameStash(runner(dir), entry!), false)
  })
  it('o remoto padrão é o do upstream, depois o origin, depois o único', () => {
    const on = (upstreamRemote: string, ...remoteNames: string[]) => ops.defaultRemote({ upstreamRemote, remoteNames })
    assert.equal(on('fork', 'origin', 'fork'), 'fork')
    assert.equal(on('', 'fork', 'origin'), 'origin')
    assert.equal(on('', 'fork'), 'fork')
    assert.equal(on('', 'um', 'dois'), '')
    assert.equal(on(''), '')
  })
  it('um branch mesclado aqui mas não enviado também pode ser forçado', async () => {
    const dir = repoWith()
    addRemote(dir)
    git(dir, 'switch', '-qc', 'x')
    git(dir, 'push', '-qu', 'origin', 'x')
    commit(dir, 'só aqui', { 'b.ts': 'x\n' })
    git(dir, 'switch', '-q', 'main')
    git(dir, 'merge', '-q', 'x')
    assert.equal((await ops.deleteBranch(runner(dir), 'x')).kind, 'unmerged')
    assert.equal((await ops.deleteBranch(runner(dir), 'x', true)).kind, 'done')
  })
  it('o diff à mostra e o do pedido são cortados', async () => {
    const dir = repoWith()
    put(dir, { 'a.ts': 'linha\n'.repeat(900) })
    const lines = await ops.readDiff(runner(dir), 'HEAD', await changeOf(dir, 'a.ts'))
    assert.equal(lines.length, 401)
    assert.match(lines.at(-1) ?? '', /cortado em 400/)
    const prompt = ops.buildPrompt('', 'x'.repeat(20_000))
    assert.match(prompt, /\[diff cortado\]$/)
    assert.ok(prompt.length < 14_100)
  })
  it('a limpeza da mensagem tira só as linhas de autoria', () => {
    assert.equal(ops.cleanMessage('```text\nfeat(opencode): abre o painel\n\n- código generated with cuidado\n\n🤖 Generated with [X](y)\nco-authored-by: Z <z@z>\n```'), 'feat(opencode): abre o painel\n\n- código generated with cuidado')
  })
  it('um remoto que recusa deixa o branch e diz a causa', async () => {
    const dir = repoWith()
    const remote = addRemote(dir)
    git(dir, 'push', '-q', 'origin', 'main:feat/x')
    git(dir, 'fetch', '-q')
    protect(remote)
    const made = await ops.deleteRemoteBranch(runner(dir), 'origin/feat/x', ['origin'])
    assert.equal(made.kind, 'failed')
    assert.match(made.kind === 'failed' ? errorLine(made.ran.stderr) : '', /branch protegido/)
    assert.match(git(dir, 'branch', '-r'), /origin\/feat\/x/)
  })
  it('o alvo de um clone', () => {
    const to = (typed: string, hasGh = true) => ops.cloneTarget(typed, '/p', hasGh)
    for (const bad of ['--upload-pack=touch x', 'ext::sh -c x', 'https://x.org/..', '../x', '/etc', '~/x', './a/b', 'file:///x/y', 'a b/c', 'https://x.org/a b']) {
      assert.equal(to(bad).kind, 'refused', bad)
    }
    assert.deepEqual(to('acme/lib', false), { kind: 'needs-gh' })
    assert.deepEqual(to('acme/lib'), { kind: 'ok', name: 'lib', dest: '/p/lib', argv: ['gh', 'repo', 'clone', 'acme/lib', '/p/lib'] })
    assert.deepEqual(to('git@github.com:acme/lib.git', false), { kind: 'ok', name: 'lib', dest: '/p/lib', argv: ['git', '--literal-pathspecs', 'clone', '--', 'git@github.com:acme/lib.git', '/p/lib'] })
    assert.equal((to('https://gitlab.com/a/b/lib.git') as { argv: string[] }).argv[0], 'git')
  })
  it('a worktree nova recusa uma pasta que já existe, mesmo vazia', async () => {
    const dir = repoWith()
    mkdirSync(`${dir}-x`)
    assert.deepEqual(await ops.addWorktree(runner(dir), nodeSystem.fs.exists, { main: dir, branch: 'x' }), { kind: 'taken', target: `${dir}-x` })
    assert.equal(git(dir, 'branch', '--list', 'x'), '')
  })
})
