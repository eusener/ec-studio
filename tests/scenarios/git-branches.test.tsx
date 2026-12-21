// Cenários de git-workflow e git-worktrees: branches, menu de merge, limpeza, upstream e worktrees.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'

import { previewMerge } from '../../src/git/commands.ts'
import { cancel, choose, fakeBin, fill, onGit, reread, told } from '../git-base.ts'
import { addRemote, commit, git, protect, put } from '../git-repo.ts'

/** `name`, com um commit só dele, e volta ao `main`. */
const branch = (dir: string, name: string, files: Record<string, string> = { [`${name.replaceAll('/', '-')}.ts`]: 'x\n' }): string => {
  git(dir, 'switch', '-qc', name)
  const hash = commit(dir, `feat: ${name}`, files)
  git(dir, 'switch', '-q', 'main')

  return hash
}
const merged = (dir: string, name: string) => (branch(dir, name), git(dir, 'merge', '-q', '--no-ff', '--no-edit', name))
/** O mesmo, com o upstream apagado no remoto. */
const gone = (dir: string, name: string, isMerged: boolean) => {
  if (isMerged) merged(dir, name)
  else branch(dir, name)
  git(dir, 'push', '-q', '-u', 'origin', name)
  git(dir, 'push', '-q', 'origin', '--delete', name)
}
const locals = (dir: string) => git(dir, 'branch', '--format=%(refname:short)').split('\n')
const current = (dir: string) => git(dir, 'branch', '--show-current')
const twice = async (s: { key: (key: string) => Promise<unknown> }, key: string) => (await s.key(key), await s.key(key))

