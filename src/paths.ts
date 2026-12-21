// paths.ts: path and text helpers.
export const basename = (path: string): string => path.split('/').filter(Boolean).pop() ?? path
export const dirname = (path: string): string => path.split('/').slice(0, -1).join('/')
export const join = (root: string, rest: string): string => (rest === '' ? root : `${root}/${rest}`)
export const shellQuote = (text: string): string => `'${text.replaceAll("'", `'\\''`)}'`
export const firstLine = (text: string): string => text.trim().split('\n')[0] ?? ''
/** A primeira linha de um erro; o `To <url>` que o push escreve antes dele não diz nada. */
export const errorLine = (text: string): string => firstLine(text.split('\n').filter(line => !/^To \S+$/.test(line)).join('\n'))
