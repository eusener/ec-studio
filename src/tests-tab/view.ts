// tests-tab/view.ts: o que a aba Testes mostra: o comando e o andamento, e a sub-aba com as linhas
// dela. No painel, o detalhe curto vem embaixo da linha; no Workbench, inteiro, na coluna direita.
import type { DrawContext } from '../core.ts'
import { ICON } from '../icons.ts'
import { BLANK, bold, button, cell, filterLine, paragraph, seg, textLine, title, warning } from '../pane/lines.ts'
import type { Line, Seg } from '../pane/lines.ts'
import type { Ui } from '../pane/ui.ts'
import type { ToneName } from '../ui-kit.ts'
import { failedOf } from './items.ts'
import type { Item } from './items.ts'
import type { Tests } from './state.ts'
import type { SpecRow, TestCase, TestsPanel } from './types.ts'
import {
  NO_COVERAGE_FILE, NO_FULL_RUN, NO_OPENSPEC, NO_RUNNER, OVERTIME, argvText, durationText, noCoverage, pctText, ppText, rangesText, shortOf, stampText, summaryText,
} from './words.ts'

/** Do começo da saída de um comando quebrado, o que o painel mostra. */
const OUTPUT_LINES = 12

const MARK: Readonly<Record<TestCase['estado'], readonly [string, ToneName]>> = { passou: ['✓', 'ok'], falhou: ['✕', 'bad'], pulado: ['○', 'dim'] }
const markOf = (test: TestCase) => MARK[test.estado] ?? MARK.pulado
const firstOf = (text: string): string => text.split('\n').find(line => line.trim() !== '')?.trim() ?? ''

const outputLines = (text: string, width: number, max = Number.MAX_SAFE_INTEGER): Line[] => text.split('\n').slice(0, max).flatMap(line => paragraph(line, width, 'dim', '  '))

const specCount = (spec: SpecRow): string =>
  spec.com_teste === null ? `${spec.total} ${spec.total === 1 ? 'cenário' : 'cenários'}` : `${spec.com_teste} de ${spec.total} cenários com teste`

/** Os cenários sem teste; sem execução completa, todos eles, sem dizer que falta teste. */
const scenarioLines = (spec: SpecRow, width: number, indent: string): Line[] =>
  spec.sem_teste.length === 0
    ? [textLine(`${indent}${spec.total === 0 ? 'nenhum cenário' : 'todos os cenários têm teste'}`, spec.total === 0 ? 'dim' : 'ok')]
    : [
        textLine(`${indent}${spec.com_teste === null ? 'cenários:' : 'sem teste:'}`, 'dim'),
        ...spec.sem_teste.flatMap(name => paragraph(`· ${name}`, width, 'fg', indent)),
      ]

const itemLine = (item: Item, press: () => unknown): Line => {
  const row = (segs: readonly Seg[], more: Partial<Line> = {}, flex: 'end' | 'path' = 'end'): Line => ({ cells: [{ key: item.key, press, segs, flex }], ...more })

  switch (item.kind) {
    case 'file': {
      const failed = failedOf(item.tests)
      const passed = item.tests.filter(one => one.estado === 'passou').length

      return row(
        [seg(item.isOpen ? '▾ ' : '▸ ', 'dim'), seg(item.file === '' ? '(sem arquivo)' : item.file)],
        { right: [cell(...(failed > 0 ? [bold(`✕${failed} `, 'bad')] : []), seg(`✓${passed}`, 'ok'))] },
        'path',
      )
    }
    case 'test': {
      const [mark, tone] = markOf(item.test)

      return {
        cells: [cell(seg('  ')), { key: item.key, press, segs: [seg(`${mark} `, tone), seg(item.test.nome)], flex: 'end' }],
        right: item.test.ms === null ? [] : [cell(seg(durationText(item.test.ms), 'dim'))],
      }
    }
    case 'coverage': {
      const { pct, arquivo } = item.coverage

      return row([seg(`${pctText(pct).padStart(6)} `, pct >= 80 ? 'ok' : pct >= 50 ? 'warn' : 'bad'), seg(arquivo)], {}, 'path')
    }
    case 'slow':
      return row([seg(`${durationText(item.slow.ms).padStart(11)} `, 'warn'), seg(item.slow.nome), seg(` · ${item.slow.arquivo}`, 'dim')])
    case 'flaky':
      return row([seg('~ ', 'warn'), seg(item.flaky.nome), seg(` · ${item.flaky.passou} passaram · ${item.flaky.falhou} falharam`, 'warn'), seg(` · ${item.flaky.arquivo}`, 'dim')])
    case 'spec': {
      const { spec } = item
      const tone = spec.com_teste === null ? 'dim' : spec.com_teste === spec.total ? 'ok' : 'warn'

      return row([seg(item.isOpen ? '▾ ' : '▸ ', 'dim'), seg(spec.tipo === 'change' ? 'change ' : 'spec   ', 'dim'), seg(spec.nome)], { right: [cell(seg(specCount(spec), tone))] })
    }
  }
}