describe('git-workflow: branches', () => {
  it('git-workflow · Branch não mesclado', async () => {
    const { s, dir } = await onGit({ prepare: one => branch(one, 'feat/x') })
    await s.goTo(/. feat\/x/)
    await twice(s, 'd')
    const frame = await s.until(/forçar\? d de novo/)
    assert.match(frame, /feat\/x[\s\S]*forçar\? d de novo/)
    await told(s, /feat\/x não está mesclado/)
    assert.ok(locals(dir).includes('feat/x'))
    await s.key('d')
    await told(s, /branch feat\/x deletado/)
    assert.deepEqual(locals(dir), ['main'])
  })
  it('n cria e troca; b troca; renomear renomeia o atual', async () => {
    const { s, dir } = await onGit({ prepare: one => git(one, 'branch', 'outra') })
    await s.key('n')
    await fill(s, 'feat..ruim')
    await told(s, /não é um nome de branch válido/)
    await s.until(/feat\.\.ruim/)
    for (let at = 0; at < 10; at++) await s.key('backspace')
    await fill(s, 'nova')
    await told(s, /branch nova criado e ativo/)
    assert.equal(current(dir), 'nova')
    await s.until(() => s.frame().then(frame => !/INSERT|Enter confirma/.test(frame)))
    await s.key('g')
    await s.key('b')
    await s.until(/trocar de nova para/)
    await s.goTo(/outra/)
    await s.key('l')
    await told(s, /agora em outra/)
    assert.equal(current(dir), 'outra')
    await s.goTo(/renomear/)
    await s.key('l')
    await fill(s, '-2')
    await told(s, /outra agora é outra-2/)
    assert.equal(current(dir), 'outra-2')
  })
  it('o menu aberto acompanha o branch que muda por fora', async () => {
    const { s, dir } = await onGit({ prepare: one => git(one, 'branch', 'outra') })
    await s.key('b')
    await s.until(/trocar de main para/)
    git(dir, 'switch', '-q', 'outra')
    await s.until(/trocar de outra para\s+│ ❯ main/)
    await s.key('h')
    await s.goTo(/main\s.*mesclado/)
    await s.key('v')
    await s.until(/merge\s+em outra/)
    git(dir, 'switch', '-qc', 'nova')
    await s.until(/merge\s+em nova/)
  })
  it('um branch do remoto vira local, e um em uso noutra worktree é recusado', async () => {
    const { s, dir } = await onGit({
      prepare: one => {
        addRemote(one)
        git(one, 'push', '-q', 'origin', 'main:feat/r')
        git(one, 'worktree', 'add', '-qb', 'ocupado', '../app-o')
      },
    })
    await s.goTo(/. ocupado/)
    await s.key('l')
    await told(s, /ocupado está em uso em outra worktree/)
    await s.key('d')
    await s.until(() => s.toasts.filter(one => /em uso em outra worktree/.test(one)).length === 2)
    await s.goTo(/. origin\/feat\/r/)
    await s.key('b')
    await told(s, /agora em feat\/r/)
    assert.equal(git(dir, 'rev-parse', '--abbrev-ref', 'feat/r@{upstream}'), 'origin/feat/r')
  })
  it('git-workflow · Apagar a branch remota', async () => {
    const { s, dir } = await onGit({ prepare: one => (addRemote(one), git(one, 'push', '-q', 'origin', 'main:feat/x')) })
    await s.goTo(/. origin\/feat\/x/)
    await s.key('d')
    await s.until(/apagar feat\/x no origin\? d de novo/)
    assert.match(git(dir, 'ls-remote', '--heads', 'origin'), /feat\/x/)
    await s.key('d')
    await told(s, /feat\/x apagado no origin/)
    assert.doesNotMatch(git(dir, 'ls-remote', '--heads', 'origin'), /feat\/x/)
  })
  it('git-workflow · Recusa do remoto', async () => {
    const { s } = await onGit({
      prepare: one => {
        const remote = addRemote(one)
        git(one, 'push', '-q', 'origin', 'main:feat/x')
        protect(remote)
      },
    })
    await s.goTo(/. origin\/feat\/x/)
    await twice(s, 'd')
    await told(s, /apagar no remoto: remote: branch protegido/)
    await s.until(/origin\/feat\/x/)
  })
  it('git-workflow · Remoto com barra no nome', async () => {
    const { s, dir } = await onGit({ prepare: one => (addRemote(one, 'team/up'), git(one, 'push', '-q', 'team/up', 'main:feat/x')) })
    await s.goTo(/. team\/up\/feat\/x/)
    await s.key('d')
    await s.until(/apagar feat\/x no team\/up\? d de novo/)
    await s.key('d')
    await told(s, /feat\/x apagado no team\/up/)
    assert.doesNotMatch(git(dir, 'ls-remote', '--heads', 'team/up'), /feat\/x/)
  })
  it('git-workflow · Branch apagada no remoto', async () => {
    const { s } = await onGit({
      prepare: one => {
        const remote = addRemote(one)
        branch(one, 'feat/x')
        git(one, 'push', '-q', '-u', 'origin', 'feat/x')
        git(remote, 'update-ref', '-d', 'refs/heads/feat/x')
      },
    })
    assert.doesNotMatch(await s.frame(), /\[gone\]/)
    await s.key('t')
    await s.until(/feat\/x +\[gone\]/)
  })
  it('git-workflow · Trocar o upstream', async () => {
    const { s, dir } = await onGit({ prepare: one => (addRemote(one), git(one, 'push', '-q', 'origin', 'main:release')) })
    commit(dir, 'só aqui', { 'b.ts': 'b\n' })
    await s.goTo(/upstream/)
    await s.key('l')
    await s.until(/origin\/main/)
    for (let at = 0; at < 4; at++) await s.key('backspace')
    await fill(s, 'release')
    await told(s, /main agora acompanha origin\/release/)
    assert.equal(git(dir, 'rev-parse', '--abbrev-ref', '@{upstream}'), 'origin/release')
    assert.notEqual(git(dir, 'rev-parse', 'origin/release'), git(dir, 'rev-parse', 'HEAD'))
  })
  it('git-workflow · Upstream novo', async () => {
    const { s, dir } = await onGit({ prepare: one => (addRemote(one), git(one, 'switch', '-qc', 'feat/z')) })
    await s.goTo(/upstream/)
    await s.key('l')
    await s.until(/origin\/feat\/z/)
    await s.key('backspace')
    await fill(s, 'y')
    await told(s, /feat\/z enviado como feat\/y no origin/)
    assert.equal(git(dir, 'rev-parse', '--abbrev-ref', '@{upstream}'), 'origin/feat/y')
    await s.goTo(/upstream/)
    await s.key('l')
    await s.until(/INSERT/)
    for (let at = 0; at < 13; at++) await s.key('backspace')
    await fill(s, 'nenhum/x')
    await s.until(() => s.toasts.length > 2 && /nenhum/.test(s.toasts.at(-1) ?? ''))
    assert.equal(git(dir, 'rev-parse', '--abbrev-ref', '@{upstream}'), 'origin/feat/y')
  })
})

