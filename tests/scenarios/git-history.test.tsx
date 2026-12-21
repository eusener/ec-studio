// Cenários de git-workflow: commits, histórico e blame, tags, clone, ajuda, sub-abas e o detalhe.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'

import { fileHistory } from '../../src/git/commands.ts'
import { GIT_SUBS } from '../../src/git/subs.ts'
import type { GitSub } from '../../src/git/tab.ts'
import { textLine } from '../../src/pane/lines.ts'
import { TAB_KEYS } from '../../src/tabs.ts'
import { conflicted, docked, later } from '../base.ts'
import { cancel, fakeBin, fakeHelix, fill, onGit, told, wideGit } from '../git-base.ts'
import { addRemote, commit, git, makeRepo, put, runner } from '../git-repo.ts'

const subject = (dir: string) => git(dir, 'log', '-1', '--format=%s')
const head = (dir: string) => git(dir, 'rev-parse', '--short', 'HEAD')

describe('git-workflow: commits', () => {
  it('git-workflow · Commit não enviado', async () => {
    const { s } = await onGit({ prepare: one => (addRemote(one), commit(one, 'só aqui')) })
    const frame = await s.until(/só aqui/)
    assert.match(frame, /↑ [0-9a-f]+ só aqui/)
    assert.doesNotMatch(frame, /↑ [0-9a-f]+ inicial/)
  })
  it('git-workflow · Menu do commit', async () => {
    const { s } = await onGit({ prepare: one => commit(one, 'segundo') })
    await s.goTo(/[0-9a-f]+ segundo/)
    await s.key('l')
    assert.match(await s.until(/reverter/), /segundo[\s\S]*reverter[\s\S]*emendar/)
    await s.key('h')
    await s.goTo(/[0-9a-f]+ inicial/)
    await s.key('l')
    assert.doesNotMatch(await s.until(/reverter/), /emendar/)
  })
  it('git-workflow · Reverter', async () => {
    const { s, dir } = await onGit({ prepare: one => commit(one, 'troca', { 'a.ts': 'dois\n' }) })
    const hash = head(dir)
    await s.goTo(/[0-9a-f]+ troca/)
    await s.key('l')
    await s.goTo(/reverter/)
    await s.key('l')
    await s.until(new RegExp(`reverter ${hash}\\? l de novo`))
    assert.equal(head(dir), hash)
    await s.key('l')
    await told(s, new RegExp(`${hash} revertido`))
    assert.equal(subject(dir), 'Revert "troca"')
    assert.equal(git(dir, 'show', 'HEAD:a.ts'), 'um')
  })
  it('reverter recusa um commit de merge', async () => {
    const { s, dir } = await onGit({
      prepare: one => {
        git(one, 'switch', '-qc', 'x')
        commit(one, 'x', { 'x.ts': 'x\n' })
        git(one, 'switch', '-q', 'main')
        git(one, 'merge', '-q', '--no-ff', '-m', 'junta', 'x')
      },
    })
    await s.goTo(/[0-9a-f]+ junta/)
    await s.key('l')
    await s.goTo(/reverter/)
    await s.key('l')
    await told(s, /é um commit de merge/)
    assert.equal(subject(dir), 'junta')
  })
  const amend = async (s: Awaited<ReturnType<typeof onGit>>['s'], what: RegExp) => {
    await s.goTo(what)
    await s.key('l')
    await s.goTo(/emendar/)
    await s.key('l')
  }
  it('git-workflow · Emendar com mensagem nova', async () => {
    const { s, dir } = await onGit({ prepare: one => (commit(one, 'errado', { 'c.ts': 'c\n' }), put(one, { 'b.ts': 'b\n' })) })
    await s.key('i')
    await fill(s, 'fix: corrige o export')
    await told(s, /nada em stage/)
    await s.key('a')
    await s.until(/Em stage\s+1/)
    await amend(s, /[0-9a-f]+ errado/)
    await s.until(/emendar com a mensagem do campo\? l de novo/)
    await s.key('l')
    await told(s, /último commit emendado/)
    assert.equal(git(dir, 'log', '--format=%s'), 'fix: corrige o export\ninicial')
    assert.equal(git(dir, 'show', '--format=', '--name-only', 'HEAD'), 'b.ts\nc.ts')
    await s.until(/mensagem do commit \(i\)/)
  })
  it('emendar sem texto mantém a mensagem, e a pergunta cabe em 46 colunas', async () => {
    const { s, dir } = await onGit({ width: 46, prepare: one => (put(one, { 'b.ts': 'b\n' }), git(one, 'add', '-A')) })
    await amend(s, /[0-9a-f]+ inicial/)
    await s.until(() => s.frame().then(frame => frame.replace(/[│\s]+/g, ' ').includes('emendar mantendo a mensagem? l de novo')))
    await s.key('l')
    await told(s, /último commit emendado/)
    assert.equal(git(dir, 'log', '--format=%s'), 'inicial')
    assert.match(git(dir, 'ls-tree', '--name-only', 'HEAD'), /b\.ts/)
  })
  it('git-workflow · Commit já enviado', async () => {
    const { s, dir } = await onGit({ prepare: one => (addRemote(one), put(one, { 'b.ts': 'b\n' }), git(one, 'add', '-A')) })
    const before = head(dir)
    await amend(s, /[0-9a-f]+ inicial/)
    await told(s, /o commit já foi enviado/)
    assert.equal(head(dir), before)
  })
  it('git-workflow · Nada a emendar', async () => {
    const { s } = await onGit()
    await amend(s, /[0-9a-f]+ inicial/)
    await told(s, /nada a emendar/)
    assert.doesNotMatch(await s.frame(), /de novo/)
  })
  it('emendar recusa com uma operação em andamento e com HEAD solto', async () => {
    const parked = await onGit({ prepare: conflicted() })
    await amend(parked.s, /[0-9a-f]+ nosso/)
    await told(parked.s, /merge em andamento: termine ou aborte antes/)
    const loose = await onGit({ prepare: one => (git(one, 'switch', '-q', '--detach'), put(one, { 'a.ts': 'x\n' }), git(one, 'add', '-A')) })
    await amend(loose.s, /[0-9a-f]+ inicial/)
    await told(loose.s, /HEAD solto/)
  })
})

