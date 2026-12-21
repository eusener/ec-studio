// Cenários de omarchy-theme.
import assert from 'node:assert/strict'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, it } from 'node:test'

import { omarchyReader } from '../../src/omarchy.ts'
import { docked } from '../base.ts'
import { dirs, put } from '../harness.tsx'
import { fakeHost } from '../host-fake.ts'

const opencode = { background: { base: '#101010' }, text: { action: { primary: { base: '#ff8800' } } } }
const useTheme = (name: string) => put(dirs.config, { 'opencode/cli.json': JSON.stringify({ theme: { name } }) })
const omarchy = (accent: string, generation: string) =>
  put(join(dirs.state, 'omarchy/current'), {
    'theme/colors.toml': `accent = "${accent}"\nbackground = "#1a1b26"\nforeground = "#c0caf5"\n`,
    'theme.generation': generation,
  })

afterEach(() => {
  rmSync(dirs.config, { recursive: true, force: true })
  rmSync(dirs.state, { recursive: true, force: true })
})

describe('omarchy-theme', () => {
  it('omarchy-theme · Troca de tema no Omarchy', async () => {
    useTheme('system')
    omarchy('#7aa2f7', '1')
    const { s } = await docked({ theme: opencode })
    await s.until(async () => (await s.colorOf('ec-studio')) === '#7aa2f7')
    omarchy('#9ece6a', '2')
    const from = Date.now()
    await s.until(async () => (await s.colorOf('ec-studio')) === '#9ece6a')
    assert.ok(Date.now() - from <= 2200)
  })
  it('omarchy-theme · Tema próprio do OpenCode', async () => {
    useTheme('tokyonight')
    omarchy('#7aa2f7', '1')
    const { s } = await docked({ theme: opencode })
    await s.pause(100)
    assert.equal(await s.colorOf('ec-studio'), '#ff8800')
  })
  it('omarchy-theme · Máquina sem Omarchy', async () => {
    useTheme('system')
    const { s } = await docked({ theme: opencode })
    await s.pause(100)
    assert.equal(await s.colorOf('ec-studio'), '#ff8800')
    assert.equal(s.toasts.filter(one => /tema|omarchy/i.test(one)).length, 0)
  })
  it('omarchy-theme · Opção desligada', async () => {
    useTheme('system')
    omarchy('#7aa2f7', '1')
    const { s } = await docked({ theme: opencode, options: { omarchyTheme: false } })
    omarchy('#9ece6a', '2')
    await s.pause(2300)
    assert.equal(await s.colorOf('ec-studio'), '#ff8800')
  })
  it('sem fundo ou texto utilizável, o tema do Omarchy não vale', async () => {
    const files = { '/c/opencode/cli.json': '{"theme":{"name":"system"}}', '/s/omarchy/current/theme.generation': '1', '/s/omarchy/current/theme/colors.toml': 'accent = "#7aa2f7"\nbackground = "nada"\n' }
    assert.equal(await omarchyReader(fakeHost({ files, env: { XDG_CONFIG_HOME: '/c', XDG_STATE_HOME: '/s' } }).host)(), undefined)
  })
})
