// project/manual-view.ts: a sub-aba Manual: os críticos, os módulos, o código sem módulo, os benchmarks
// e a validação. O detalhe da linha do cursor vem embaixo dela; no Workbench, inteiro, à direita.
import type { DrawContext } from '../core.ts'
import { ICON } from '../icons.ts'
import { BLANK, bold, button, buttonRows, cell, paragraph, seg, textLine, title, warning } from '../pane/lines.ts'
import type { Line, Seg } from '../pane/lines.ts'
import type { Ui } from '../pane/ui.ts'
import { homePath } from '../ui-kit.ts'
import type { ToneName } from '../ui-kit.ts'
import { NO_PYTHON, costOf, itemOf, messagesOf, pageOf, updateOf } from './manual.ts'
import type { Item, ManualModule, ManualPanel } from './manual.ts'
import type { Project } from './state.ts'

/** Os críticos à mostra na lista, e as linhas do detalhe embaixo do cursor. */
const MAX_CRITICALS = 5
const DETAIL_LINES = 10
const URGENCIES: readonly (readonly [string, ToneName])[] = [['Crítica', 'bad'], ['Alta', 'warn'], ['Média', 'note'], ['Baixa', 'dim']]

const countOf = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`

const moduleState = (module: ManualModule): Seg[] => {
  if (module.pendente) return [seg('ainda não analisado', 'warn')]
  if (module.alteracoes === null) return [seg('? alterados', 'warn')]
  if (module.alteracoes === 0) return [seg('em dia', 'ok')]
  const changed = countOf(module.alteracoes, 'alterado', 'alterados')

  return module.desatualizado ? [seg(`${changed} · `, 'warn'), bold('DESATUALIZADO', 'bad')] : [seg(changed, 'dim')]
}

type Told = readonly [text: string, tone: ToneName]
/** O que há por baixo de uma linha. */
const toldOf = (item: Item): Told[] => {
  switch (item.kind) {
    case 'mod': {
      const { module } = item
      const told: Told[] = [
        ...(module.pendente ? [['ainda não analisado: u gera a página', 'dim'] as const] : []),
        ...URGENCIES.flatMap(([urgency, tone]) =>
          (module.problemas[urgency] ?? []).map((one): Told => [`${urgency}: ${one.txt}${one.evid === '' ? '' : ` · ${one.evid}`}`, tone]),
        ),
        ...module.avisos.map((text): Told => [`! ${text}`, 'warn']),
        ...(module.alterados.length === 0 ? [] : [[`alterados desde a análise (${module.alterados.length}):`, 'dim'] as const]),
        ...module.alterados.map((one): Told => [`  ${one.lado}/${one.arquivo}`, 'fg']),
      ]

      return told.length > 0 ? told : [['nenhum problema, e nada alterado desde a análise', 'ok']]
    }
    case 'cob':
      return item.group.arquivos.map((file): Told => [file, 'fg'])
    case 'bench':
      return [[item.bench.resumo, 'fg'], ...item.bench.destaques.map((text): Told => [`● ${text}`, 'ok'])]
    case 'crit':
      return [[item.critical.txt, 'fg'], [`evidência: ${item.critical.evid || '—'}`, 'dim'], [`módulos: ${item.critical.modulos.join(', ')}`, 'dim']]
    case 'val': {
      const { txt, arquivo, linha } = item.message

      return [[txt, item.isError ? 'bad' : 'warn'], ...(arquivo ? [[`${arquivo}${linha ? `:${linha}` : ''}`, 'dim'] as const] : [])]
    }
  }
}

const underLines = (item: Item | undefined, width: number): Line[] => {
  const all = item === undefined ? [] : toldOf(item).flatMap(([text, tone]) => paragraph(text, width, tone, '    '))

  return all.length <= DETAIL_LINES ? all : [...all.slice(0, DETAIL_LINES - 1), textLine(`    … +${all.length - DETAIL_LINES + 1} (no Workbench, tudo)`, 'dim')]
}

const dataLines = (project: Project, ui: Ui, data: ManualPanel, on: DrawContext): Line[] => {
  const cursor = ui.cursor()
  const row = (key: string, segs: readonly Seg[], right: readonly Seg[] = []): Line[] => [
    { cells: [{ key, press: () => project.openPage(pageOf(data, itemOf(data, key))), segs, flex: 'end' }], ...(right.length === 0 ? {} : { right: [cell(...right)] }) },
    ...(!on.wide && cursor === key ? underLines(itemOf(data, key), on.width) : []),
  ]
  const section = (icon: string, name: string, tone: ToneName, rows: Line[], count?: string): Line[] =>
    rows.length === 0 ? [] : [BLANK, title(icon, name, tone, count), ...rows]
  const { criticos, modulos, cobertura, benchmarks, contagem, validacao } = data
  const messages = messagesOf(data)
  const { errors, warnings } = { errors: validacao.erros.length, warnings: validacao.avisos.length }
  const { actions } = project

  return [
    {
      cells: [
        {
          segs: [
            bold(countOf(criticos.length, 'crítico', 'críticos'), criticos.length > 0 ? 'bad' : 'dim'),
            seg(` · ${contagem.Alta ?? 0} alta · ${contagem.Média ?? 0} média · ${contagem.Baixa ?? 0} baixa`, 'dim'),
          ],
          flex: 'end',
        },
      ],
    },
    ...section(ICON.warn, 'Críticos', 'bad', [
      ...criticos.slice(0, MAX_CRITICALS).flatMap((one, at) => row(`crit:${at}`, [seg('● ', 'bad'), seg(one.txt)], [seg(one.modulos.join(', '), 'dim')])),
      ...(criticos.length > MAX_CRITICALS ? [textLine(`  +${criticos.length - MAX_CRITICALS}`, 'dim')] : []),
    ]),
    BLANK,
    title(ICON.stack, 'Módulos', 'link', String(modulos.length)),
    ...(modulos.length === 0 ? [textLine('  nenhum módulo ainda; n propõe um', 'dim')] : []),
    ...modulos.flatMap(one => row(`mod:${one.num}`, [seg(`${one.num} `, 'link'), seg(one.titulo)], moduleState(one))),
    ...section(ICON.folder, `Sem módulo (${cobertura.total})`, 'warn', cobertura.grupos.flatMap(one =>
      row(`cob:${one.grupo}`, [seg(one.grupo), seg(` · ${countOf(one.arquivos.length, 'arquivo', 'arquivos')}`, 'dim')]),
    )),
    ...section(ICON.bolt, 'Benchmarks', 'link', benchmarks.flatMap(one => row(`bench:${one.arquivo}`, [seg(`${one.data} `, 'dim'), seg(one.titulo)]))),
    BLANK,
    title(ICON.valid, `Validação · ${countOf(errors, 'erro', 'erros')} · ${countOf(warnings, 'aviso', 'avisos')}`, errors > 0 ? 'bad' : warnings > 0 ? 'warn' : 'ok'),
    ...messages.flatMap(({ message, isError }, at) => {
      const where = message.arquivo ? `${message.arquivo}${message.linha ? `:${message.linha}` : ''} · ` : ''

      return row(`val:${at}`, [seg(isError ? '✕ ' : '! ', isError ? 'bad' : 'warn'), seg(where, 'dim'), seg(message.txt)])
    }),
    BLANK,
    // Um botão tem o cursor nele: não fala do módulo de uma linha.
    ...buttonRows(
      [
        button('manual-update', updateOf(data, undefined).label, 'fg', project.updateOutdated),
        button('manual-new', actions['new-module'].label(), 'fg', actions['new-module'].run),
        button('manual-bench', 'benchmark', 'fg', actions.benchmark.run),
        button('manual-index', actions.index.label(), ui.state.armed === 'manual-index' ? 'warn' : 'fg', actions.index.run),
        button('manual-open', 'abrir o índice', 'fg', () => project.openPage(pageOf(data, undefined))),
      ],
      on.width,
    ),
  ]
}

export const manualLines = (project: Project, ui: Ui, home: string | undefined, on: DrawContext): Line[] => {
  const { result, isLoading, isStale } = project.manual()
  const root = result?.kind === 'ok' ? `${homePath(result.data.raiz, home)}/manual_tecnico` : ''
  const head: Line[] = [
    title(ICON.file, `Manual Técnico${isLoading ? ` ${ICON.spin}` : ''}`, 'brand'),
    ...(root === '' ? [] : [{ cells: [{ segs: [seg(root, 'dim')], flex: 'path' as const }] }]),
    ...(isStale ? paragraph(`${ICON.warn} a leitura não terminou · r tenta de novo`, on.width, 'warn') : []),
    ...(ui.state.armed === 'manual-index' ? [textLine(`${ICON.warn} ${ui.state.armedBy} de novo regenera o índice`, 'warn')] : []),
  ]
  if (result === undefined) return [...head, ...(isStale ? [] : [textLine('lendo o manual…', 'dim')])]

  switch (result.kind) {
    case 'none':
      return [
        ...head,
        ...paragraph('Este projeto não tem Manual Técnico', on.width),
        { cells: [button('manual-create', 'c criar manual', 'brand', project.actions.create.run)] },
        ...paragraph(`O pedido propõe a configuração e os módulos, e espera a sua confirmação. As páginas vêm depois: cada módulo ${costOf(1)}.`, on.width, 'dim'),
      ]
    case 'no-python': return [...head, ...warning(NO_PYTHON, '', 'instale-o e tecle r', on.width)]
    case 'failed': return [...head, ...warning(result.error, '', 'r tenta de novo', on.width)]
    case 'ok': return [...head, ...dataLines(project, ui, result.data, on)]
  }
}

export const manualDetail = (project: Project, width: number): Line[] => {
  const item = project.item()

  return item === undefined ? [] : toldOf(item).flatMap(([text, tone]) => paragraph(text, width, tone))
}
