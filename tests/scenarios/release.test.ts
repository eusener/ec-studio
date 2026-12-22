// Cenários de studio-distribution: publicar, retomar, a página de release e atualizar. Cada teste tem um
// origin local, alcançado por um ssh de mentira, e CLIs de provedor que só anotam o que receberam.
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { appendFileSync, chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, describe, it } from 'node:test'

// Também isola o git de quem roda os testes.
import '../git-repo.ts'

const root = realpathSync(mkdtempSync(join(tmpdir(), 'ec-release-')))
after(() => rmSync(root, { recursive: true, force: true }))
let count = 0

const PACKAGE = {
  name: 'ec-studio', version: '2.0.0',
  scripts: { check: 'test -z "$FALHA_CHECK"', test: 'test -z "$FALHA_TESTE" || { echo "✖ quebrou aqui"; exit 1; }' },
}
const program = (path: string, body: string) => {
  writeFileSync(path, `#!/usr/bin/env bash\n${body}\n`)
  chmodSync(path, 0o755)
}
type Ran = { code: number; out: string; err: string; last: string }

/** Um repositório publicado na 2.0.0, com um commit novo por enviar, e um origin em `<host>:acme/app.git`. */
const place = ({ host = 'github.com', without = [] as string[] } = {}) => {
  const top = join(root, String(++count))
  const origin = join(top, 'origin.git')
  const repo = join(top, 'ec-studio')
  const bin = join(top, 'bin')
  const home = join(top, 'home')
  const calls = join(top, 'calls')
  for (const dir of [bin, home, join(repo, 'docs')]) mkdirSync(dir, { recursive: true })
  program(join(top, 'ssh'), `[ -z "$SEM_REDE" ] || { echo "ssh: Could not resolve hostname" >&2; exit 255; }\nfor cmd; do :; done\neval "\${cmd%% *} '${origin}'"`)
  for (const cli of ['gh', 'glab', 'tea'].filter(one => !without.includes(one))) {
    program(join(bin, cli), `printf '%s\\n' "$(printf '%q ' ${cli} "$@")" >> "${calls}"
case "$*" in
  "auth status"*) for h in $GLAB_HOSTS; do echo "  ✓ Logged in to $h as pessoa (keyring)" >&2; done ;;
  "login list -o json") if [ -n "$TEA_URL" ]; then echo "[{\\"name\\":\\"empresa\\",\\"url\\":\\"$TEA_URL\\"}]"; else echo "[]"; fi ;;
  "release view"*) [ -n "$JA_EXISTE" ] ;;
  api*releases/tags*) if [ -n "$JA_EXISTE" ]; then echo "HTTP/1.1 200 OK" >&2; else echo "HTTP/1.1 404 Not Found" >&2; fi ;;
  *create*) [ -z "$FALHA_PAGINA" ] || { echo "HTTP 403: sem permissão" >&2; exit 1; } ;;
esac`)
  }
  const env = {
    HOME: home, PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin`, GIT_SSH_COMMAND: join(top, 'ssh'), GIT_CONFIG_NOSYSTEM: '1', LC_ALL: 'C.UTF-8',
    GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@exemplo.invalid', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@exemplo.invalid',
  }
  const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  const commit = (subject: string, file = 'a.txt') => {
    appendFileSync(join(repo, file), `${subject}\n`)
    git('add', '-A')
    git('commit', '-qm', subject)
  }
  /** `input` vai depois de a saída mostrar `when`; sem `when`, logo de início. */
  const run = (cwd: string, argv: string[], more: Record<string, string> = {}, input?: string, when?: RegExp) =>
    new Promise<Ran>(done => {
      const child = execFile(argv[0]!, argv.slice(1), { cwd, env: { ...env, ...more }, encoding: 'utf8', timeout: 60_000 }, (error, out, err) =>
        done({ code: error === null ? 0 : Number(error.code), out, err, last: out.trimEnd().split('\n').at(-1) ?? '' }))
      if (when === undefined) child.stdin?.end(input ?? '')
      let seen = ''
      child.stdout?.on('data', (some: string) => {
        seen += some
        if (when?.test(seen) === true && !child.stdin?.writableEnded) child.stdin?.end(input)
      })
    })

  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin])
  git('init', '-q', '-b', 'main')
  cpSync('scripts', join(repo, 'scripts'), { recursive: true })
  writeFileSync(join(repo, 'package.json'), `${JSON.stringify(PACKAGE, null, 2)}\n`)
  writeFileSync(join(repo, 'package-lock.json'), `${JSON.stringify({ name: 'ec-studio', version: '2.0.0', packages: { '': { version: '2.0.0' }, 'node_modules/x': { version: '2.0.0' } } }, null, 2)}\n`)
  writeFileSync(join(repo, 'docs/index.html'), '<span>v2.0.0</span>\n')
  commit('feat: primeira')
  git('tag', 'ec-studio-v2.0.0')
  git('remote', 'add', 'origin', `git@${host}:acme/app.git`)
  git('push', '-qu', 'origin', 'main', 'ec-studio-v2.0.0')
  commit('fix: segunda')
  /** Tudo o que uma recusa não pode mudar. */
  const state = () => ({
    head: git('rev-parse', 'HEAD'), tags: git('tag'), status: git('status', '--porcelain'), version: JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8')).version as string,
    origin: execFileSync('git', ['-C', origin, 'for-each-ref'], { encoding: 'utf8' }),
  })

  return {
    top, origin, repo, home, env, git, commit, state, run,
    release: (args: string[] = ['--yes'], more?: Record<string, string>) => run(repo, ['scripts/release.sh', ...args], more),
    /** Um clone em outra máquina. */
    clone: () => {
      execFileSync('git', ['clone', '-q', `git@${host}:acme/app.git`, join(top, 'outra')], { env, stdio: 'ignore' })

      return join(top, 'outra')
    },
    pages: () => (existsSync(calls) ? readFileSync(calls, 'utf8').split('\n').filter(line => /releases? create/.test(line)) : []),
    onOrigin: (ref: string) => execFileSync('git', ['-C', origin, 'rev-parse', '--quiet', '--verify', ref], { encoding: 'utf8' }).trim(),
  }
}
type Place = ReturnType<typeof place>
/** Recusou, dizendo por quê, sem mudar nada aqui nem no origin. */
const refuses = async (at: Place, why: RegExp, args?: string[], more?: Record<string, string>) => {
  const before = at.state()
  const ran = await at.release(args, more)
  assert.notEqual(ran.code, 0)
  assert.match(ran.err, why)
  assert.deepEqual(at.state(), before)
  assert.deepEqual(at.pages(), [])

  return ran
}

describe('publicação', { concurrency: 3 }, () => {
  it('sobe a versão, envia o branch e a tag, e cria a página com os commits', async () => {
    const at = place()
    const ran = await at.release(['minor', '--yes'])
    assert.equal(ran.code, 0, ran.err)
    assert.match(ran.out, /Publicar a 2\.1\.0 \(hoje: 2\.0\.0\)\norigin: git@github\.com:acme\/app\.git\ncommits desde ec-studio-v2\.0\.0:\n {2}- fix: segunda\n/)
    assert.equal(ran.last, 'página: criada')
    assert.equal(at.onOrigin('refs/heads/main'), at.git('rev-parse', 'HEAD'))
    assert.equal(at.onOrigin('refs/tags/ec-studio-v2.1.0'), at.git('rev-parse', 'HEAD'))
    assert.equal(at.git('log', '-1', '--format=%B'), 'chore: versão 2.1.0')
    assert.equal(at.git('show', '--name-only', '--format=', 'HEAD'), 'docs/index.html\npackage-lock.json\npackage.json')
    const lock = JSON.parse(readFileSync(join(at.repo, 'package-lock.json'), 'utf8'))
    assert.deepEqual([lock.version, lock.packages[''].version, lock.packages['node_modules/x'].version], ['2.1.0', '2.1.0', '2.0.0'])
    assert.match(readFileSync(join(at.repo, 'docs/index.html'), 'utf8'), /v2\.1\.0/)
    assert.equal(at.git('status', '--porcelain'), '')
    assert.equal(at.pages().length, 1)
    assert.ok(at.pages()[0]?.startsWith(`gh release create ec-studio-v2.1.0 -R acme/app --verify-tag --title ec-studio\\ v2.1.0 --notes $'- chore: vers`), at.pages()[0])
    // Rodar de novo, sem nada novo, não sobe outra.
    const again = await at.release()
    assert.match(again.err, /nada a publicar: este commit já é a ec-studio-v2\.1\.0/)
  })
  it('studio-distribution · Teste falhando', async () => {
    const at = place()
    const ran = await refuses(at, /npm run test falhou/, ['--yes'], { FALHA_TESTE: '1' })
    assert.match(ran.err, /quebrou aqui/)
    await refuses(at, /npm run check falhou/, ['--yes'], { FALHA_CHECK: '1' })
  })
  it('studio-distribution · Fora do main', async () => {
    const at = place()
    at.git('switch', '-qc', 'feat/x')
    await refuses(at, /a partir do branch main \(este é o feat\/x\)/)
  })
  it('studio-distribution · Árvore com mudanças alheias', async () => {
    const at = place()
    writeFileSync(join(at.repo, '.gitignore'), 'ignorado\n')
    at.git('add', '-A')
    at.git('commit', '-qm', 'chore: ignora')
    writeFileSync(join(at.repo, 'ignorado'), '')
    assert.equal((await at.release(['--dry-run'])).code, 0)
    appendFileSync(join(at.repo, 'a.txt'), 'x')
    writeFileSync(join(at.repo, 'solto'), '')
    const ran = await refuses(at, /há mudanças fora de um commit/)
    assert.match(ran.err, / M a\.txt\n\?\? solto/)
  })
  it('studio-distribution · Base desatualizada', async () => {
    const at = place()
    const other = at.clone()
    execFileSync('git', ['-C', other, 'commit', '-q', '--allow-empty', '-m', 'fix: de outra pessoa'], { env: at.env })
    execFileSync('git', ['-C', other, 'push', '-q'], { env: at.env, stdio: 'ignore' })
    await refuses(at, /divergiram\n.*scripts\/update\.sh/)
    at.git('reset', '-q', '--hard', 'HEAD~1')
    await refuses(at, /atrás do origin\/main/)
  })
  it('studio-distribution · Tag existente', async () => {
    const at = place()
    const other = at.clone()
    execFileSync('git', ['-C', other, 'tag', 'ec-studio-v2.0.1'])
    execFileSync('git', ['-C', other, 'push', '-q', 'origin', 'ec-studio-v2.0.1'], { env: at.env, stdio: 'ignore' })
    at.git('fetch', '-q', '--tags')
    await refuses(at, /a tag ec-studio-v2\.0\.1 já existe/)
    const local = place()
    local.git('tag', 'ec-studio-v2.0.1', 'HEAD~1')
    await refuses(local, /a tag ec-studio-v2\.0\.1 só existe nesta máquina/)
  })
  it('sem rede, para sem mudar nada', async () => {
    await refuses(place(), /não consegui ler o origin: ssh: Could not resolve hostname/, ['--yes'], { SEM_REDE: '1' })
  })
  it('sem terminal, exige --yes', async () => {
    await refuses(place(), /só com --yes/, [])
  })
  it('num terminal, pergunta e só publica com sim', async () => {
    const at = place()
    const before = at.state()
    const no = await at.run(at.repo, ['script', '-qec', 'scripts/release.sh', '/dev/null'], {}, 'n\n', /\[s\/N\]/)
    assert.match(no.out, /Publicar a 2\.0\.1\? \[s\/N\]/)
    assert.match(no.out, /não publicado/)
    assert.deepEqual(at.state(), before)
    const yes = await at.run(at.repo, ['script', '-qec', 'scripts/release.sh', '/dev/null'], {}, 's\n', /\[s\/N\]/)
    assert.match(yes.out, /página: criada/)
    assert.ok(at.onOrigin('refs/tags/ec-studio-v2.0.1'))
  })
  it('studio-distribution · Simulação', async () => {
    const at = place()
    const before = at.state()
    const ran = await at.release(['minor', '--dry-run'])
    assert.equal(ran.code, 0, ran.err)
    assert.match(ran.out, /rodando os testes[^]*Publicar a 2\.1\.0[^]*fix: segunda[^]*nada foi alterado/)
    assert.deepEqual(at.state(), before)
    assert.deepEqual(at.pages(), [])
    await refuses(at, /npm run test falhou/, ['--dry-run'], { FALHA_TESTE: '1' })
  })
  it('um commit recusado por um hook não deixa a versão mudada', async () => {
    const at = place()
    program(join(at.repo, '.git/hooks/pre-commit'), 'exit 1')
    await refuses(at, /o commit da versão falhou: nada mudou/)
  })
  it('não mostra a senha de uma URL', async () => {
    const at = place()
    at.git('config', 'url.git@github.com:.insteadOf', 'nunca')
    at.git('remote', 'set-url', 'origin', 'ssh://pessoa:segredo@github.com/acme/app.git')
    const ran = await at.release(['--dry-run'])
    assert.match(ran.out, /origin: ssh:\/\/github\.com\/acme\/app\.git/)
    assert.doesNotMatch(ran.out + ran.err, /segredo/)
  })
  it('avisa os módulos desatualizados do manual, sem impedir', async () => {
    const at = place()
    cpSync('skills/ec-studio-manual-tecnico', join(at.repo, 'skills/ec-studio-manual-tecnico'), { recursive: true })
    mkdirSync(join(at.repo, 'manual_tecnico/dados'), { recursive: true })
    const modulo = { num: '01', titulo: 'Base', arquivo: '01-base.html', analisado: { app: at.git('rev-parse', 'HEAD~1'), data: '2026-12-01' }, escopo: { app: ['a.txt'] } }
    writeFileSync(join(at.repo, 'manual_tecnico/dados/modulos.json'), JSON.stringify({ modulos: [modulo] }))
    writeFileSync(join(at.repo, 'manual_tecnico/dados/config.json'), JSON.stringify({ limiar: 1 }))
    at.git('add', '-A')
    at.git('commit', '-qm', 'docs: manual')
    const ran = await at.release(['--dry-run'])
    assert.equal(ran.code, 0, ran.err)
    assert.match(ran.out, /manual técnico:\n {2}⚠ 01 Base: desatualizado \(1 arquivos mudaram\)\n/)
  })
})

