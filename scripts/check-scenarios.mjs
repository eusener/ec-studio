#!/usr/bin/env node
// check-scenarios.mjs <change>: todo cenário das specs de uma change precisa estar no título de um
// teste (`<capability> · <cenário>`) ou num passo de docs/roteiro-manual.md. Lista os que faltam e
// sai com 1.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = process.env.EC_STUDIO_ROOT ?? fileURLToPath(new URL('..', import.meta.url))
const [change] = process.argv.slice(2)

if (change === undefined) {
  console.error('uso: check-scenarios.mjs <change>')
  process.exit(2)
}
const specs = join(root, 'openspec/changes', change, 'specs')

if (!existsSync(specs)) {
  console.error(`a change "${change}" não tem specs em ${specs}`)
  process.exit(2)
}
const walk = dir => (existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }) : []).filter(one => one.isFile()).map(one => join(one.parentPath, one.name))
const read = path => readFileSync(path, 'utf8')

const scenarios = walk(specs)
  .filter(path => path.endsWith('spec.md'))
  .flatMap(path => {
    const capability = relative(specs, path).replace(/\/spec\.md$/, '')

    // Os cenários REMOVED e RENAMED não pedem teste novo.
    return read(path)
      .split(/^## /m)
      .filter(part => /^(ADDED|MODIFIED) /.test(part))
      .flatMap(part => [...part.matchAll(/^#### Scenario:\s*(.+?)\s*$/gm)].map(([, name]) => `${capability} · ${name}`))
  })
const manual = join(root, 'docs/roteiro-manual.md')
/** Um título continua com qualquer coisa que não faça dele outro cenário. */
const has = (text, name) => text.split(name).slice(1).some(rest => /^(['"`|]|\s*[(|]|\s*$)/m.test(rest.slice(0, 3)))
const tests = walk(join(root, 'tests')).filter(path => /\.test\.tsx?$/.test(path)).map(read).join('\n')
const steps = existsSync(manual) ? read(manual) : ''
const missing = scenarios.filter(name => !has(tests, name) && !has(steps, name))

for (const name of missing) console.log(`sem teste: ${name}`)
console.log(`${scenarios.length - missing.length} de ${scenarios.length} cenários cobertos`)
process.exit(missing.length === 0 ? 0 : 1)
