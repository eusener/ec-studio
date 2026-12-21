// spec/markdown.ts: um documento Markdown nas linhas do painel.
import { ICON } from '../icons.ts'
import { bold, seg, textLine } from '../pane/lines.ts'
import type { Line, Seg } from '../pane/lines.ts'
import { textWidth, truncate } from '../ui-kit.ts'
import type { ToneName } from '../ui-kit.ts'

const INLINE = /`([^`]+)`|\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g

/** Código, negrito e links no meio do texto. */
const inline = (text: string, tone: ToneName, isBold = false): Seg[] => {
  const made: Seg[] = []
  const put = (part: string, how: ToneName, strong = isBold) => {
    if (part !== '') made.push(strong ? bold(part, how) : seg(part, how))
  }
  let at = 0

  for (const hit of text.matchAll(INLINE)) {
    const [all, code, strong, label, url] = hit
    put(text.slice(at, hit.index), tone)
    if (code !== undefined) put(code, 'note')
    else if (strong !== undefined) made.push(...inline(strong, tone, true))
    else {
      put(label ?? '', 'link')
      if (label !== url) put(` (${url})`, 'dim', false)
    }
    at = hit.index + all.length
  }
  put(text.slice(at), tone)

  return made
}

/** Quebra os pedaços em palavras, sem perder o estilo de cada um. */
const wrap = (segs: readonly Seg[], width: number, head: readonly Seg[] = [], rest = ''): Line[] => {
  const room = Math.max(8, width - textWidth(rest))
  const rows: Seg[][] = [[]]
  let used = 0
  /** Pedaços vizinhos do mesmo estilo viram um só. */
  const push = (one: Seg, size: number) => {
    const row = rows.at(-1)!
    const last = row.at(-1)
    if (last !== undefined && last.tone === one.tone && last.bold === one.bold) row[row.length - 1] = { ...last, text: last.text + one.text }
    else row.push(one)
    used += size
  }
  const next = () => {
    rows.push([])
    used = 0
  }
  /** Uma palavra pode atravessar pedaços: `**a**b` não se separa. */
  const words: Seg[][] = []
  let isOpen = false
  for (const one of segs) {
    for (const text of one.text.split(/(\s+)/)) {
      if (text === '') continue
      const isSpace = /^\s/.test(text)
      if (isSpace || !isOpen) words.push([])
      words.at(-1)?.push({ ...one, text })
      isOpen = !isSpace
    }
  }

  for (const word of words) {
    const size = word.reduce((sum, part) => sum + textWidth(part.text), 0)
    const isSpace = /^\s/.test(word[0]?.text ?? '')
    if (used > 0 && used + size > room) {
      next()
      if (isSpace) continue
    }
    if (isSpace && used === 0 && rows.length > 1) continue
    if (size <= room) {
      for (const part of word) push(part, textWidth(part.text))
      continue
    }
    for (const part of word) {
      for (const char of part.text) {
        if (used + textWidth(char) > room) next()
        push({ ...part, text: char }, textWidth(char))
      }
    }
  }

  // Um pedaço vazio ocuparia uma coluna na tela.
  const indent = rest === '' ? [] : [seg(rest)]

  return rows.map((row, at): Line => ({ cells: [{ segs: [...(at === 0 ? head : indent), ...row], flex: 'end' }] }))
}

const draw = (text: string, width: number): Line[] => {
  const lines = text.split('\n')
  const close = lines[0] === '---' ? lines.indexOf('---', 1) : -1
  let fence = ''

  return lines.flatMap((line, at): Line[] => {
    const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1]
    if (at <= close) return [textLine(line === '---' ? '─'.repeat(width) : line, 'dim')]
    if (fence !== '') {
      if (mark !== undefined && mark.startsWith(fence)) {
        fence = ''

        return [textLine('╰─', 'dim')]
      }

      return [{ cells: [{ segs: [seg('│ ', 'dim'), seg(line, 'note')], flex: 'end' }] }]
    }
    if (mark !== undefined) {
      fence = mark

      return [textLine(`╭─ ${line.trim().slice(mark.length)}`.trimEnd(), 'dim')]
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) return [textLine('─'.repeat(width), 'dim')]
    const heading = /^#{1,6}\s+(.*?)\s*#*$/.exec(line)
    if (heading !== null) return wrap(inline(heading[1] ?? '', 'brand', true), width)
    const quote = /^\s*>\s?(.*)$/.exec(line)
    if (quote !== null) return wrap(inline(quote[1] ?? '', 'fg'), width, [seg('│ ', 'dim')], '  ')
    const item = /^(\s*)([-*+]|\d+[.)])\s+(?:\[([ xX])\]\s+)?(.*)$/.exec(line)
    if (item !== null) {
      const [, indent = '', bullet = '', box, words = ''] = item
      const isDone = box !== undefined && box !== ' '
      const sign = box === undefined ? (/\d/.test(bullet) ? bullet : '•') : isDone ? ICON.check : ICON.open
      const head = [seg(`${indent}${sign} `, box === undefined ? 'brand' : isDone ? 'ok' : 'warn')]

      return wrap(inline(words, isDone ? 'dim' : 'fg'), width, head, ' '.repeat(indent.length + textWidth(sign) + 1))
    }
    // Uma tabela quebrada em linhas não se lê: cada linha dela fica inteira, ou cortada.
    if (/^\s*\|/.test(line)) return [textLine(truncate(line.trim(), width), /^[\s|:-]+$/.test(line) ? 'dim' : 'fg')]
    if (/^\s*<!--/.test(line)) return wrap([seg(line, 'dim')], width)

    return wrap(inline(line, 'fg'), width)
  })
}

let last: { text: string; width: number; lines: Line[] } | undefined

/** As linhas do documento; o mesmo texto na mesma largura não se desenha de novo. */
export const markdownLines = (text: string, width: number): Line[] => {
  if (last?.text !== text || last.width !== width) last = { text, width, lines: draw(text, width) }

  return last.lines
}
