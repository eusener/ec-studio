// Cenários de studio-distribution: comandos, instalador, versões e dados guardados.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'

import { boot, docked, later } from '../base.ts'
import { dirs } from '../harness.tsx'

/** Um repositório de mentira com as skills dadas, e um HOME vazio. */
const place = (skills = ['ec-studio-review', 'ec-studio-intent'], agents = ['ec-studio-goldfish.md']) => {
  const top = realpathSync(mkdtempSync(join(tmpdir(), 'ec-install-')))
  later(() => rmSync(top, { recursive: true, force: true }))
  const repo = join(top, 'ec-studio')
  const home = join(top, 'home')
  const config = join(home, '.config/opencode')
  for (const skill of skills) mkdirSync(join(repo, 'skills', skill), { recursive: true })
  mkdirSync(join(repo, 'agents'), { recursive: true })
  for (const agent of agents) writeFileSync(join(repo, 'agents', agent), '')
  for (const dir of ['scripts']) mkdirSync(join(repo, dir))
  cpSync('scripts/install.sh', join(repo, 'scripts/install.sh'))
  for (const dir of ['plugins', 'skills', 'agents']) mkdirSync(join(config, dir), { recursive: true })
  const run = (...args: string[]) => {
    const made = spawnSync('bash', [join(repo, 'scripts/install.sh'), ...args], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: home } })
    assert.equal(made.status, 0, made.stderr)

    return made
  }

  return { top, repo, config, run }
}
const linksOf = (dir: string) =>
  Object.fromEntries((readdirSync(dir, { recursive: true }) as string[]).filter(name => lstatSync(join(dir, name)).isSymbolicLink()).sort().map(name => [name, readlinkSync(join(dir, name))]))

