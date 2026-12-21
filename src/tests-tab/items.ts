// tests-tab/items.ts: as linhas com cursor de cada sub-aba. Delas saem o desenho, o detalhe e o que
// as teclas fazem.
import { matches } from '../files/state.ts'
import type { FileCoverage, FlakyTest, SlowTest, SpecRow, TestCase, TestRun, TestsPanel } from './types.ts'

export type TestsSub = 'run' | 'coverage' | 'slow' | 'specs'
export const TESTS_SUBS: readonly { readonly sub: TestsSub; readonly label: string }[] = [
  { sub: 'run', label: 'Execução' },
  { sub: 'coverage', label: 'Cobertura' },
  { sub: 'slow', label: 'Lentos' },
  { sub: 'specs', label: 'Specs' },
]

/** `file`: o arquivo que `e` abre, e que `a` roda em Execução e Lentos. */
export type Item = { key: string; file: string } & (
  | { kind: 'file'; tests: TestCase[]; isOpen: boolean }
  | { kind: 'test'; test: TestCase }
  | { kind: 'coverage'; coverage: FileCoverage }
  | { kind: 'slow'; slow: SlowTest }
  | { kind: 'flaky'; flaky: FlakyTest }
  | { kind: 'spec'; spec: SpecRow; isOpen: boolean }
)

export const failedOf = (tests: readonly TestCase[]): number => tests.filter(one => one.estado === 'falhou').length

/** Os arquivos de uma execução: os que têm falha primeiro, e depois pelo nome. */
export const filesOf = (run: TestRun): { file: string; tests: TestCase[] }[] =>
  [...Map.groupBy(run.testes, one => one.arquivo)]
    .map(([file, tests]) => ({ file, tests }))
    .sort((one, other) => Number(failedOf(other.tests) > 0) - Number(failedOf(one.tests) > 0) || one.file.localeCompare(other.file))

/** O mesmo nome pode se repetir num arquivo, e cada linha precisa da sua chave. */
const testItems = (tests: readonly TestCase[]): Item[] => {
  const seen = new Map<string, number>()

  return tests.map(test => {
    const key = `test:${test.arquivo}::${test.nome}`
    const count = (seen.get(key) ?? 0) + 1
    seen.set(key, count)

    return { kind: 'test', key: count === 1 ? key : `${key}#${count}`, file: test.arquivo, test }
  })
}

export const itemsOf = (panel: TestsPanel | undefined, sub: TestsSub, open: string, filter: string): Item[] => {
  if (panel === undefined) return []
  const has = (...texts: string[]) => texts.some(text => matches(filter, text))

  if (sub === 'run') {
    return (panel.ultima === null ? [] : filesOf(panel.ultima)).flatMap(({ file, tests }): Item[] => {
      const isWhole = has(file)
      const shown = testItems(tests).filter(one => isWhole || (one.kind === 'test' && has(one.test.nome)))
      if (shown.length === 0) return []
      const key = `file:${file}`
      // Um filtro que casa com testes já os mostra.
      const isOpen = open === key || !isWhole

      return [{ kind: 'file', key, file, tests, isOpen }, ...(isOpen ? shown : [])]
    })
  }
  if (sub === 'coverage') {
    return (panel.cobertura?.arquivos ?? [])
      .filter(one => has(one.arquivo))
      .map(coverage => ({ kind: 'coverage', key: `coverage:${coverage.arquivo}`, file: coverage.arquivo, coverage }))
  }
  if (sub === 'slow') {
    return [
      ...(panel.lentos ?? []).map((slow, at): Item => ({ kind: 'slow', key: `slow:${at}`, file: slow.arquivo, slow })),
      ...panel.instaveis.map((flaky, at): Item => ({ kind: 'flaky', key: `flaky:${at}`, file: flaky.arquivo, flaky })),
    ].filter(one => has(one.file, one.kind === 'slow' ? one.slow.nome : one.kind === 'flaky' ? one.flaky.nome : ''))
  }

  return panel.specs.linhas
    .filter(one => has(one.nome))
    .map(spec => {
      const key = `spec:${spec.tipo}:${spec.nome}`

      return { kind: 'spec', key, file: spec.arquivo, spec, isOpen: open === key }
    })
}
