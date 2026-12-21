// Cenários de github-issues: de onde vêm as issues, a lista, a urgência e o que impede a leitura.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { docked } from '../base.ts'
import { HUB, HUB_LIST, answerOf, api, clis, hub, hubList, issue, json, onIssues, remotes } from '../forge-base.ts'
import type { Rule } from '../forge-base.ts'
import { git } from '../harness.tsx'
import { FULL, withChanges } from '../spec-base.ts'

const project = (repo: string, more = {}) => json({ path_with_namespace: repo, issues_enabled: true, web_url: `https://gitlab.com/${repo}`, ...more })
const labIssue = (iid: number, title: string, labels: string[] = []) => ({ iid, title, labels, state: 'opened', updated_at: '2026-12-01T10:00:00Z', web_url: `https://gitlab.com/x/${iid}` })
const lab = (repo: string, issues: object[], host = 'gitlab.com'): Rule[] => [
  [`glab repo view -R ${host}/${repo} -F json`, project(repo)],
  ...Array.from({ length: Math.floor(issues.length / 100) + 1 }, (_, at): Rule => [
    `glab issue list -R ${host}/${repo} -O json --order created_at --sort desc --per-page 100 --page ${at + 1}`, json(issues.slice(at * 100, at * 100 + 100)),
  ]),
]
const teaIssue = (number: number, title: string) => ({ number, title, labels: [], state: 'open', updated_at: '2026-12-01T10:00:00Z', html_url: `https://git.empresa.com/x/${number}` })
const tea = (login: string, repo: string, issues: object[]): Rule[] => [
  [`tea api -l ${login} -i /repos/${repo}`, api({ full_name: repo, has_issues: true })],
  [`tea api -l ${login} -i /repos/${repo}/issues?state=open&type=issues&limit=50&page=1`, api(issues, 200, issues.length)],
]
const glabIn = (...hosts: string[]): Rule => ['glab auth status', { stderr: hosts.map(host => `${host}\n  ✓ Logged in to ${host} as pessoa (keyring)\n`).join('') }]
const teaIn = (...logins: [string, string][]): Rule => ['tea login list -o json', json(logins.map(([name, url]) => ({ name, url })))]
/** A ordem em que os textos aparecem. */
const ordered = (frame: string, ...words: string[]): void => {
  const at = words.map(word => frame.indexOf(word))
  assert.ok(at.every(one => one >= 0), `${words} em ${at}\n${frame}`)
  assert.deepEqual(at, [...at].sort((one, other) => one - other), frame)
}