/** O que vem embaixo da linha, na lista. */
const underLines = (item: Item, cursor: string, on: DrawContext): Line[] => {
  if (item.kind === 'spec') return item.isOpen ? scenarioLines(item.spec, on.width, '    ') : []
  if (on.wide || item.key !== cursor) return []
  if (item.kind === 'test' && item.test.estado === 'falhou') return firstOf(item.test.mensagem) === '' ? [] : [textLine(`      ${firstOf(item.test.mensagem)}`, 'bad')]
  if (item.kind === 'coverage' && (item.coverage.sem_cobertura ?? []).length > 0) {
    return paragraph(`sem cobertura: ${rangesText(item.coverage.sem_cobertura ?? [])}`, on.width, 'dim', '      ')
  }

  return []
}

const runHead = (panel: TestsPanel, on: DrawContext): Line[] => {
  const last = panel.ultima
  if (last === null) return [textLine('nenhuma execução ainda: t roda todos os testes', 'dim')]

  return [
    textLine(summaryText(last), failedOf(last.testes) > 0 || last.sem_resultado ? 'bad' : 'ok', { bold: true }),
    textLine(`${last.tipo} · ${stampText(last.carimbo)}`, 'dim'),
    ...(last.tempo_esgotado ? paragraph(`${ICON.warn} ${OVERTIME}`, on.width, 'warn') : []),
    ...(last.aviso === null ? [] : paragraph(last.aviso, on.width, 'dim')),
    ...(last.sem_resultado
      ? [
          ...paragraph(`${ICON.warn} ${last.saida === 0 ? 'o comando não gravou o resultado' : `o comando saiu com ${last.saida} sem resultado`}`, on.width, 'bad'),
          ...outputLines(last.saida_inicio, on.width, OUTPUT_LINES),
        ]
      : []),
  ]
}

const coverageHead = (panel: TestsPanel, on: DrawContext): Line[] => {
  const { cobertura } = panel
  const lacks = noCoverage(panel)
  if (lacks !== '') return paragraph(`${ICON.warn} ${lacks}`, on.width, 'warn')
  if (cobertura === null) return [textLine('nenhuma execução com cobertura ainda: c roda todos os testes com ela', 'dim')]
  if (cobertura.total === null) {
    const why = cobertura.dica ?? NO_COVERAGE_FILE

    return [...paragraph(`${ICON.warn} ${why}`, on.width, 'warn'), ...(why === NO_COVERAGE_FILE ? outputLines(cobertura.saida_inicio, on.width, OUTPUT_LINES) : [])]
  }
  const diff = cobertura.diferenca_pp

  return [
    {
      cells: [
        {
          segs: [
            bold(`${pctText(cobertura.total)} das linhas`),
            ...(diff !== null ? [seg(` · ${ppText(diff)}`, diff < 0 ? 'bad' : 'ok')] : cobertura.comparavel === false ? [seg(' · sem comparação: o comando mudou', 'dim')] : []),
          ],
          flex: 'end',
        },
      ],
    },
  ]
}

