// Cenários de git-workflow: operações paradas, conflitos, pedidos ao agente e a mensagem do merge.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { conflicted, withChange } from '../base.ts'
import { fill, onGit, reread, told } from '../git-base.ts'
import { commit, git, put, tryGit } from '../git-repo.ts'

/** Um merge de `feat/x` parado em conflitos em cada arquivo. */
const merging = (...paths: string[]) => (dir: string): void => {
  const all = (text: string) => Object.fromEntries(paths.map(path => [path, `${text}\n`]))
  commit(dir, 'base', all('base'))
  git(dir, 'switch', '-qc', 'feat/x')
  commit(dir, 'feat: lado deles', all('deles'))
  git(dir, 'switch', '-q', 'main')
  commit(dir, 'fix: lado nosso', all('nosso'))
  tryGit(dir, 'merge', 'feat/x')
}
/** O mesmo merge, já sem conflitos, à espera. */
const waiting = (dir: string): void => {
  merging('a.ts')(dir)
  commitless(dir)
}
const commitless = (dir: string) => (put(dir, { 'a.ts': 'os dois\n' }), git(dir, 'add', '-A'))
const subject = (dir: string) => git(dir, 'log', '-1', '--format=%s')
const isMerging = (dir: string) => git(dir, 'rev-parse', '-q', '--verify', 'MERGE_HEAD') !== ''

describe('git-workflow: operação parada e conflitos', () => {
  it('git-workflow · Resolver com o agente', async () => {
    const { s } = await onGit({ prepare: merging('a.ts') })
    await s.goTo(/agente \(y\)/)
    await s.key('l')
    await s.until(() => /@a\.ts/.test(s.prompt.text))
    assert.match(s.prompt.text, /conflito de @a\.ts deixado pelo merge.*"nosso".*branch atual.*"deles".*está entrando.*não faça commit/)
    assert.deepEqual(s.sent, [])
  })
  it('git-workflow · Marcadores restantes', async () => {
    const { s, dir } = await onGit({ prepare: merging('a.ts') })
    await s.goTo(/. resolvido/)
    await s.key('l')
    await told(s, /a\.ts ainda tem marcadores de conflito/)
    assert.equal(git(dir, 'diff', '--name-only', '--diff-filter=U'), 'a.ts')
    put(dir, { 'a.ts': 'os dois\n' })
    await s.key('l')
    await s.until(/pronto/)
    assert.equal(git(dir, 'diff', '--name-only', '--diff-filter=U'), '')
  })
  it('nosso e deles ficam com o lado certo, em dois toques', async () => {
    const { s, dir } = await onGit({ prepare: merging('a.ts', 'b.ts') })
    await s.goTo(/nosso/)
    await s.key('l')
    await s.key('l')
    await s.until(/1 em conflito/)
    assert.equal(git(dir, 'show', ':a.ts'), 'nosso')
    await s.goTo(/deles/)
    await s.key('l')
    await s.key('l')
    await s.until(/pronto/)
    assert.equal(git(dir, 'show', ':b.ts'), 'deles')
    assert.ok(isMerging(dir))
  })
  it('git-workflow · Merge com três conflitos', async () => {
    const { s } = await onGit({ prepare: merging('a.ts', 'b.ts', 'c.ts') })
    await s.goTo(/continuar \(o\)/)
    await s.key('y')
    await s.until(() => s.prompt.text !== '')
    assert.match(s.prompt.text, /merge de feat\/x em main: @a\.ts @b\.ts @c\.ts/)
    assert.match(s.prompt.text, /Commits de main desde a base comum: [^.]*fix: lado nosso\. Commits de feat\/x desde a base comum: [^.]*feat: lado deles\./)
    assert.match(s.prompt.text, /não faça commit nem continue o merge/)
    assert.deepEqual(s.sent, [])
  })
  it('git-workflow · y numa linha de arquivo', async () => {
    const { s } = await onGit({ prepare: merging('a.ts', 'b.ts') })
    await s.goTo(/helix \(e\)/)
    await s.key('y')
    await s.until(() => s.prompt.text !== '')
    assert.match(s.prompt.text, /^Resolva o conflito de @a\.ts/)
    assert.doesNotMatch(s.prompt.text, /b\.ts/)
  })
  it('git-workflow · Cherry-pick com conflito', async () => {
    let hash = ''
    const { s } = await onGit({
      prepare: dir => {
        git(dir, 'switch', '-qc', 'feat/x')
        hash = commit(dir, 'feat: vem de lá', { 'a.ts': 'deles\n' })
        git(dir, 'switch', '-q', 'main')
        commit(dir, 'nosso', { 'a.ts': 'nosso\n' })
        tryGit(dir, 'cherry-pick', hash)
      },
    })
    await s.until(/cherry-pick em andamento/)
    assert.doesNotMatch(await s.frame(), /pular/)
    await s.goTo(/agente: resolver tudo/)
    await s.key('l')
    await s.until(() => s.prompt.text !== '')
    assert.match(s.prompt.text, new RegExp(`cherry-pick de ${hash} feat: vem de lá em main: @a\\.ts`))
    assert.deepEqual(s.sent, [])
  })
  it('no rebase os lados vêm invertidos no pedido, e pular segue adiante', async () => {
    const { s, dir } = await onGit({
      prepare: one => {
        git(one, 'switch', '-qc', 'feat/x')
        commit(one, 'feat: da vez', { 'a.ts': 'deles\n' })
        git(one, 'switch', '-q', 'main')
        commit(one, 'nosso', { 'a.ts': 'nosso\n' })
        git(one, 'switch', '-q', 'feat/x')
        tryGit(one, 'rebase', 'main')
      },
    })
    await s.goTo(/pular/)
    await s.key('y')
    await s.until(() => s.prompt.text !== '')
    assert.match(s.prompt.text, /rebase de feat\/x sobre main, no commit [0-9a-f]+ feat: da vez.*os lados se invertem.*"nosso"\) é main/)
    await s.key('<leader>j')
    await s.key('h')
    await s.key('l')
    await told(s, /commit pulado/)
    assert.equal(subject(dir), 'nosso')
    assert.equal(git(dir, 'branch', '--show-current'), 'feat/x')
  })
  it('um revert parado: o pedido diz o commit, e abortar volta', async () => {
    let hash = ''
    const { s, dir } = await onGit({
      prepare: one => {
        hash = commit(one, 'feat: some', { 'a.ts': 'dois\n' })
        commit(one, 'depois', { 'a.ts': 'três\n' })
        tryGit(one, 'revert', '--no-edit', hash)
      },
    })
    await s.goTo(/continuar \(o\)/)
    await s.key('y')
    await s.until(() => s.prompt.text !== '')
    assert.match(s.prompt.text, new RegExp(`revert de ${hash} feat: some em main.*o que o revert desfaz`))
    await s.key('<leader>j')
    await s.key('h')
    await s.key('z')
    await s.until(/abortar\? z de novo/)
    await s.key('z')
    await told(s, /revert abortado/)
    assert.equal(git(dir, 'status', '--porcelain'), '')
  })
  it('git-workflow · Revisar antes de continuar', async () => {
    const { s, dir } = await onGit({ prepare: waiting })
    await s.goTo(/continuar \(o\)/)
    await s.key('y')
    await s.until(() => s.prompt.text !== '')
    assert.match(s.prompt.text, /^Revise o merge de feat\/x em main.*git diff HEAD.*git diff MERGE_HEAD.*Não faça commit/)
    assert.deepEqual(s.sent, [])
    assert.ok(isMerging(dir))
  })
  it('continuar recusa com conflitos abertos, e um stash em conflito só mostra os arquivos', async () => {
    const { s } = await onGit({ prepare: conflicted() })
    await s.key('o')
    await told(s, /ainda há 1 arquivo\(s\) em conflito/)
    const other = await onGit({
      prepare: dir => {
        put(dir, { 'a.ts': 'guardado\n' })
        git(dir, 'stash')
        commit(dir, 'outro', { 'a.ts': 'outro\n' })
        tryGit(dir, 'stash', 'pop')
      },
    })
    const frame = await other.s.until(/Conflitos\s+1 em conflito/)
    assert.doesNotMatch(frame, /continuar \(o\)|abortar \(z\)/)
  })
})