describe('git-workflow: histórico e blame', () => {
  it('git-workflow · Histórico', async () => {
    const opened = fakeHelix()
    const { s, dir } = await onGit({
      files: { 'src/velho.ts': 'uma\nduas\ntrês\n' },
      prepare: one => {
        git(one, 'mv', 'src/velho.ts', 'src/a.ts')
        git(one, 'commit', '-qm', 'renomeia')
        commit(one, 'muda', { 'src/a.ts': 'uma\nduas\nquatro\n' })
        put(one, { 'src/a.ts': 'uma\nduas\nquatro\nx\n' })
      },
    })
    await s.goTo(/M src\/a\.ts/)
    await s.key('v')
    await s.goTo(/histórico/)
    await s.key('l')
    await s.until(() => opened() !== undefined)
    const path = opened() ?? ''
    const text = readFileSync(path.startsWith('/') ? path : join(dir, path), 'utf8')
    assert.ok(!path.startsWith(dir) && /\.history\.diff$/.test(path), path)
    assert.match(text, /muda[\s\S]*\+quatro[\s\S]*renomeia[\s\S]*inicial/)
    assert.match(text, /Teste/)
    await s.key('v')
    await s.goTo(/blame/)
    await s.key('l')
    await s.until(() => /\.blame\.txt$/.test(opened() ?? ''))
    assert.match(readFileSync(opened() ?? '', 'utf8'), /Teste.*1\) /)
  })
  it('git-workflow · Arquivo sem commit', async () => {
    const opened = fakeHelix()
    const { s } = await onGit({ prepare: one => put(one, { 'novo.ts': 'x\n' }) })
    await s.goTo(/\? novo\.ts/)
    await s.key('v')
    await s.goTo(/blame/)
    await s.key('l')
    await told(s, /novo\.ts ainda não tem commits/)
    assert.equal(opened(), undefined)
  })
  it('o histórico para em 5000 linhas, e diz isso', async () => {
    const { dir, remove } = makeRepo({ 'a.ts': 'x\n'.repeat(6000) })
    later(remove)
    const got = await fileHistory(runner(dir), 'a.ts')
    assert.equal(got.kind, 'done')
    const lines = got.kind === 'done' ? got.text.trimEnd().split('\n') : []
    assert.ok(lines.length >= 5000 && lines.length <= 5003, String(lines.length))
    assert.match(lines.at(-1) ?? '', /5000/)
  })
})

