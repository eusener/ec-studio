// files/view.ts: o que a aba Arquivos mostra.
import type { DrawContext } from '../core.ts'
import { FILE_ICONS, ICON } from '../icons.ts'
import { bold, button, cell, filterLine, paragraph, seg, textLine, warning } from '../pane/lines.ts'
import type { Line } from '../pane/lines.ts'
import type { Ui } from '../pane/ui.ts'
import { join } from '../paths.ts'
import { sizeText } from '../repo.ts'
import type { Preview } from '../repo.ts'
import type { Repo } from '../types.ts'
import { fileBadge, folderBadge } from './badges.ts'
import type { Badge } from './badges.ts'
import { matches } from './state.ts'
import type { Files } from './state.ts'

const badgeCell = (badge: Badge | undefined) => (badge === undefined ? [] : [cell(bold(badge.mark, badge.tone))])

export const previewLines = (preview: Preview | undefined, width: number): Line[] => {
  if (preview === undefined) return []
  const head: Line = {
    cells: [{ segs: [bold(preview.path, 'brand')], flex: 'path' }],
    right: [cell(seg(sizeText(preview.size), 'dim'))],
  }

  if (preview.kind !== 'text') {
    const told = {
      binary: `arquivo binário, ${sizeText(preview.size)}`,
      large: `arquivo grande demais para o preview: ${sizeText(preview.size)}`,
      missing: 'o arquivo não existe mais',
    }[preview.kind]

    return [head, ...paragraph(told, width, 'warn')]
  }
  const digits = String(preview.lines.length).length

  return [
    head,
    ...preview.lines.map((text, at): Line => ({
      cells: [{ segs: [seg(`${String(at + 1).padStart(digits)} `, 'dim'), seg(text)], flex: 'end' }],
    })),
  ]
}

export const filesLines = (files: Files, repo: Repo, ui: Ui, on: DrawContext): Line[] => {
  if (files.reading()) {
    return [
      { cells: [button('file-back', `${ICON.back} voltar (h)`, 'dim', () => files.back()?.())], right: [button('file-helix', 'helix (e)', 'brand', files.actions.helix.run)] },
      ...previewLines(files.preview(), on.width),
    ]
  }
  const entries = files.entries()
  const filter = ui.state.filter
  const shown = (entries ?? []).filter(entry => matches(filter, entry.name))

  return [
    { cells: [{ segs: [seg(`${ICON.folder} `, 'brand'), bold(`/${files.dir()}`)], flex: 'path' }] },
    ...filterLine(filter, () => ui.set({ filter: '', cursor: '' })),
    ...(files.dir() === '' ? [] : [{ cells: [{ key: 'dir-up', press: files.up, segs: [seg('..', 'dim')] }] }]),
    ...(entries === undefined
      ? warning('não deu para ler esta pasta', 'ela não existe mais ou não há permissão', files.dir() === '' ? 'r atualiza' : 'h volta', on.width)
      : entries.length === 0
        ? [textLine('  pasta vazia', 'dim')]
        : shown.length === 0
          ? [textLine(`  nada com «${filter}»; f troca o filtro`, 'dim')]
          : []),
    ...shown.map((entry): Line => {
      const path = join(files.dir(), entry.name).replace(/^\//, '')

      if (entry.isDir) {
        return {
          cells: [{ key: `dir:${entry.name}`, press: () => files.go(path), segs: [seg(`${ICON.folder} `, 'brand'), seg(entry.name)], flex: 'end' }],
          right: badgeCell(folderBadge(path, repo.changes, repo.ignored)),
        }
      }
      const [icon, tone] = FILE_ICONS[entry.name.slice(entry.name.lastIndexOf('.') + 1).toLowerCase()] ?? [ICON.file, 'dim']
      const badge = fileBadge(path, repo.changes, repo.ignored)

      return {
        cells: [{ key: `file:${entry.name}`, press: () => files.press(path), segs: [seg(`${icon} `, tone), seg(entry.name, badge?.mark === 'I' ? 'dim' : 'fg')], flex: 'end' }],
        right: badgeCell(badge),
      }
    }),
  ]
}
