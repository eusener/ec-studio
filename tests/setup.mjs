// tests/setup.mjs: ensina o Node a rodar os .tsx do projeto nos testes, com a mesma
// transformação do OpenCode (Solid no modo universal do OpenTUI) e uma só cópia do Solid.
import { readFileSync } from 'node:fs'
import { createRequire, registerHooks } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const { transformSync } = require('@babel/core')
const solidRoot = dirname(require.resolve('solid-js/package.json'))

// No Node, o Solid escolhe a versão de servidor, que não é reativa.
const SOLID = {
  'solid-js': pathToFileURL(join(solidRoot, 'dist/solid.js')).href,
  'solid-js/store': pathToFileURL(join(solidRoot, 'store/dist/store.js')).href,
}

registerHooks({
  resolve: (specifier, context, next) =>
    SOLID[specifier] === undefined ? next(specifier, context) : { url: SOLID[specifier], format: 'module', shortCircuit: true },
  load: (url, context, next) => {
    if (!url.startsWith('file:') || !url.endsWith('.tsx')) return next(url, context)
    const filename = fileURLToPath(url)
    const made = transformSync(readFileSync(filename, 'utf8'), {
      filename,
      babelrc: false,
      configFile: false,
      sourceMaps: 'inline',
      presets: [
        [require('babel-preset-solid'), { moduleName: '@opentui/solid', generate: 'universal' }],
        [require('@babel/preset-typescript'), { allowImportingTsExtensions: true }],
      ],
    })

    return { format: 'module', source: made.code, shortCircuit: true }
  },
})