describe('git-workflow: tags e clone', () => {
  it('git-workflow · Criar e enviar', async () => {
    const { s, dir } = await onGit({ prepare: one => void addRemote(one) })
    await s.goTo(/nova tag/)
    await s.key('l')
    await fill(s, 'v1.2.0')
    await told(s, /tag v1\.2\.0 no HEAD/)
    await s.until(/v1\.2\.0 ·/)
    await s.goTo(/enviar/)
    await s.key('l')
    await told(s, /v1\.2\.0 enviada ao origin/)
    assert.equal(git(dir, 'rev-parse', 'v1.2.0'), git(dir, 'rev-parse', 'HEAD'))
    assert.match(git(dir, 'ls-remote', '--tags', 'origin'), /v1\.2\.0/)
  })
  it('git-workflow · Tag repetida', async () => {
    const { s, dir } = await onGit({ prepare: one => (git(one, 'tag', 'v1.2.0'), commit(one, 'depois')) })
    const before = git(dir, 'rev-parse', 'v1.2.0')
    await s.goTo(/nova tag/)
    await s.key('l')
    await fill(s, 'v1.2.0')
    await told(s, /a tag v1\.2\.0 já existe/)
    await s.until(/INSERT/)
    await fill(s, ' x')
    await told(s, /"v1\.2\.0 x" não é um nome de tag válido/)
    assert.equal(git(dir, 'rev-parse', 'v1.2.0'), before)
  })
  const clone = async (s: Awaited<ReturnType<typeof onGit>>['s'], target: string) => {
    await s.goTo(/clonar/)
    await s.key('l')
    await fill(s, target)
  }
  it('git-workflow · Clone pelo nome curto', async () => {
    const { log } = fakeBin({ gh: 'case "$1" in repo) mkdir -p "$4";; esac' })
    const { s, dir } = await onGit()
    await clone(s, 'acme/lib')
    const dest = join(dirname(dir), 'lib')
    await told(s, /clonado em .*\/lib$/)
    await s.until(/clonado em [\s\S]*lib/)
    assert.deepEqual(log('gh').slice(-4), ['repo', 'clone', 'acme/lib', dest])
    assert.ok(existsSync(dest))
  })
  it('git-workflow · Pasta já existe', async () => {
    const { log } = fakeBin({ gh: 'exit 0' })
    const { s, dir } = await onGit()
    mkdirSync(join(dirname(dir), 'lib'))
    await clone(s, 'acme/lib')
    await told(s, /\/lib já existe: nada foi clonado/)
    assert.deepEqual(log('gh'), ['--version'])
  })
  it('git-workflow · Nome curto sem gh', async () => {
    fakeBin({ gh: 'exit 127' })
    const { s } = await onGit()
    // Sem `gh` no PATH: só os programas que o painel usa.
    const path = process.env.PATH
    process.env.PATH = dirname(git('.', '--exec-path')) === '' ? path : '/nonexistent-ec'
    try {
      await clone(s, 'acme/lib')
      await told(s, /dono\/repo precisa do gh: cole a URL/)
    } finally {
      process.env.PATH = path
    }
  })
  it('git-workflow · Alvo recusado', async () => {
    const { s, dir } = await onGit()
    const { log } = fakeBin({ gh: 'exit 0' })
    for (const target of ['--upload-pack=touch x', 'ext::sh -c x', 'https://x.org/..']) {
      const before = s.toasts.length
      await clone(s, target)
      await s.until(() => s.toasts.length > before)
      await cancel(s)
    }
    assert.ok(log('gh').every(arg => arg === '--version'))
    assert.equal(existsSync(join(dir, 'x')), false)
  })
})