describe('git-workflow: menu de merge', () => {
  const onMenu = async (prepare: (dir: string) => unknown) => {
    const made = await onGit({ prepare: dir => void prepare(dir) })
    await made.s.goTo(/. feat\/x/)
    await made.s.key('v')
    await made.s.until(/--no-commit/)

    return made
  }
  it('git-workflow · Merge squash', async () => {
    const { s, dir } = await onMenu(one => branch(one, 'feat/x', { 'x.ts': 'x\n' }))
    await choose(s, /--squash/)
    await told(s, /mudanças de feat\/x em stage/)
    assert.equal(git(dir, 'diff', '--cached', '--name-only'), 'x.ts')
    assert.equal(git(dir, 'log', '-1', '--format=%s'), 'inicial')
  })
  it('git-workflow · Merge sem commit', async () => {
    const { s, dir } = await onMenu(one => branch(one, 'feat/x', { 'x.ts': 'x\n' }))
    const head = git(dir, 'rev-parse', 'HEAD')
    await choose(s, /--no-commit/)
    await s.until(/merge em andamento/)
    await s.until(/continuar \(o\)/)
    assert.equal(git(dir, 'rev-parse', 'HEAD'), head)
    assert.equal(git(dir, 'diff', '--cached', '--name-only'), 'x.ts')
  })
  it('merge, --no-ff, --ff-only e rebase fazem o que dizem', async () => {
    for (const [what, parents] of [[/merge /, 1], [/--no-ff/, 2], [/--ff-only/, 1]] as const) {
      const { s, dir } = await onMenu(one => branch(one, 'feat/x'))
      await choose(s, what)
      await told(s, /feat\/x entrou em main/)
      assert.equal(git(dir, 'log', '-1', '--format=%p').split(' ').length, parents, String(what))
    }
    const { s, dir } = await onMenu(one => (branch(one, 'feat/x'), commit(one, 'daqui', { 'c.ts': 'c\n' })))
    await choose(s, /rebase/)
    await told(s, /main reaplicado sobre feat\/x/)
    assert.equal(git(dir, 'log', '-2', '--format=%s'), 'daqui\nfeat: feat/x')
  })
  it('git-workflow · Conflitos previstos', async () => {
    const { s, dir } = await onGit({ files: { 'a.ts': 'um\n', 'ação.ts': 'um\n' }, prepare: one => (branch(one, 'feat/x', { 'a.ts': 'x\n', 'ação.ts': 'x\n' }), commit(one, 'nosso', { 'a.ts': 'n\n', 'ação.ts': 'n\n' })) })
    const state = () => ['status --porcelain=v2', 'rev-parse HEAD', 'for-each-ref', 'ls-files -s'].map(args => git(dir, ...args.split(' '))).join('\n')
    const before = state()
    await s.goTo(/. feat\/x/)
    await s.key('v')
    const frame = await s.until(/2 conflitos previstos/)
    assert.match(frame, /merge de feat\/x: 2 conflitos previstos/)
    assert.match(frame, /│ +a\.ts/)
    assert.match(frame, /│ +ação\.ts/)
    assert.equal(state(), before)
  })
  it('git-workflow · Sem conflitos', async () => {
    const { s, dir } = await onMenu(one => branch(one, 'feat/x'))
    await s.until(/merge de feat\/x: sem conflitos previstos/)
    // Outro HEAD com o menu aberto: a previsão é refeita.
    commit(dir, 'choca', { 'feat-x.ts': 'outro\n' })
    await reread(s, /1 conflito previsto/)
  })
  it('git-workflow · Git sem merge-tree', async () => {
    const real = git('.', '--exec-path')
    fakeBin({ git: `#quiet\ncase " $* " in *" merge-tree "*) echo 'usage: git merge-tree <base>' >&2; exit 129;; esac\nPATH="\${PATH#*:}"; exec git "$@"` })
    assert.ok(real)
    const { s } = await onMenu(one => branch(one, 'feat/x'))
    const frame = await s.until(/previsão indisponível/)
    assert.match(frame, /--squash/)
  })
  it('a previsão espera 20 segundos, e sem resposta não está disponível', async () => {
    let limit = 0
    const seen = await previewMerge(async (_, ms = 0) => ((limit = ms), { exitCode: 1, stdout: '', stderr: 'sem resposta em 20 s', isLate: true }), 'x').catch(() => undefined)
    assert.equal(limit, 20_000)
    assert.equal(seen?.kind, 'unsupported')
  })
  it('git-workflow · Cherry-pick de um commit', async () => {
    let first = ''
    const { s, dir } = await onMenu(one => {
      first = branch(one, 'feat/x', { 'um.ts': '1\n' })
      git(one, 'switch', '-q', 'feat/x')
      commit(one, 'feat: segundo', { 'dois.ts': '2\n' })
      git(one, 'switch', '-q', 'main')
    })
    await s.goTo(/cherry-pick/)
    await s.key('l')
    const frame = await s.until(/commits de feat\/x que main não tem/)
    assert.match(frame, /feat: segundo[\s\S]*feat: feat\/x/)
    await choose(s, new RegExp(first))
    await told(s, new RegExp(`${first} trazido para main`))
    assert.equal(git(dir, 'log', '-1', '--format=%s'), 'feat: feat/x')
    assert.ok(existsSync(join(dir, 'um.ts')) && !existsSync(join(dir, 'dois.ts')))
  })
  it('um cherry-pick sem o que trazer diz isso', async () => {
    const { s } = await onMenu(one => merged(one, 'feat/x'))
    await s.goTo(/cherry-pick/)
    await s.key('l')
    await told(s, /nada a trazer/)
  })
})