describe('studio-distribution', () => {
  it('studio-distribution · Abrir pelo comando', async () => {
    const { s } = await boot({ saved: { prefs: { tab: 'project' } } })
    await s.slash('ec-studio')
    await s.until(/Linguagens/)
    await s.slash('ec-studio')
    assert.equal(s.panel(), undefined)
    for (const name of ['ec-workbench', 'ec-wb']) {
      await s.slash(name)
      assert.equal(s.full(), true)
      await s.slash(name)
      assert.equal(s.full() && s.panel() !== undefined && s.terminal() >= 108, false)
    }
  })
  it('liga o plugin, as skills e os agentes numa instalação nova', () => {
    const { repo, config, run } = place()
    // Um arquivo ao lado das skills não é uma.
    writeFileSync(join(repo, 'skills/ORIGEM.md'), '')
    run()
    assert.deepEqual(linksOf(config), {
      'agents/ec-studio-goldfish.md': join(repo, 'agents/ec-studio-goldfish.md'),
      'plugins/ec-studio': repo,
      'skills/ec-studio-intent': join(repo, 'skills/ec-studio-intent'),
      'skills/ec-studio-review': join(repo, 'skills/ec-studio-review'),
    })
  })
  it('studio-distribution · Segunda execução', () => {
    const { config, run } = place()
    run()
    const before = linksOf(config)
    assert.match(run().stdout, /tudo já está ligado/)
    assert.deepEqual(linksOf(config), before)
  })
  it('studio-distribution · Skill própria no lugar', () => {
    const { config, run } = place(['ec-studio-review'])
    const own = join(config, 'skills/ec-studio-review')
    mkdirSync(own)
    writeFileSync(join(own, 'SKILL.md'), 'minha')
    assert.match(run().stderr, /ec-studio-review já existe e não é um link/)
    assert.equal(readFileSync(join(own, 'SKILL.md'), 'utf8'), 'minha')
  })
  it('studio-distribution · Repositório movido', () => {
    const { top, repo, config, run } = place()
    symlinkSync(join(top, 'claude-mods/opencode/ec-studio'), join(config, 'plugins/ec-studio'))
    symlinkSync(join(top, 'claude-mods/opencode/ec-studio/skills/ec-studio-review'), join(config, 'skills/ec-studio-review'))
    const { stdout } = run()
    assert.match(stdout, /trocado: .*plugins\/ec-studio -> /)
    assert.equal(readlinkSync(join(config, 'plugins/ec-studio')), repo)
    assert.equal(readlinkSync(join(config, 'skills/ec-studio-review')), join(repo, 'skills/ec-studio-review'))
  })
  it('studio-distribution · Link de outra origem', () => {
    const { top, config, run } = place(['ec-studio-review'])
    const other = join(top, 'outro/ec-spec-review')
    mkdirSync(other, { recursive: true })
    symlinkSync(other, join(config, 'skills/ec-spec-review'))
    assert.match(run().stderr, /de outro projeto/)
    assert.equal(readlinkSync(join(config, 'skills/ec-spec-review')), other)
  })
  it('remove um nome antigo deste projeto quando a substituta existe', () => {
    const { top, config, run } = place(['ec-studio-review'], ['ec-studio-goldfish.md'])
    symlinkSync(join(top, 'velho/ec-studio/skills/ec-spec-review'), join(config, 'skills/ec-spec-review'))
    symlinkSync(join(top, 'velho/ec-studio/agents/ec-spec-goldfish.md'), join(config, 'agents/ec-spec-goldfish.md'))
    const { stdout } = run()
    assert.match(stdout, /removido: .*ec-spec-review/)
    assert.match(stdout, /removido: .*ec-spec-goldfish/)
    assert.equal(linksOf(config)['skills/ec-spec-review'], undefined)
  })
  it('studio-distribution · Skill ainda sem substituta', () => {
    const { repo, config, run } = place(['ec-spec-review'])
    symlinkSync('/nada/ec-studio/skills/ec-spec-review', join(config, 'skills/ec-spec-review'))
    run()
    assert.equal(readlinkSync(join(config, 'skills/ec-spec-review')), join(repo, 'skills/ec-spec-review'))
  })
  it('studio-distribution · Instalação num projeto', () => {
    const { top, repo, config, run } = place()
    mkdirSync(join(top, 'app'))
    run('--project', join(top, 'app'))
    assert.equal(readlinkSync(join(top, 'app/.opencode/plugins/ec-studio')), repo)
    assert.deepEqual(linksOf(config), {})
  })
  it('só remove os plugins antigos com --replace-legacy, e nunca uma pasta real', () => {
    const { config, run } = place()
    symlinkSync('/nada/ec-ide', join(config, 'plugins/ec-ide'))
    mkdirSync(join(config, 'plugins/ec-spec'))
    assert.match(run().stderr, /--replace-legacy/)
    assert.ok('plugins/ec-ide' in linksOf(config))
    run('--replace-legacy')
    assert.ok(!('plugins/ec-ide' in linksOf(config)))
    assert.ok(existsSync(join(config, 'plugins/ec-spec')))
  })
  it('studio-distribution · Sem painel nativo', async () => {
    const saved = {}
    const { s } = await boot({ noPanel: true, saved })
    await s.key('<leader>j')
    await s.until(/CODE/)
    assert.equal(s.route().type, 'plugin')
    const told = () => s.toasts.filter(one => /não dá painel lateral/.test(one)).length
    assert.equal(told(), 1)
    await s.key('3')
    await s.until(/Em stage/)
    await s.key('q')
    await s.key('<leader>j')
    assert.equal(told(), 1)
  })
  it('studio-distribution · Primeira abertura da versão nova', async () => {
    const saved = {}
    const { s } = await docked({ saved })
    assert.equal(s.toasts.filter(one => one.includes('se abre com ^x j') && one.includes('Workbench é .')).length, 1)
    const again = await docked({ saved })
    assert.deepEqual(again.s.toasts, [])
  })
  it('studio-distribution · Os dois instalados', async () => {
    const saved: Record<string, any> = {}
    const { s, dir } = await docked({ saved })
    await s.key('3')
    await s.until(/Em stage/)
    assert.equal(saved.prefs.tab, 'git')
    // Nada além do armazenamento do plugin e da pasta passageira dele.
    assert.deepEqual(readdirSync(dirs.runtime), ['opencode-ec-studio'])
    assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' }), '')
    const source = (readdirSync('src', { recursive: true }) as string[]).filter(name => /\.tsx?$/.test(name)).map(name => readFileSync(join('src', name), 'utf8')).join('\n')
    assert.doesNotMatch(source, /\.claude|claude-code|ec-ide/i)
  })
  it('o verificador de cenários lista o que não tem teste, com saída 1', () => {
    const top = mkdtempSync(join(tmpdir(), 'ec-check-'))
    later(() => rmSync(top, { recursive: true, force: true }))
    mkdirSync(join(top, 'openspec/changes/x/specs/git'), { recursive: true })
    mkdirSync(join(top, 'tests'))
    writeFileSync(join(top, 'openspec/changes/x/specs/git/spec.md'), '## ADDED Requirements\n#### Scenario: Um\n#### Scenario: Um e meio\n#### Scenario: Dois\n')
    writeFileSync(join(top, 'tests/a.test.ts'), "it('git · Um e meio', () => {})\n")
    const run = () => spawnSync('node', ['scripts/check-scenarios.mjs', 'x'], { encoding: 'utf8', env: { ...process.env, EC_STUDIO_ROOT: top } })
    const first = run()
    assert.equal(first.status, 1)
    assert.match(first.stdout, /sem teste: git · Um\n/)
    assert.match(first.stdout, /sem teste: git · Dois\n/)
    assert.doesNotMatch(first.stdout, /Um e meio/)
    mkdirSync(join(top, 'docs'))
    writeFileSync(join(top, 'docs/roteiro-manual.md'), '| git · Um | faz |\n| git · Dois | faz |\n')
    assert.equal(run().status, 0)
  })
})