describe('retomada', { concurrency: 3 }, () => {
  const failed = async () => {
    const at = place()
    program(join(at.origin, 'hooks/pre-receive'), 'exit 1')
    const ran = await at.release(['minor', '--yes'])
    assert.notEqual(ran.code, 0)
    assert.match(ran.err, /o envio falhou: a 2\.1\.0 está só nesta máquina/)
    // Nem o branch nem a tag passaram.
    assert.throws(() => at.onOrigin('refs/tags/ec-studio-v2.1.0'))
    assert.equal(at.onOrigin('refs/heads/main'), at.git('rev-parse', 'HEAD~2'))
    rmSync(join(at.origin, 'hooks/pre-receive'))

    return at
  }
  it('studio-distribution · Envio falhou', async () => {
    const at = await failed()
    const head = at.git('rev-parse', 'HEAD')
    await refuses(at, /npm run test falhou/, ['--yes'], { FALHA_TESTE: '1' })
    const ran = await at.release()
    assert.equal(ran.code, 0, ran.err)
    assert.match(ran.out, /Enviar a 2\.1\.0, que ficou só nesta máquina/)
    assert.equal(ran.last, 'página: criada')
    assert.equal(at.onOrigin('refs/tags/ec-studio-v2.1.0'), head)
    assert.equal(at.onOrigin('refs/heads/main'), head)
    assert.equal(at.git('tag'), 'ec-studio-v2.0.0\nec-studio-v2.1.0')
    assert.match(at.pages()[0] ?? '', /fix: segunda/)
  })
  it('studio-distribution · Commits depois da tag não enviada', async () => {
    const at = await failed()
    at.commit('fix: terceira')
    const ran = await refuses(at, /a tag ec-studio-v2\.1\.0 só existe nesta máquina/)
    assert.match(ran.err, /git tag -d ec-studio-v2\.1\.0/)
    // O comando sugerido envia a versão inteira.
    const how = /git push --atomic .*/.exec(ran.err)?.[0] ?? ''
    execFileSync('bash', ['-c', how], { cwd: at.repo, env: at.env, stdio: 'ignore' })
    assert.equal(at.onOrigin('refs/heads/main'), at.git('rev-parse', 'HEAD~1'))
    assert.equal((await at.release()).code, 0)
    assert.ok(at.onOrigin('refs/tags/ec-studio-v2.1.1'))
  })
})

