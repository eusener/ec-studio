// Cenários de test-management e studio-modal-keyboard: detecção e aprovação do config, com o
// qualidade.py de verdade e um runner de mentira.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'

import { later } from '../base.ts'
import { put, start } from '../harness.tsx'
import { onTests, ranIn, recordsOf, withPest } from '../tests-base.ts'

const LOGIN = 'tests/Feature/LoginTest.php'
const two = [{ name: 'soma' }, { file: LOGIN, name: 'login (com) senha.', state: 'fail' as const, message: 'esperava 200, veio 500' }, { file: LOGIN, name: 'sai' }]
const configOf = (dir: string) => JSON.parse(readFileSync(join(dir, 'qualidade/config.json'), 'utf8'))
/** Um config que veio no repositório. */
const foreign = (more: object = {}) => ({
  'qualidade/config.json': JSON.stringify({ runner: 'pest', formato: 'junit', comando: ['vendor/bin/pest', '--parallel'], args_resultado: ['--log-junit', '{res}'], ...more }),
})
const ASK = /rodar\s+vendor\/bin\/pest\s+--parallel\s+--log-junit\s+qualidade\/tmp\/resultado\.xml\?\s+t\s+de\s+novo\s+confirma/

describe('test-management · config', () => {
  it('test-management · Projeto Laravel com Pest', async () => {
    const { s, dir } = await onTests(withPest({ tests: two }))
    const frame = await s.until(/Testes · pest/)
    assert.match(frame, /vendor\/bin\/pest --log-junit \{res\}/)
    assert.equal(configOf(dir).runner, 'pest')
    assert.equal(readFileSync(join(dir, 'qualidade/.gitignore'), 'utf8'), 'tmp/\n')
    assert.deepEqual(ranIn(dir), [], 'abrir a aba não roda nada')
  })
  it('test-management · Mod do Claude Code', async () => {
    const { dir } = await onTests(withPest({}, { '.claude-plugin/plugin.json': '{}' }))
    assert.equal(configOf(dir).runner, 'claude-plugin')
  })
  it('test-management · Nada detectado', async () => {
    const { s, dir } = await onTests(() => undefined)
    await s.until(/nenhum runner de testes reconhecido: crie qualidade\/config\.json com o comando/)
    for (const key of ['t', 'a', 'x', 'c']) await s.key(key)
    assert.equal(existsSync(join(dir, 'qualidade')), false)
  })
  it('test-management · Vitest e Jest juntos', async () => {
    const { dir } = await onTests(one => put(one, { 'package.json': '{"devDependencies":{"jest":"1","vitest":"1"}}' }))
    assert.equal(configOf(dir).runner, 'vitest')
  })
  it('test-management · Config detectado já aprovado', async () => {
    const saved = {}
    const { s, dir } = await onTests(withPest({ tests: two }), { saved })
    await s.key('t')
    await s.until(/2 passaram · 1 falharam · 0 pulados/)
    assert.equal(ranIn(dir).length, 1)
    // Outro computador: o mesmo config, sem as aprovações deste.
    await s.stop()
    const other = await start({ dir, terminal: 240, width: 90 })
    later(other.stop)
    await other.key('<leader>j')
    await other.key('6')
    await other.until(/2 passaram/)
    await other.key('t')
    await other.until(/t\s+de\s+novo\s+confirma/)
    assert.equal(ranIn(dir).length, 1)
  })
  it('test-management · Comando ajustado à mão', async () => {
    const { s, dir } = await onTests(withPest({ tests: two }, foreign()))
    await s.key('t')
    await s.until(ASK)
    await s.key('t')
    await s.until(/2 passaram/)
    assert.deepEqual(ranIn(dir), [['vendor/bin/pest', '--parallel', '--log-junit', 'qualidade/tmp/resultado.xml']])
  })
  it('test-management · Config inválido', async () => {
    const { s, dir } = await onTests(withPest({}, { 'qualidade/config.json': '{ruim' }))
    await s.until(/qualidade\/config\.json inválido: Expecting property name/)
    for (const key of ['t', 'a', 'x', 'c']) await s.key(key)
    await s.pause(150)
    assert.deepEqual(ranIn(dir), [])
    // Corrigido, o r volta a valer.
    put(dir, foreign())
    await s.key('r')
    await s.until(/Testes · pest/)
  })
  it('test-management · Config vindo de um clone', async () => {
    const { s, dir } = await onTests(withPest({ tests: two }, foreign()))
    await s.key('t')
    await s.until(ASK)
    await s.pause(150)
    assert.deepEqual(ranIn(dir), [])
  })
  it('test-management · Config aprovado', async () => {
    const { s, dir } = await onTests(withPest({ tests: two }, foreign()))
    await s.key('t')
    await s.until(ASK)
    await s.key('t')
    await s.until(() => recordsOf(dir).length === 1)
    await s.until(/2 passaram/)
    await s.key('t')
    await s.until(() => recordsOf(dir).length === 2)
  })
  it('test-management · Config editado', async () => {
    const { s, dir } = await onTests(withPest({ tests: two }))
    put(dir, foreign())
    await s.key('t')
    await s.until(ASK)
    // Mudou entre os dois toques: o segundo mostra o comando novo, e não roda.
    put(dir, foreign({ comando: ['vendor/bin/pest', '--outro'] }))
    await s.key('t')
    await s.until(/rodar\s+vendor\/bin\/pest\s+--outro/)
    assert.deepEqual(ranIn(dir), [])
    await s.key('t')
    await s.until(/2 passaram/)
    assert.equal(ranIn(dir)[0]?.[1], '--outro')
  })
})
