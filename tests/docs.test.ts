// tests/docs.test.ts: a documentação acompanha o mapa de teclas.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import { AREAS, docsProblems } from '../scripts/check-docs.ts'
import { CI_MISSING } from '../src/forge/ci.ts'
import { CI_KEYS, COMMON_KEYS, MANUAL_KEYS, PROBLEM_KEYS, SECURITY_KEYS, TAB_KEYS, keyName } from '../src/tabs.ts'

const readme = readFileSync('README.md', 'utf8')
const page = readFileSync('docs/index.html', 'utf8')
const { version } = JSON.parse(readFileSync('package.json', 'utf8'))

describe('documentação', () => {
  it('cada tecla de src/tabs.ts está na página', () => {
    for (const def of [COMMON_KEYS, ...Object.values(TAB_KEYS), CI_KEYS, SECURITY_KEYS, MANUAL_KEYS, PROBLEM_KEYS].flat()) {
      assert.ok(page.includes(JSON.stringify(def.keys.map(keyName))), `página: ${def.keys.join(' ')}`)
    }
  })
  it('o README tem as teclas do painel, e só elas', () => {
    assert.deepEqual(docsProblems(readme), [])
  })
  it('studio-distribution · Tecla sem documentação', () => {
    const areas = new Map(AREAS).set('Git', [...(AREAS.get('Git') ?? []), 'J'])
    assert.deepEqual(docsProblems(readme, areas), ['Git: falta `J` no README'])
    // Fora da tabela da aba, a tecla não conta.
    assert.deepEqual(docsProblems(`${readme}\n\`J\` na aba Git\n`, areas), ['Git: falta `J` no README'])
  })
  it('acusa um atalho e uma tecla que o painel não tem', () => {
    const row = '| `<leader>j` | Abre o painel e entra nele'
    assert.ok(readme.includes(row))
    assert.deepEqual(docsProblems(readme.replace(row, `| \`<leader>w\` | Abre |\n${row}`)), ['No prompt: o README cita `<leader>w`, que o painel não tem'])
    assert.deepEqual(docsProblems(readme.replace('### Diffs\n\n| Tecla | Ação |\n| --- | --- |\n', '$&| `K` | Nada |\n')), ['Diffs: o README cita `K`, que o painel não tem'])
    assert.equal(docsProblems('# sem teclado').length, 1)
  })
  it('a tabela do CI diz o que falta em cada provedor', () => {
    const rows = new Map(readme.split('### CI\n')[1]?.split('| Operação |')[1]?.split('\n\n')[0]?.split('\n').map(line => line.split('|').map(cell => cell.trim())).map(cells => [cells[1] ?? '', cells.slice(2, 6)]))
    const ops = {
      Disparar: 'dispatch', Log: 'log', 'Rodar de novo': 'rerun', 'Rodar de novo só os que falharam': 'rerun-failed', Cancelar: 'cancel', Artefatos: 'artifacts', 'Ligar e desligar workflows': 'workflows', Cache: 'cache',
    }
    for (const [title, op] of Object.entries(ops)) {
      assert.deepEqual(rows.get(title)?.map(cell => cell !== 'não'), Object.values(CI_MISSING).map(missing => !(op in missing)), title)
    }
  })
  it('as versões e as imagens citadas existem', () => {
    assert.ok(page.includes(`v${version}`))
    for (const [, path] of [...readme.matchAll(/\((docs\/[^)#]+)\)/g)]) assert.ok(existsSync(path ?? ''), path)
    for (const [, path] of [...page.matchAll(/assets\/([\w-]+\.png)/g)]) assert.ok(existsSync(`docs/assets/${path}`), path)
  })
})