describe('página de release', { concurrency: 3 }, () => {
  const page = (at: Place, more: Record<string, string> = {}) => at.run(at.repo, ['scripts/forge-release.sh', 'ec-studio-v2.0.1', 'ec-studio-v2.0.0'], more)
  const tagged = (options?: Parameters<typeof place>[0]) => {
    const at = place(options)
    at.git('tag', 'ec-studio-v2.0.1')

    return at
  }
  it('GitLab, num projeto dentro de um grupo', async () => {
    const at = tagged()
    at.git('remote', 'set-url', 'origin', 'git@gitlab.com:acme/web/app.git')
    assert.equal((await page(at)).last, 'página: criada')
    assert.deepEqual(at.pages(), ['glab release create ec-studio-v2.0.1 -R gitlab.com/acme/web/app --name ec-studio\\ v2.0.1 --notes -\\ fix:\\ segunda --no-update '])
  })
  it('Gitea com login no tea, também numa subpasta', async () => {
    const at = tagged()
    at.git('remote', 'set-url', 'origin', 'https://git.empresa.com/git/acme/app.git')
    assert.equal((await page(at, { TEA_URL: 'https://git.empresa.com/git' })).last, 'página: criada')
    assert.deepEqual(at.pages(), ['tea releases create --login empresa --repo acme/app --tag ec-studio-v2.0.1 --title ec-studio\\ v2.0.1 --note -\\ fix:\\ segunda '])
  })
  it('um host próprio: EC_FORGE decide quando os logins não bastam', async () => {
    const at = tagged({ host: 'git.empresa.com' })
    const both = { TEA_URL: 'https://git.empresa.com', GLAB_HOSTS: 'git.empresa.com' }
    const ran = await page(at, both)
    assert.deepEqual([ran.code, ran.last], [0, 'página: pendente (não sei o tipo de git.empresa.com)'])
    assert.match(ran.err, /EC_FORGE=gitlab scripts\/forge-release\.sh ec-studio-v2\.0\.1 ec-studio-v2\.0\.0/)
    assert.deepEqual(at.pages(), [])
    assert.equal((await page(at, { ...both, EC_FORGE: 'gitlab' })).last, 'página: criada')
    assert.match(at.pages()[0] ?? '', /^glab release create .* -R git\.empresa\.com\/acme\/app /)
  })
  it('recusa o que não é uma tag de versão, sem chamar o provedor', async () => {
    const at = tagged()
    for (const args of [['--ajuda'], ['ec-studio-v9.9.9'], ['ec-studio-v2.0.1', 'main']]) {
      const ran = await at.run(at.repo, ['scripts/forge-release.sh', ...args])
      assert.deepEqual([ran.code, ran.err.trim()], [1, `✘ ${args.at(-1)} não é uma tag ec-studio-v<versão> deste repositório`])
    }
    assert.match((await at.run(at.repo, ['scripts/forge-release.sh', '--help'])).out, /^Cria a página de release/)
    assert.equal(existsSync(join(at.top, 'calls')), false)
  })
  it('release existente e falha do CLI viram aviso', async () => {
    const at = tagged()
    const old = await page(at, { JA_EXISTE: '1' })
    assert.deepEqual([old.code, old.last, at.pages()], [0, 'página: pendente (a release ec-studio-v2.0.1 já existe no github.com)', []])
    const bad = await page(at, { FALHA_PAGINA: '1' })
    assert.deepEqual([bad.code, bad.last], [0, 'página: pendente (o gh falhou: HTTP 403: sem permissão)'])
    assert.match(bad.err, /para criar à mão: gh release create ec-studio-v2\.0\.1 -R acme\/app/)
  })
  it('studio-distribution · Sem o CLI do provedor', async () => {
    const at = place({ host: 'git.empresa.com', without: ['tea'] })
    const ran = await at.release(['--yes'], { EC_FORGE: 'gitea' })
    assert.equal(ran.code, 0, ran.err)
    assert.ok(at.onOrigin('refs/tags/ec-studio-v2.0.1'))
    assert.equal(ran.last, 'página: pendente (falta o tea para o git.empresa.com)')
    assert.match(ran.err, /para criar à mão: instale o tea e rode: EC_FORGE=gitea scripts\/forge-release\.sh ec-studio-v2\.0\.1 ec-studio-v2\.0\.0/)
  })
  it('reconhece o provedor de cada URL como o painel', async () => {
    const at = place()
    const rows = readFileSync('tests/fixtures/forge/hosts.tsv', 'utf8').split('\n').filter(line => line !== '' && !line.startsWith('#')).map(line => line.split('\t'))
    const told = await at.run(at.repo, ['bash', '-c', 'for url; do scripts/forge-release.sh --where "$url"; done', '_', ...rows.map(row => row[0] ?? '')])
    assert.deepEqual(told.out.trimEnd().split('\n'), rows.map(([, ...rest]) => rest.slice(0, 3).join('\t')))
  })
})

