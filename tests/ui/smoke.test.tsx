import assert from 'node:assert/strict'
import { it } from 'node:test'

import { testRender } from '@opentui/solid'
import { createSignal } from 'solid-js'

it('desenha e redesenha uma tela no renderizador de teste', async () => {
  const [name, setName] = createSignal('um')
  const screen = await testRender(() => <text>{`painel ${name()}`}</text>, { width: 46, height: 5 })

  await screen.renderOnce()
  assert.match(screen.captureCharFrame(), /painel um/)
  setName('dois')
  await screen.renderOnce()
  assert.match(screen.captureCharFrame(), /painel dois/)
  screen.renderer.destroy()
})