describe('git-workflow: teclas, sub-abas e detalhe', () => {
  it('git-workflow · Ajuda da aba Git', async () => {
    const { s } = await docked({ height: 100 })
    await s.key('3')
    await s.until(/Em stage/)
    await s.key('0')
    const frame = (await s.until(/apaga lá/)).replace(/\s+/g, ' ')
    for (const words of ['num remoto, apaga lá', 'histórico e blame', 'resolver tudo ou revisar o merge', 'com um merge à espera, a do merge']) assert.ok(frame.includes(words), words)
  })
  it('git-workflow · Sem tecla duplicada por contexto', async () => {
    const all = TAB_KEYS.git.flatMap(def => def.keys)
    assert.equal(new Set(all).size, all.length)
    // Na tela: o rodapé de cada posição nunca mostra a mesma tecla duas vezes.
    const check = async (s: Awaited<ReturnType<typeof onGit>>['s'], spots: RegExp[]) => {
      for (const spot of spots) {
        await s.goTo(spot)
        const lines = (await s.frame()).trimEnd().split('\n')
        const foot = lines.slice(-6).join('  ')
        const keys = [...foot.matchAll(/(?:^|\s{2,}|· )([a-z@.,0-9]) (?=\p{L})/gu)].map(([, key]) => key)
        assert.ok(keys.length > 2, `${spot}: ${foot}`)
        assert.equal(new Set(keys).size, keys.length, `${spot}: ${foot}`)
      }
    }
    const { s } = await onGit({
      prepare: one => (addRemote(one), git(one, 'push', '-q', 'origin', 'main:r'), git(one, 'branch', 'local'), git(one, 'tag', 'v1'), put(one, { 'a.ts': 'x\n' })),
    })
    await check(s, [/M a\.ts/, /. local/, /. origin\/r/, /[0-9a-f]+ inicial/, /enviar/])
    const parked = await onGit({ prepare: conflicted() })
    await check(parked.s, [/helix \(e\)/, /continuar/])
  })
  /** No lugar das sub-abas de verdade, estas. */
  const withSubs = (...labels: string[]) => {
    const real = GIT_SUBS.splice(0)
    GIT_SUBS.push(...labels.map(label => (): GitSub => ({ id: label, label, lines: () => [textLine(`conteúdo de ${label}`)], actions: {} })))
    later(() => GIT_SUBS.splice(0, GIT_SUBS.length, ...real))
  }
  it('git-workflow · Trocar para CI', async () => {
    withSubs('CI')
    const { s } = await onGit()
    await s.key(']')
    await s.until(/conteúdo de CI/)
    await s.key('[')
    await s.until(/Em stage/)
    await s.click('CI')
    await s.until(/conteúdo de CI/)
    // Volta à última sub-aba da sessão.
    await s.key('1')
    await s.key('3')
    await s.until(/conteúdo de CI/)
  })
  it('git-workflow · Primeira abertura', async () => {
    withSubs('CI')
    const { s } = await onGit()
    assert.match(await s.frame(), /Status +CI[\s\S]*Em stage/)
  })
  it('git-workflow · Dar a volta', async () => {
    withSubs('CI', 'Segurança')
    const { s } = await onGit()
    await s.key('[')
    await s.until(/conteúdo de Segurança/)
    await s.key(']')
    await s.until(/Em stage/)
  })
  it('git-workflow · Só Status', async () => {
    withSubs()
    const { s } = await onGit()
    const before = await s.frame()
    assert.doesNotMatch(before, /\bStatus\b/)
    await s.key(']')
    await s.key('[')
    assert.equal(await s.frame(), before)
  })
  it('git-workflow · Cursor num commit', async () => {
    const { s } = await wideGit({ prepare: one => (commit(one, 'feat: assunto\n\nCorpo da mensagem.', { 'ação.ts': 'x\n' }), git(one, 'branch', 'outra')) })
    await s.goTo(/[0-9a-f]+ feat: assunto/)
    const frame = await s.until(/Corpo da mensagem\./)
    assert.match(frame, /A ação\.ts/)
    await s.goTo(/. outra/).catch(async () => (await s.key('g'), s.goTo(/. outra/)))
    await s.until(/Commits de outra/)
  })
  it('no Workbench, um arquivo mostra o diff e o resto as ações', async () => {
    const { s } = await wideGit({ prepare: one => put(one, { 'a.ts': 'dois\n' }) })
    await s.goTo(/M a\.ts/)
    await s.until(/\+.*dois/)
    await s.goTo(/nova tag/)
    await s.until(/Ações[\s\S]*push/)
  })
})