describe('github-issues: lista', () => {
  it('github-issues · Repositório com issues abertas', async () => {
    const { s } = await onIssues({ rules: hub(issue(3, { title: 'Três', labels: ['bug'] }), issue(7, { title: 'Sete', updatedAt: '2026-12-02T10:00:00Z' })) })
    const frame = await s.frame()
    assert.match(frame, /GitHub · acme\/app/)
    ordered(frame, '#7 Sete', '#3 Três', 'bug')
    assert.doesNotMatch(frame, /sem urgência/)
  })
  it('github-issues · Nenhuma issue aberta', async () => {
    const { s, cli } = await onIssues({ rules: [...hub(), ['gh issue list -R acme/app --web']], ready: /nenhuma issue aberta no acme\/app/ })
    assert.match(await s.frame(), /o abrir no navegador/)
    await s.key('o')
    await s.until(() => cli.count('gh issue list -R acme/app --web') === 1)
  })
  it('título de terceiros não mexe na tela, em 46 e em 100 colunas', async () => {
    for (const width of [46, 100]) {
      const { s } = await onIssues({
        rules: hub(issue(3, { title: `\u001b[2Jx\nInício ${'muito longo '.repeat(20)}FIM`, labels: ['Alta', 'área: painel'] })), width, terminal: 220,
      })
      const frame = await s.frame()
      assert.match(frame, /#3 x Início muito longo .*…/)
      assert.match(frame, /Alta · 1/)
      assert.match(frame, /Alta · área: painel/)
      assert.doesNotMatch(frame, /FIM/)
    }
  })
  it('github-issues · Mais de 1000 issues', async () => {
    const many = Array.from({ length: 1001 }, (_, at) => issue(1001 - at, at === 1000 ? { labels: ['Crítica'], title: 'Antiga' } : at === 500 ? { labels: ['Baixa'] } : {}))
    const { s } = await onIssues({ rules: hub(...many) })
    const top = await s.frame()
    assert.match(top, /Baixa · 1/)
    assert.doesNotMatch(top, /Crítica|Antiga/)
    await s.key('g')
    ordered(await s.until(/mostrando 1000 de mais de 1000 · o abrir no\s+navegador/), '#2 ', 'mostrando 1000', 'nova issue')
  })
  it('github-issues · Exatamente 1000 issues', async () => {
    const { s } = await onIssues({ rules: hub(...Array.from({ length: 1000 }, (_, at) => issue(1000 - at))) })
    await s.key('g')
    assert.doesNotMatch(await s.until(/#1 Issue 1\b/), /mostrando/)
  })
  it('github-issues · Mais de 100 issues', async () => {
    const { s } = await onIssues({ rules: hub(...Array.from({ length: 170 }, (_, at) => issue(170 - at))) })
    await s.key('g')
    assert.doesNotMatch(await s.until(/#1 Issue 1\b/), /mostrando/)
  })
  it('github-issues · Mesma lista no GitLab', async () => {
    const issues = Array.from({ length: 170 }, (_, at) => labIssue(170 - at, `Issue ${170 - at}`, at === 169 ? ['Alta'] : []))
    const { s, cli } = await onIssues({ rules: lab('acme/app', issues), urls: { origin: 'git@gitlab.com:acme/app.git' } })
    ordered(await s.frame(), 'Alta · 1', '#1 Issue 1', 'sem urgência · 169', '#170 Issue 170')
    assert.equal(cli.count('glab issue list'), 2)
  })
  it('github-issues · Sub-aba escondida', async () => {
    const { s, cli } = await onIssues({ rules: hub(issue(3)) })
    await s.key('1')
    await s.until(/a\.ts|Arquivos/)
    const before = cli.calls().length
    await s.key('r')
    await s.pause(300)
    assert.equal(cli.calls().length, before)
  })
  it('r relê a lista só com a sub-aba à mostra, e a anterior fica enquanto isso', async () => {
    const { s, cli } = await onIssues({ rules: hub(issue(3)) })
    cli.answer([...HUB, [HUB_LIST, { ...hubList([issue(3), issue(4)])[1], wait: 400 }]])
    void s.key('r')
    await s.until(() => cli.count(HUB_LIST) === 2)
    assert.match(await s.frame(), /#3 Issue 3/)
    await s.until(/#4 Issue 4/)
  })
})

describe('github-issues: urgência', () => {
  const SET = [
    issue(10, { labels: ['Baixa'], updatedAt: '2026-12-09T10:00:00Z' }), issue(4, { labels: ['Alta'] }), issue(2, { labels: ['Crítica'] }), issue(30),
    issue(5, { labels: ['Alta'], updatedAt: '2026-12-02T10:00:00Z' }),
  ]
  it('github-issues · Ordem pela urgência', async () => {
    const { s } = await onIssues({ rules: hub(...SET) })
    ordered(await s.frame(), 'Crítica · 1', '#2 ', 'Alta · 2', '#5 ', '#4 ', 'Baixa · 1', '#10 ', 'sem urgência · 1', '#30 ')
  })
  it('github-issues · Cursor pula os títulos', async () => {
    const { s } = await onIssues({ rules: hub(...SET) })
    assert.match(await s.frame(), /❯ #2 /)
    await s.key('j')
    assert.match(await s.frame(), /❯ #5 /)
  })
  it('o cursor segue a issue que muda de grupo', async () => {
    const { s, cli } = await onIssues({ rules: hub(...SET) })
    await s.goTo(/#10 /)
    cli.answer(hub(...SET.map(one => (one.number === 10 ? { ...one, labels: ['Crítica'] } : one))))
    await s.key('r')
    ordered(await s.until(/Crítica · 2/), 'Crítica · 2', '❯ #10 ', '#2 ')
  })
  it('github-issues · Dois rótulos de urgência', async () => {
    const { s } = await onIssues({ rules: hub(issue(1, { labels: ['Baixa', 'alta'] })) })
    const frame = await s.frame()
    assert.match(frame, /Alta · 1/)
    assert.doesNotMatch(frame, /Baixa · 1/)
  })
  it('github-issues · Issue que não veio do manual', async () => {
    const { s } = await onIssues({ rules: hub(issue(1, { labels: ['Crítica'.normalize('NFD')] })) })
    assert.match(await s.frame(), /Crítica · 1/)
  })
  const filter = async (s: Awaited<ReturnType<typeof onIssues>>['s'], text: string) => {
    await s.key('f')
    await s.until(/Enter confirma/)
    await s.type(text)
    await s.key('return')

    return s.until(new RegExp(`filtro: ${text}`))
  }
  it('github-issues · Filtro com grupos', async () => {
    const { s } = await onIssues({ rules: hub(...SET.map(one => ([5, 4, 10].includes(one.number) ? { ...one, title: `Painel ${one.number}` } : one))) })
    const frame = await filter(s, 'PAINEL')
    ordered(frame, 'Alta · 2', 'Baixa · 1')
    assert.doesNotMatch(frame, /Crítica|sem urgência/)
  })
  it('github-issues · Filtro só com issues sem urgência', async () => {
    const { s } = await onIssues({ rules: hub(...SET) })
    const frame = await filter(s, '#30')
    assert.match(frame, /#30 /)
    assert.doesNotMatch(frame, /urgência|Crítica|Alta/)
  })
  it('github-issues · Workbench na sub-aba Issues', async () => {
    const { s } = await onIssues({ rules: hub(issue(1, { labels: ['Alta'], title: 'Um' }), issue(2, { labels: ['Baixa'], title: 'Dois' })), isWide: true })
    ordered(await s.frame(), 'Alta · 1', '❯ #1 Um', 'Baixa · 1', '#2 Dois')
    assert.match(await s.frame(), /│.*#1 Um/)
    await s.key('j')
    assert.match(await s.until(/issues\/2/), /│.*#2 Dois/)
  })
})

describe('github-issues: provedor e remoto', () => {
  it('github-issues · Fork com default definido', async () => {
    const { s } = await onIssues({
      rules: [
        ['gh repo set-default --view', { stdout: 'cli/cli\n' }],
        ['gh repo view cli/cli --json nameWithOwner,hasIssuesEnabled,url', json({ nameWithOwner: 'cli/cli', hasIssuesEnabled: true })],
        [HUB_LIST.replace('acme/app', 'cli/cli'), json([{ number: 1, title: 'Original' }])],
      ],
    })
    assert.match(await s.frame(), /GitHub · cli\/cli[^]*#1 Original/)
  })
  it('github-issues · Subgrupo do GitLab', async () => {
    const { s } = await onIssues({ rules: lab('acme/web/app', [labIssue(4, 'Quatro')]), urls: { origin: 'git@gitlab.com:acme/web/app.git' } })
    assert.match(await s.frame(), /GitLab · acme\/web\/app/)
  })
  it('github-issues · GitLab na nuvem', async () => {
    const { s, cli } = await onIssues({ rules: lab('acme/app', [labIssue(4, 'Quatro')]), urls: { origin: 'git@gitlab.com:acme/app.git' } })
    assert.match(await s.frame(), /GitLab · acme\/app/)
    assert.equal(cli.count('gh ') + cli.count('tea '), 0)
  })
  it('github-issues · Gitea próprio com login no tea', async () => {
    const { s } = await onIssues({
      rules: [glabIn('gitlab.com'), teaIn(['meu', 'https://git.empresa.com']), ...tea('meu', 'acme/app', [teaIssue(5, 'Cinco')])], urls: { origin: 'https://git.empresa.com/acme/app.git' },
    })
    const frame = await s.frame()
    assert.match(frame, /Gitea · acme\/app/)
    assert.doesNotMatch(frame, /qual é o tipo/i)
  })
  const ASK = /qual é o tipo de git\.empresa\.com\?/
  it('github-issues · Host em dois CLIs', async () => {
    const { s, cli } = await onIssues({
      rules: [glabIn('git.empresa.com'), teaIn(['meu', 'https://git.empresa.com'])], urls: { origin: 'https://git.empresa.com/acme/app.git' }, ready: ASK,
    })
    assert.match(await s.frame(), /GitLab \(glab\)[^]*Gitea \/ Forgejo \(tea\)/)
    assert.equal(cli.calls().length, 2)
  })
  it('github-issues · Login em outro host', async () => {
    const { s } = await onIssues({ rules: [glabIn('gitlab.com'), teaIn()], urls: { origin: 'https://git.empresa.com/acme/app.git' }, ready: ASK })
    assert.match(await s.frame(), ASK)
  })
  it('github-issues · Primeira vez num host próprio', async () => {
    const saved = {}
    const rules = [glabIn(), teaIn(['acme', 'https://code.acme.dev']), ...tea('acme', 'x/y', [teaIssue(5, 'Cinco')])]
    const urls = { origin: 'https://code.acme.dev/x/y.git' }
    const { s, cli, dir } = await onIssues({ rules: [glabIn('code.acme.dev'), rules[1]!], urls, ready: /qual é o tipo de code\.acme\.dev\?/, saved })
    cli.answer(rules)
    await s.goTo(/Gitea \//)
    await s.key('l')
    await s.until(/Gitea · x\/y em code\.acme\.dev[^]*#5 Cinco/)
    assert.deepEqual((saved as { forge: object }).forge, { projects: { [dir]: { hosts: { 'code.acme.dev': 'gitea' } } } })
  })
  it('a escolha guardada vale na sessão seguinte, e p a troca', async () => {
    const urls = { origin: 'https://code.acme.dev/x/y.git' }
    const saved: Record<string, unknown> = {}
    const { s, cli } = await onIssues({
      rules: [glabIn('code.acme.dev'), teaIn(['acme', 'https://code.acme.dev']), ...tea('acme', 'x/y', [teaIssue(5, 'Cinco')]), ...lab('x/y', [labIssue(6, 'Seis')], 'code.acme.dev')], urls, saved,
      prepare: [dir => void (saved.forge = { projects: { [dir]: { hosts: { 'code.acme.dev': 'gitea' } } } })],
    })
    assert.match(await s.frame(), /#5 Cinco/)
    assert.ok(cli.calls().length > 0)
    await s.key('p')
    await s.until(/Qual é o tipo de code\.acme\.dev\?/)
    await s.goTo(/GitLab/)
    await s.key('l')
    await s.until(/GitLab · x\/y[^]*#6 Seis/)
  })
  it('github-issues · Escolha errada', async () => {
    const saved: Record<string, unknown> = {}
    const { s } = await onIssues({
      rules: [['glab repo view -R code.acme.dev/x/y -F json', answerOf('gitlab-repo-view-missing')]], urls: { origin: 'https://code.acme.dev/x/y.git' }, saved, ready: /glab: /,
      prepare: [dir => void (saved.forge = { projects: { [dir]: { hosts: { 'code.acme.dev': 'gitlab' } } } })],
    })
    const frame = await s.frame()
    assert.match(frame, /glab: 404 Not Found/)
    assert.match(frame, /p troca o tipo do\s+host/)
  })
  it('github-issues · Espelho no GitHub', async () => {
    const saved = {}
    const urls = { origin: 'https://git.empresa.com/acme/app.git', github: 'https://github.com/acme/app.git' }
    const { s, dir } = await onIssues({
      rules: [glabIn(), teaIn(['meu', 'https://git.empresa.com']), ...tea('meu', 'acme/app', [teaIssue(5, 'Cinco')]), ...hub(issue(3, { title: 'No GitHub' }))], urls, saved,
    })
    assert.match(await s.frame(), /remoto origin · t troca/)
    await s.key('t')
    await s.until(/De qual remoto vêm as issues\?/)
    await s.goTo(/github/)
    await s.key('l')
    assert.match(await s.until(/#3 No GitHub/), /GitHub · acme\/app[^]*remoto github/)
    assert.deepEqual((saved as { forge: object }).forge, { projects: { [dir]: { remote: 'github' } } })
  })
  it('github-issues · Remoto escolhido removido', async () => {
    const saved: Record<string, unknown> = {}
    const { s, dir } = await onIssues({
      rules: hub(issue(3)), urls: { origin: 'https://github.com/acme/app.git', github: 'https://github.com/acme/app.git' }, saved,
      prepare: [made => void (saved.forge = { projects: { [made]: { remote: 'github' } } })],
    })
    assert.match(await s.frame(), /remoto github/)
    git(dir, 'remote', 'remove', 'github')
    await s.key('r')
    assert.match(await s.until(/não existe mais/), /o remoto github não existe mais: usando\s+origin/)
    assert.match(await s.frame(), /#3 /)
  })
  it('github-issues · Remoto fora do GitHub', async () => {
    const { s } = await onIssues({
      rules: [glabIn('git.empresa.com'), teaIn(), ...lab('acme/app', [labIssue(4, 'Quatro')], 'git.empresa.com')], urls: { servidor: 'https://git.empresa.com/acme/app.git' },
    })
    assert.match(await s.frame(), /GitLab · acme\/app em git\.empresa\.com[^]*#4 Quatro/)
  })
  it('github-issues · Operação sem suporte', async () => {
    const { s, cli } = await onIssues({
      rules: [glabIn(), teaIn(['meu', 'https://git.empresa.com']), ['tea api -l meu -i /repos/acme/app', answerOf('sintetico-tea-sem-api')]], urls: { origin: 'https://git.empresa.com/acme/app.git' }, ready: /tea api/,
    })
    const frame = (await s.frame()).replace(/\s+/g, ' ')
    assert.match(frame, /o tea instalado não tem `tea api`.*atualize o tea/)
    assert.equal(cli.count('tea labels') + cli.count('tea issues'), 0)
  })
  it('github-issues · Sem busca não cria em lote', async () => {
    const { s, cli } = await onIssues({
      rules: [glabIn(), teaIn(['meu', 'https://git.empresa.com']), ['tea api -l meu -i /repos/acme/app', answerOf('sintetico-tea-sem-api')]], urls: { origin: 'https://git.empresa.com/acme/app.git' }, ready: /tea api/,
    })
    assert.match((await s.frame()).replace(/\s+/g, ' '), /não lista issues nem confere duplicatas/)
    await s.key('a')
    await s.until(() => s.toasts.some(one => /tea api/.test(one)))
    assert.doesNotMatch(await s.frame(), /Enter confirma/)
    assert.equal(cli.count('tea issues create'), 0)
  })
})

describe('github-issues: sem acesso', () => {
  it('github-issues · gh sem login', async () => {
    const { s } = await onIssues({
      rules: [['gh repo set-default --view', { exitCode: 4, stderr: 'please run:  gh auth login' }], [HUB[1]![0], { exitCode: 4, stderr: 'To get started with GitHub CLI, please run:  gh auth login\n' }]],
      ready: /gh sem login/, prepare: [withChanges({ 'add-export': FULL })],
    })
    assert.match(await s.frame(), /gh auth login/)
    await s.key(']')
    await s.until(/add-export/)
    await s.key(']')
    await s.until(/Artefatos/)
  })
  it('github-issues · gh não instalado', async () => {
    const { s } = await onIssues({ rules: [], missing: ['gh'], ready: /`gh` não encontrado/ })
    assert.match(await s.frame(), /instale o GitHub CLI/)
  })
  it('github-issues · glab não instalado', async () => {
    const { s } = await onIssues({ rules: [], missing: ['glab'], urls: { origin: 'https://gitlab.com/acme/app.git' }, ready: /`glab` não encontrado/ })
    assert.match(await s.frame(), /instale o GitLab CLI/)
  })
  it('github-issues · tea sem login no host', async () => {
    const saved: Record<string, unknown> = {}
    const { s } = await onIssues({
      rules: [glabIn(), teaIn(['outro', 'https://code.acme.dev']), ['tea --version', answerOf('gitea-version')]], urls: { origin: 'https://git.empresa.com/acme/app.git' }, saved, ready: /tea sem login em git\.empresa\.com/, width: 100, terminal: 220,
      prepare: [dir => void (saved.forge = { projects: { [dir]: { hosts: { 'git.empresa.com': 'gitea' } } } })],
    })
    assert.match(await s.frame(), /tea login add --url https:\/\/git\.empresa\.com/)
  })
  it('github-issues · Falha de rede', async () => {
    const { s, cli } = await onIssues({ rules: hub(issue(3)) })
    cli.answer([...HUB, [HUB_LIST, { exitCode: 1, stderr: 'error connecting to api.github.com\ncheck your internet connection\n' }]])
    await s.key('r')
    const frame = await s.until(/error connecting/)
    assert.match(frame, /gh: error connecting to api\.github\.com[^]*r tentar de novo[^]*#3 Issue 3/)
    assert.doesNotMatch(frame, /check your internet/)
  })
  it('sem lista anterior, a falha aparece sozinha', async () => {
    const { s } = await onIssues({ rules: [HUB[0]!, [HUB[1]![0], { exitCode: 1, stderr: 'error connecting to api.github.com\n' }]], ready: /error connecting/ })
    assert.match(await s.frame(), /r tentar de novo/)
    assert.doesNotMatch(await s.frame(), /nenhuma issue/)
  })
  it('github-issues · Issues desativadas', async () => {
    const { s } = await onIssues({
      rules: [HUB[0]!, [HUB[1]![0], json({ nameWithOwner: 'acme/app', hasIssuesEnabled: false })]], ready: /o repositório acme\/app não usa issues/,
    })
    await s.key('a')
    await s.until(() => s.toasts.some(one => /não usa issues/.test(one)))
    assert.doesNotMatch(await s.frame(), /Enter confirma/)
  })
  it('a pasta sem remoto, e as issues de um projeto sem OpenSpec', async () => {
    const { s } = await onIssues({ rules: [], urls: {}, ready: /sem remoto para as issues/ })
    assert.match(await s.frame(), /esta pasta não tem remoto/)
    const other = await onIssues({ rules: hub(issue(3)) })
    assert.match(await other.s.frame(), /#3 Issue 3/)
    await other.s.key('h')
    await other.s.until(/openspec init/)
  })
  it('sem a sub-aba à mostra, nenhum CLI roda', async () => {
    const cli = clis([])
    const { s } = await docked({ prepare: dir => (remotes()(dir), withChanges({ 'add-export': FULL })(dir)) })
    await s.key('4')
    await s.until(/add-export/)
    await s.key('r')
    await s.pause(300)
    assert.deepEqual(cli.calls(), [])
  })
})