describe('git-workflow: limpar mescladas', () => {
  const onCleanup = async (prepare: (dir: string) => unknown, sees: RegExp = /todas/) => {
    const made = await onGit({ prepare: dir => void prepare(dir) })
    await made.s.goTo(/limpar mescladas/)
    await made.s.key('l')
    await made.s.until(sees)

    return made
  }
  it('git-workflow · Branch recém-criada', async () => {
    const { s } = await onCleanup(one => (merged(one, 'feat/a'), git(one, 'branch', 'feat/nova')))
    const list = (await s.frame()).split('fechar a limpeza')[1]?.split('todas')[0] ?? ''
    assert.match(list, /feat\/a/)
    assert.doesNotMatch(list, /feat\/nova/)
  })
  it('git-workflow · Nada a limpar', async () => {
    const { s } = await onGit()
    await s.goTo(/limpar mescladas/)
    await s.key('l')
    await told(s, /não há branches para limpar/)
  })
  it('git-workflow · Limpar todas', async () => {
    const { s, dir } = await onCleanup(one => (addRemote(one), merged(one, 'feat/a'), gone(one, 'feat/b', true)))
    await s.goTo(/todas/)
    await s.key('l')
    await s.until(/apagar 2 branches \(feat\/a, feat\/b\)\? l de novo/)
    await s.key('l')
    await told(s, /2 apagadas/)
    assert.deepEqual(locals(dir), ['main'])
  })
  it('git-workflow · Limpeza parcial', async () => {
    const { s, dir } = await onCleanup(one => (addRemote(one), merged(one, 'feat/a'), gone(one, 'feat/c', false)))
    await s.goTo(/todas/)
    await twice(s, 'l')
    await told(s, /1 apagada, 1 recusada/)
    assert.deepEqual(locals(dir), ['feat/c', 'main'])
    await s.key('k')
    await twice(s, 'l')
    await s.until(/forçar feat\/c \(-D\)\? l de novo/)
    await told(s, /feat\/c não está no main/)
    await s.key('l')
    await told(s, /feat\/c apagada/)
    assert.deepEqual(locals(dir), ['main'])
  })
  it('git-workflow · Lista mudou', async () => {
    const { s, dir } = await onCleanup(one => (merged(one, 'feat/a'), merged(one, 'feat/b'), branch(one, 'feat/c')))
    await s.goTo(/todas/)
    await s.key('l')
    await s.until(/apagar 2 branches/)
    git(dir, 'merge', '-q', '--no-ff', '--no-edit', 'feat/c')
    await s.key('l')
    await told(s, /a lista mudou/)
    await s.until(/apagar 3 branches \(feat\/a, feat\/b, feat\/c\)\? l de novo/)
    assert.equal(locals(dir).length, 4)
  })
  it('git-workflow · Limpeza fora do principal', async () => {
    const { s, dir } = await onCleanup(one => (git(one, 'branch', 'feat/z'), merged(one, 'feat/a'), git(one, 'switch', '-q', 'feat/z')))
    await s.goTo(/todas/)
    await s.key('k')
    await s.key('l')
    await s.until(/apagar feat\/a\? l de novo/)
    await s.key('l')
    await told(s, /feat\/a apagada/)
    assert.deepEqual(locals(dir), ['feat/z', 'main'])
  })
  it('sem branch principal, recusa', async () => {
    const { s } = await onGit({ prepare: one => (git(one, 'branch', '-m', 'tronco'), git(one, 'branch', 'x')) })
    await s.goTo(/limpar mescladas/)
    await s.key('l')
    await told(s, /sem branch principal/)
  })
})

