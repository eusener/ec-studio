// tests/docs.test.ts: a documentação acompanha o mapa de teclas.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import { COMMON_KEYS, TABS, TAB_KEYS, keyName } from '../src/tabs.ts'

const readme = readFileSync('README.md', 'utf8')
const page = readFileSync('docs/index.html', 'utf8')
const { version } = JSON.parse(readFileSync('package.json', 'utf8'))

describe('documentação', () => {
  it('cada tecla de src/tabs.ts está no README, na tabela da aba dela, e na página', () => {
    const table = (title: string) => readme.split(`#### ${title}\n`)[1]?.split('\n#')[0] ?? ''
    for (const [title, defs] of [['Em todas as abas', COMMON_KEYS], ...TABS.map(one => [one.label, TAB_KEYS[one.tab]] as const)] as const) {
      for (const def of defs) {
        const keys = def.keys.map(key => `\`${keyName(key)}\``).join(' ')
        assert.ok(table(title).includes(`| ${keys} | `), `${title}: ${keys}`)
        assert.ok(page.includes(JSON.stringify(def.keys.map(keyName))), `página: ${keys}`)
      }
    }
  })
  it('as versões e as imagens citadas existem', () => {
    assert.ok(page.includes(`v${version}`))
    for (const [, path] of [...readme.matchAll(/\((docs\/[^)#]+)\)/g)]) assert.ok(existsSync(path ?? ''), path)
    for (const [, path] of [...page.matchAll(/assets\/([\w-]+\.png)/g)]) assert.ok(existsSync(`docs/assets/${path}`), path)
  })
})