describe('git-workflow: mensagem do merge', () => {
  it('git-workflow · Continuar com a mensagem do campo', async () => {
    const { s, dir } = await onGit({ prepare: merging('a.ts') })
    await s.key('i')
    await fill(s, 'feat: junta o export')
    await told(s, /ainda há 1 arquivo/)
    commitless(dir)
    await reread(s, /pronto/)
    await s.key('o')
    await told(s, /merge concluído/)
    assert.equal(subject(dir), 'feat: junta o export')
    assert.equal(git(dir, 'log', '-1', '--format=%p').split(' ').length, 2)
    await s.until(/mensagem do commit \(i\)/)
  })
  it('git-workflow · Mensagem esquecida no campo', async () => {
    const { s, dir } = await onGit({ prepare: one => (merging('b.ts')(one), git(one, 'merge', '--abort')) })
    await s.key('i')
    await fill(s, 'wip')
    await told(s, /nada em stage/)
    tryGit(dir, 'merge', 'feat/x')
    await reread(s, /merge em andamento/)
    put(dir, { 'b.ts': 'os dois\n' })
    git(dir, 'add', '-A')
    await reread(s, /pronto/)
    await s.key('o')
    await told(s, /merge concluído/)
    assert.equal(subject(dir), "Merge branch 'feat/x'")
    await s.until(/\n\s+wip/)
  })
  it('git-workflow · m com conflitos abertos', async () => {
    const { s } = await onGit({ reply: 'x', prepare: merging('a.ts') })
    await s.key('m')
    await told(s, /resolva os conflitos antes/)
    assert.deepEqual(s.sent, [])
  })
  it('git-workflow · Merge da branch de uma change', async () => {
    const { s, dir } = await onGit({
      reply: 'feat(export): traz a exportação dos dados\n\nCo-Authored-By: X <x@x>',
      prepare: one => {
        withChange(one)
        git(one, 'switch', '-qc', 'feat/add-export')
        commit(one, 'feat: exporta csv', { 'csv.ts': 'x\n' })
        git(one, 'switch', '-q', 'main')
        git(one, 'merge', '-q', '--no-ff', '--no-commit', 'feat/add-export')
      },
    })
    await s.until(/merge em andamento/)
    await s.key('m')
    await s.until(/feat\(export\): traz a exportação dos dados/)
    const asked = s.sent[0]?.text ?? ''
    assert.match(asked, /add-export/)
    assert.match(asked, /Exportar os dados\./)
    assert.match(asked, /feat: exporta csv/)
    assert.doesNotMatch(await s.frame(), /Co-Authored/)
    await s.key('o')
    await told(s, /merge concluído/)
    assert.equal(git(dir, 'log', '-1', '--format=%B'), 'feat(export): traz a exportação dos dados')
  })
})