describe('atualização', { concurrency: 3 }, () => {
  /** Outra máquina na versão publicada, e uma nova no origin, com uma skill nova. */
  const behind = async () => {
    const at = place()
    const other = at.clone()
    mkdirSync(join(at.repo, 'skills/ec-studio-nova'), { recursive: true })
    writeFileSync(join(at.repo, 'skills/ec-studio-nova/SKILL.md'), 'nova')
    at.git('add', '-A')
    at.git('commit', '-qm', 'feat: skill nova')
    assert.equal((await at.release(['minor', '--yes'])).code, 0)
    const git = (...args: string[]) => execFileSync('git', ['-C', other, ...args], { env: at.env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()

    return { ...at, other, git, update: (more?: Record<string, string>, args: string[] = []) => at.run(at.top, [join(other, 'scripts/update.sh'), ...args], more) }
  }
  const stays = async (at: Awaited<ReturnType<typeof behind>>, why: RegExp, more?: Record<string, string>) => {
    const before = [at.git('rev-parse', 'HEAD'), at.git('status', '--porcelain')]
    const ran = await at.update(more)
    assert.notEqual(ran.code, 0)
    assert.match(ran.err, why)
    assert.deepEqual([at.git('rev-parse', 'HEAD'), at.git('status', '--porcelain')], before)
    assert.equal(existsSync(join(at.home, '.config/opencode')), false)
  }
  it('studio-distribution · Versão nova', async () => {
    const at = await behind()
    const ran = await at.update()
    assert.equal(ran.code, 0, ran.err)
    assert.match(ran.out, /atualizado para a 2\.1\.0\. Reinicie o OpenCode/)
    assert.equal(at.git('rev-parse', 'HEAD'), at.onOrigin('refs/heads/main'))
    assert.ok(lstatSync(join(at.home, '.config/opencode/skills/ec-studio-nova')).isSymbolicLink())
    assert.match((await at.update()).out, /já estava na última versão \(2\.1\.0\)/)
  })
  it('religa num projeto só, com --project', async () => {
    const at = await behind()
    mkdirSync(join(at.top, 'proj'))
    assert.equal((await at.update({}, ['--project', 'proj'])).code, 0)
    assert.ok(existsSync(join(at.top, 'proj/.opencode/skills/ec-studio-nova')))
    assert.equal(existsSync(join(at.home, '.config/opencode')), false)
  })
  it('studio-distribution · Mudanças locais', async () => {
    const at = await behind()
    writeFileSync(join(at.other, 'solto'), '')
    appendFileSync(join(at.other, 'a.txt'), 'x')
    await stays(at, /há mudanças locais, e nada foi atualizado:\n.* M a\.txt/)
    // Um arquivo não rastreado não atrapalha.
    at.git('checkout', 'a.txt')
    assert.equal((await at.update()).code, 0)
  })
  it('histórico divergente', async () => {
    const at = await behind()
    at.git('commit', '-q', '--allow-empty', '-m', 'local')
    await stays(at, /o branch local e o origin\/main divergiram/)
  })
  it('studio-distribution · Sem rede ou sem upstream', async () => {
    const at = await behind()
    await stays(at, /não consegui buscar a versão nova: ssh: Could not resolve hostname/, { SEM_REDE: '1' })
    at.git('switch', '-qc', 'minha')
    await stays(at, /não tem upstream/)
  })
})
