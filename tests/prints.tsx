// tests/prints.tsx: as imagens da documentação, desenhadas das telas de verdade. Roda por scripts/prints.sh.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

import { git, makeRepo, put, start } from './harness.tsx'
import type { Studio } from './harness.tsx'

const GROUND = '#0b0b10'
const CELL = { width: 9, height: 20 }
const out = mkdtempSync(join(tmpdir(), 'ec-prints-'))
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')

const shoot = async (s: Studio, name: string, cols: number, rows: number) => {
  await s.screen.renderOnce()
  const hex = (color: { toInts: () => number[] }) => {
    const [r, g, b, a] = color.toInts()

    return a === 0 ? 'transparent' : `rgb(${r},${g},${b})`
  }
  const lines = s.screen.captureSpans().lines.slice(0, rows).map((line, y) => {
    let x = 0

    // Cada trecho na sua coluna: um glifo largo não empurra o resto.
    return line.spans.map(span => {
      const at = x
      x += span.width
      if (at >= cols) return ''

      return `<i style="left:${at * CELL.width}px;top:${y * CELL.height}px;color:${hex(span.fg)};background:${hex(span.bg)};${span.attributes & 1 ? 'font-weight:700' : ''}">${escape(span.text)}</i>`
    }).join('')
  })
  const [width, height] = [cols * CELL.width + 32, rows * CELL.height + 32]
  writeFileSync(
    join(out, 'page.html'),
    `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:${GROUND}}div{position:relative;margin:16px;height:${height - 32}px;overflow:hidden}i{position:absolute;white-space:pre;font:15px/${CELL.height}px "JetBrainsMono Nerd Font Mono","JetBrainsMono NFM",monospace}</style><div>${lines.join('')}</div>`,
  )
  execFileSync('chromium', ['--headless', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${join(out, 'perfil')}`, '--force-device-scale-factor=2', `--window-size=${width},${height}`, `--screenshot=${resolve('docs/assets', `${name}.png`)}`, `file://${join(out, 'page.html')}`], { stdio: 'ignore' })
}

const tasks = (done: number, all: number) => `## 1. Exportador\n\n${Array.from({ length: all }, (_, at) => `- [${at < done ? 'x' : ' '}] 1.${at + 1} ${['Escrever o gerador de CSV', 'Ligar o botão da lista', 'Respeitar o filtro ativo', 'Testar acentos e aspas', 'Documentar o formato'][at % 5]}`).join('\n')}\n`
const spec = 'schema: spec-driven\ncreated: 2026-01-01\n'
const repo = makeRepo({
  'README.md': '# loja\n',
  'package.json': '{"name":"loja","version":"3.1.0","dependencies":{"solid-js":"1"}}\n',
  'src/pedidos/lista.ts': "import { busca } from './busca'\n\nexport const lista = async (filtro: string) => {\n  const pedidos = await busca(filtro)\n\n  return pedidos\n}\n",
  'src/pedidos/busca.ts': 'export const busca = async (filtro: string) => []\n',
  'src/tema.css': 'body { color: #222 }\n',
  'tests/lista.test.ts': 'test\n',
  'qualidade/config.json': '{"runner":"vitest","formato":"junit","comando":["npx","vitest","run"],"args_resultado":["--reporter=junit","--outputFile={res}"]}\n',
  'qualidade/execucoes/2026-12-21T14-32-08-120.json': JSON.stringify({
    carimbo: '', runner: 'vitest', tipo: 'todos', comando: [], duracao_ms: 4210, saida: 1, tempo_esgotado: false, saida_inicio: '', sem_resultado: false, aviso: null, cobertura: null,
    testes: [
      ['tests/exportar.test.ts', 'escreve o cabeçalho', 'passou', 12, ''],
      ['tests/exportar.test.ts', 'respeita o filtro ativo', 'falhou', 48, 'AssertionError: esperava 3 linhas, vieram 5'],
      ['tests/exportar.test.ts', 'escapa aspas e acentos', 'passou', 9, ''],
      ['tests/lista.test.ts', 'pagina de 20 em 20', 'passou', 31, ''],
      ['tests/lista.test.ts', 'ordena por data', 'pulado', null, ''],
      ['tests/tema.test.ts', 'tem contraste no tema claro', 'passou', 840, ''],
    ].map(([arquivo, nome, estado, ms, mensagem]) => ({ arquivo, nome, id: nome, estado, ms, mensagem })),
  }),
  'openspec/config.yaml': 'schema: spec-driven\n',
  'openspec/changes/exportar-csv/.openspec.yaml': spec,
  'openspec/changes/exportar-csv/INTENT.md': '---\nchange: exportar-csv\ndepends_on: []\n---\n# Intent: Exportar pedidos\n\n## Objetivo\n\nBaixar a lista de pedidos filtrada em CSV.\n',
  'openspec/changes/exportar-csv/proposal.md': '# Proposal\n',
  'openspec/changes/exportar-csv/design.md': '# Design\n',
  'openspec/changes/exportar-csv/specs/pedidos/spec.md': '## ADDED Requirements\n',
  'openspec/changes/exportar-csv/tasks.md': tasks(3, 5),
  'openspec/changes/exportar-csv/REVIEW.md': '- [x] Qual separador?\n- [ ] E os pedidos cancelados?\n',
  'openspec/changes/agendar-envio/.openspec.yaml': spec,
  'openspec/changes/agendar-envio/INTENT.md': '---\nchange: agendar-envio\ndepends_on: [exportar-csv]\n---\n# Intent\n\n## Objetivo\n\nMandar o CSV por e-mail toda segunda.\n',
  'openspec/changes/agendar-envio/proposal.md': '# Proposal\n',
})
const { dir } = repo
// As datas das imagens saem em português.
process.env.LC_ALL = 'pt_BR.UTF-8'
process.env.HOME = dirname(dir)
git(dir, 'branch', 'feat/exportar-csv')
git(dir, 'branch', 'fix/acentos')
put(dir, {
  'src/pedidos/lista.ts': "import { busca } from './busca'\nimport { csv } from './csv'\n\nexport const lista = async (filtro: string) => {\n  const pedidos = await busca(filtro)\n\n  return { pedidos, baixar: () => csv(pedidos) }\n}\n",
  'src/pedidos/csv.ts': 'export const csv = (linhas: string[][]) =>\n  linhas.map(linha => linha.join(",")).join("\\n")\n',
  'src/tema.css': 'body { color: #111 }\n',
})
git(dir, 'add', 'src/tema.css')

const DOCK = 74
const WIDE = 150
try {
  const s = await start({ dir, terminal: WIDE, width: DOCK, height: 40 })
  await s.key('<leader>j')
  await s.key('3')
  await s.until(/M src\/pedidos\/lista\.ts/)
  await s.goTo(/M src\/pedidos\/lista\.ts/)
  await shoot(s, 'painel-git', DOCK, 40)
  await s.key('4')
  await s.until(/exportar-csv/)
  await s.goTo(/exportar-csv/)
  await s.key('l')
  await s.until(/Artefatos/)
  await shoot(s, 'painel-specs', DOCK, 40)
  await s.key('6')
  await s.until(/4 passaram/)
  await s.key('l')
  await s.goTo(/✕ respeita/)
  await shoot(s, 'painel-testes', DOCK, 24)
  await s.key('.')
  await s.key('3')
  await s.goTo(/M src\/pedidos\/lista\.ts/)
  await s.until(/baixar/)
  await shoot(s, 'workbench-git', WIDE, 40)
  await s.key('1')
  await s.goTo(/src/)
  await s.key('l')
  await s.goTo(/pedidos/)
  await s.key('l')
  await s.goTo(/lista\.ts/)
  await s.until(/baixar/)
  await shoot(s, 'workbench-files', WIDE, 26)
  await s.key('4')
  await s.until(/Changes/)
  await s.key('h')
  await s.goTo(/exportar-csv/)
  await s.until(/Artefatos/)
  await shoot(s, 'workbench-spec', WIDE, 32)
  await s.stop()
} finally {
  repo.remove()
  rmSync(out, { recursive: true, force: true })
}
process.exit(0)