export const testsLines = (tests: Tests, ui: Ui, on: DrawContext): Line[] => {
  const panel = tests.panel()
  const { config } = panel ?? {}
  const running = tests.running()
  const question = tests.question()
  const isOn = (sub: string) => tests.sub() === sub
  // O que a sub-aba já diz não se repete no recado.
  const isSaid =
    (isOn('run') && (tests.notice() === panel?.ultima?.aviso || (tests.notice() === OVERTIME && panel?.ultima?.tempo_esgotado === true))) ||
    (isOn('coverage') && tests.notice() === noCoverage(panel))
  const head: Line[] = [
    title(ICON.check, `Testes${config == null ? '' : ` · ${shortOf(panel)}`}`, 'brand'),
    ...(config == null ? [] : [textLine(argvText([...config.comando, ...(config.args_resultado ?? [])]), 'dim')]),
    ...(running === '' ? [] : [textLine(`${ICON.spin} ${running}`, 'warn')]),
    ...(question === '' ? [] : paragraph(`${ICON.warn} ${question}`, on.width, 'warn')),
    ...(tests.notice() === '' || isSaid ? [] : paragraph(`${ICON.warn} ${tests.notice()}`, on.width, 'warn')),
    ...(tests.error() === '' ? [] : warning(tests.error(), '', '', on.width)),
    BLANK,
  ]
  if (panel === undefined) return [...head, ...(tests.error() === '' ? [textLine('lendo qualidade/…', 'dim')] : [])]
  if (panel.config_erro !== null) return [...head, ...warning(panel.config_erro, '', 'corrija o arquivo e tecle r', on.width)]
  if (config == null) return [...head, ...paragraph(NO_RUNNER, on.width, 'dim')]

  const filter = ui.state.filter
  const items = tests.items()
  const draw = (some: readonly Item[]): Line[] => some.flatMap(item => [itemLine(item, () => tests.press(item)), ...underLines(item, ui.state.cursor, on)])
  const list = [...filterLine(filter, () => ui.set({ filter: '', cursor: '' })), ...(filter !== '' && items.length === 0 ? [textLine(`  nada com «${filter}»; f troca o filtro`, 'dim')] : [])]

  if (isOn('run')) return [...head, ...runHead(panel, on), ...list, ...draw(items)]
  if (isOn('coverage')) return [...head, ...coverageHead(panel, on), ...list, ...draw(items)]
  if (isOn('slow')) {
    return [
      ...head,
      ...list,
      title(ICON.stack, 'Os mais lentos', 'link', panel.lentos === null ? undefined : 'da última execução completa'),
      ...(panel.lentos === null ? paragraph(`${NO_FULL_RUN}: t roda todos os testes`, on.width, 'dim') : panel.lentos.length === 0 ? [textLine('nenhum teste com tempo', 'dim')] : []),
      ...draw(items.filter(one => one.kind === 'slow')),
      BLANK,
      title(ICON.warn, 'Instáveis', 'link', String(panel.instaveis.length)),
      ...(panel.instaveis.length === 0 ? paragraph('nenhum teste trocou de resultado duas vezes nas 10 execuções completas mais recentes', on.width, 'dim') : []),
      ...draw(items.filter(one => one.kind === 'flaky')),
    ]
  }
  if (!panel.specs.existe) return [...head, textLine(NO_OPENSPEC, 'dim')]

  return [
    ...head,
    ...(panel.specs.completa ? [] : [textLine(`${ICON.warn} ${NO_FULL_RUN}`, 'warn')]),
    ...(panel.specs.linhas.length === 0 ? [textLine('nenhuma spec nem change', 'dim')] : []),
    ...list,
    ...draw(items),
  ]
}

/** O item do cursor, inteiro: a coluna direita do Workbench. */
export const testsDetail = (tests: Tests, width: number): Line[] => {
  const item = tests.item()
  if (item === undefined) return []
  const head = (text: string): Line => ({
    cells: [{ segs: [bold(text, 'brand')], flex: 'path' }],
    right: item.file === '' ? [] : [button('tests-helix', 'helix (e)', 'brand', tests.actions.helix.run)],
  })

  switch (item.kind) {
    case 'file':
      return [
        head(item.file === '' ? '(sem arquivo)' : item.file),
        ...item.tests.map((test): Line => {
          const [mark, tone] = markOf(test)

          return { cells: [{ segs: [seg(`${mark} `, tone), seg(test.nome)], flex: 'end' }], right: test.ms === null ? [] : [cell(seg(durationText(test.ms), 'dim'))] }
        }),
      ]
    case 'test': {
      const { test } = item
      const [mark, tone] = markOf(test)

      return [
        head(item.file),
        ...paragraph(`${mark} ${test.nome}${test.ms === null ? '' : ` · ${durationText(test.ms)}`}`, width, tone),
        ...(test.estado === 'falhou' ? [BLANK, ...test.mensagem.split('\n').flatMap(line => paragraph(line, width))] : []),
      ]
    }
    case 'coverage': {
      const ranges = item.coverage.sem_cobertura

      return [
        head(item.file),
        textLine(`${pctText(item.coverage.pct)} das linhas`),
        ...(ranges === null
          ? paragraph('o formato de cobertura deste runner não traz as linhas', width, 'dim')
          : ranges.length === 0
            ? [textLine('nenhuma linha sem cobertura', 'ok')]
            : paragraph(`linhas sem cobertura: ${rangesText(ranges)}`, width, 'warn')),
      ]
    }
    case 'slow':
      return [head(item.file), ...paragraph(item.slow.nome, width), textLine(durationText(item.slow.ms), 'warn')]
    case 'flaky':
      return [
        head(item.file),
        ...paragraph(item.flaky.nome, width),
        ...paragraph(`${item.flaky.passou} passaram · ${item.flaky.falhou} falharam, nas 10 execuções completas mais recentes em que rodou`, width, 'warn'),
      ]
    case 'spec':
      return [head(item.file === '' ? item.spec.nome : item.file), textLine(specCount(item.spec), 'dim'), ...scenarioLines(item.spec, width, '')]
  }
}
