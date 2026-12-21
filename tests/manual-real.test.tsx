// O plugin inteiro com o manual.py de verdade, sobre um manual Python de exemplo e, se houver, sobre uma
// cópia do manual do ec-studio-claude, que nunca é escrito.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, it } from 'node:test'

import { MANUAL_SCRIPT } from '../src/project/manual.ts'
import { boot, docked, later } from './base.ts'
import { commit } from './git-repo.ts'
import { git, put } from './harness.tsx'

const FIXTURE = 'skills/ec-studio-manual-tecnico/tests/fixtures/py'
const REFERENCE = resolve('../ec-studio-claude')
const THEIRS = join(REFERENCE, 'mods/ec-studio/skills/manual-tecnico/scripts/manual.py')
const run = (script: string, dir: string, ...args: string[]) => spawnSync('python3', ['-B', script, ...args, '--raiz', dir], { encoding: 'utf8' })

/** Um repositório com o manual de exemplo já analisado no commit de antes dele. */
const withManual = (dir: string) => {
  cpSync(FIXTURE, dir, { recursive: true })
  const base = git(dir, 'rev-parse', 'HEAD')
  const path = join(dir, 'manual_tecnico/dados/modulos.json')
  writeFileSync(path, readFileSync(path, 'utf8').replaceAll('{{BASE_APP}}', base))
  const summary = join(dir, 'manual_tecnico/dados/resumos/01.txt')
  put(dir, { 'manual_tecnico/dados/resumos/02.txt': readFileSync(summary, 'utf8').replaceAll('01', '02'), 'manual_tecnico/dados/consolidado.html': '<p>Nada ainda.</p>\n' })
  commit(dir, 'manual')
}

describe('o manual com o script de verdade', () => {
  it('mostra os módulos, relê depois de um commit e regenera o índice', async () => {
    const { s, dir } = await docked({ prepare: withManual, height: 90 })
    await s.key('5')
    await s.key(']')
    const shown = await s.until(/01 /)
    assert.match(shown, /0 críticos · 2 alta · /)
    assert.match(shown, /02 Jobs\s+1 alterado/)
    commit(dir, 'mais', { 'src/app/jobs/a.py': '', 'src/app/jobs/fila.py': 'x = 1\n', 'src/app/jobs/b.py': '', 'src/app/jobs/fila2.py': '' })
    await s.key('r')
    await s.until(/02 Jobs\s+\S.*alterad/)
    const index = join(dir, 'manual_tecnico/index.html')
    const before = existsSync(index) ? statSync(index).mtimeMs : 0
    await s.key('i')
    await s.until(/i de novo regenera o índice/)
    assert.equal(existsSync(index) ? statSync(index).mtimeMs : 0, before)
    await s.key('i')
    await s.until(() => s.toasts.some(one => /índice regenerado/.test(one)))
    assert.ok(statSync(index).mtimeMs > before)
    // Um manual feito aqui serve ao script do outro lado.
    if (existsSync(THEIRS)) {
      const ours = run(MANUAL_SCRIPT, dir, 'validar')
      const theirs = run(THEIRS, dir, 'validar')
      assert.deepEqual([theirs.status, theirs.stdout], [ours.status, ours.stdout])
    }
  })
  it('um arquivo do manual por link simbólico para fora não abre', async () => {
    const { s, dir } = await docked({
      height: 90,
      prepare: at => {
        withManual(at)
        const { modulos: [first] } = JSON.parse(readFileSync(join(at, 'manual_tecnico/dados/modulos.json'), 'utf8'))
        const page = join(at, 'manual_tecnico/modulos', first.arquivo)
        put(join(at, '..'), { 'fora.html': 'fora' })
        put(at, { 'manual_tecnico/modulos/x': '' })
        symlinkSync('../../../fora.html', page)
      },
    })
    await s.key('5')
    await s.key(']')
    await s.until(/01 /)
    await s.goTo(/\S?\s*01 /)
    await s.key('o')
    await s.until(() => s.toasts.some(one => /arquivo inválido no manifesto/.test(one)))
    assert.ok(existsSync(join(dir, 'manual_tecnico')))
  })
  const reference = existsSync(join(REFERENCE, 'manual_tecnico')) && existsSync(THEIRS)
  it('uma cópia do manual do ec-studio-claude abre no painel', { skip: !reference && 'sem o ec-studio-claude ao lado' }, async () => {
    const top = mkdtempSync(join(tmpdir(), 'ec-copia-'))
    later(() => rmSync(top, { recursive: true, force: true }))
    const dir = join(top, 'ec-studio')
    execFileSync('git', ['clone', '-q', '--no-hardlinks', REFERENCE, dir])
    git(dir, 'remote', 'remove', 'origin')
    const wanted = JSON.parse(run(MANUAL_SCRIPT, dir, 'painel', '--json').stdout)
    assert.ok(wanted.modulos.length > 0)
    assert.deepEqual(wanted, JSON.parse(run(THEIRS, dir, 'painel', '--json').stdout))
    const { s } = await boot({ dir, height: 200, terminal: 200, width: 100 })
    await s.key('<leader>j')
    await s.key('5')
    await s.key(']')
    const shown = await s.until(/críticos? · \d+ alta/, 20_000)
    for (const { num, titulo } of wanted.modulos) assert.match(shown, new RegExp(`${num} ${titulo.slice(0, 12).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))
    const counts = wanted.contagem
    assert.match(shown, new RegExp(`${counts.Crítica} críticos? · ${counts.Alta} altas? · ${counts.Média} médias? · ${counts.Baixa} baixas?`))
    const index = join(dir, 'manual_tecnico/index.html')
    assert.equal(run(MANUAL_SCRIPT, dir, 'indice').status, 0)
    const ours = readFileSync(index, 'utf8')
    renameSync(index, `${index}.nosso`)
    assert.equal(run(THEIRS, dir, 'indice').status, 0)
    assert.equal(readFileSync(index, 'utf8'), ours)
  })
})