describe('git-worktrees', () => {
  const wt = (name: string) => (dir: string) => void git(dir, 'worktree', 'add', '-qb', name, `../app-${name.replaceAll('/', '-')}`)
  it('git-worktrees · Duas worktrees', async () => {
    const { s } = await onGit({ prepare: wt('feat/x') })
    const section = (await s.until(/\.\.\/app-feat-x/)).split('Worktrees')[1] ?? ''
    assert.match(section, /main +limpa[\s\S]*principal · esta sessão[\s\S]*feat\/x +limpa\s*\n +\.\.\/app-feat-x/)
  })
  it('git-worktrees · Branch novo', async () => {
    const { s, dir } = await onGit({ prepare: one => git(one, 'branch', 'existe') })
    await s.goTo(/nova worktree/)
    await s.key('n')
    await fill(s, 'feat/y')
    await told(s, /worktree criada em .*\/app-feat-y/)
    await s.until(/\.\.\/app-feat-y/)
    assert.equal(git(`${dir}-feat-y`, 'branch', '--show-current'), 'feat/y')
    await s.goTo(/nova worktree/)
    await s.key('l')
    await fill(s, 'existe')
    await s.until(/\.\.\/app-existe/)
    assert.equal(git(`${dir}-existe`, 'branch', '--show-current'), 'existe')
  })
  it('git-worktrees · Destino ou branch ocupados', async () => {
    const { s, dir } = await onGit({ prepare: one => (mkdirSync(`${one}-cheia`), git(one, 'worktree', 'add', '-qb', 'uso', '../em-uso')) })
    const before = locals(dir)
    for (const [name, why] of [['cheia', /app-cheia já existe: nada foi criado/], ['a..b', /não é um nome de branch válido/], ['uso', /worktree: fatal: .*uso.*already/]] as const) {
      await s.goTo(/nova worktree/)
      await s.key('l')
      await fill(s, name)
      await told(s, why)
      assert.match(await s.until(/INSERT/), new RegExp(name.replaceAll('.', '\\.')))
      await cancel(s)
    }
    assert.deepEqual(locals(dir), before)
    assert.equal(git(dir, 'worktree', 'list').split('\n').length, 2)
  })
  it('git-worktrees · Tentar remover a principal', async () => {
    const { s, dir } = await onGit({ prepare: wt('x') })
    await s.goTo(/. main +limpa/)
    await s.key('z')
    await told(s, /principal não se remove/)
    const inside = await onGit({ prepare: wt('y') })
    assert.ok(existsSync(dir) && existsSync(`${inside.dir}-y`))
  })
  it('uma worktree limpa sai em dois toques', async () => {
    const { s, dir } = await onGit({ prepare: wt('x') })
    await s.goTo(/. x +limpa/)
    await s.key('z')
    await s.until(/remover\? z de novo/)
    assert.ok(existsSync(`${dir}-x`))
    await s.key('z')
    await told(s, /worktree removida/)
    assert.equal(existsSync(`${dir}-x`), false)
    assert.ok(locals(dir).includes('x'))
  })
  it('git-worktrees · Remover uma suja', async () => {
    const { s, dir } = await onGit({ prepare: one => (wt('x')(one), put(`${one}-x`, { 'solto.txt': 'x\n' })) })
    await s.goTo(/. x +suja/)
    await twice(s, 'z')
    await s.until(/forçar\? z de novo/)
    assert.ok(existsSync(`${dir}-x/solto.txt`))
    await s.key('z')
    await told(s, /worktree removida/)
    assert.equal(existsSync(`${dir}-x`), false)
    assert.ok(locals(dir).includes('x'))
    await s.until(/nenhuma worktree além da principal/)
  })
  it('git-worktrees · Só a principal', async () => {
    const { s } = await onGit()
    await s.until(/nenhuma worktree além da principal · n nova worktree/)
  })
})
