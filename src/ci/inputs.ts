// ci/inputs.ts: os inputs de um disparo manual, lidos do arquivo do workflow. Sem biblioteca de YAML:
// só o bloco `on.workflow_dispatch.inputs`, pela indentação, no formato que o GitHub documenta. O que
// foge dele (âncoras, `{}`, textos de várias linhas, tabulações) vira campos livres, com o motivo.

export type DispatchInput = {
  name: string
  description: string
  type: 'string' | 'choice' | 'boolean' | 'number' | 'environment'
  default: string
  options: string[]
  required: boolean
}
type InputType = DispatchInput['type']

/** O arquivo não aceita disparo; aceita com estes inputs; ou aceita com inputs que não dá para ler. */
export type Dispatch = { kind: 'none' } | { kind: 'inputs'; inputs: DispatchInput[] } | { kind: 'free'; why: string }

type Line = { indent: number; text: string; n: number }

/** Um valor sem as aspas e sem o comentário do fim. */
const scalarOf = (raw: string): string | undefined => {
  const text = raw.trim()

  if (text.startsWith("'")) {
    const end = text.lastIndexOf("'")

    return end > 0 ? text.slice(1, end).replaceAll("''", "'") : undefined
  }
  if (text.startsWith('"')) {
    const end = text.lastIndexOf('"')

    return end > 0 ? text.slice(1, end).replace(/\\(["\\])/g, '$1') : undefined
  }

  return text.replace(/\s+#.*$/, '')
}

/** `chave: valor`, a chave sem aspas; undefined para uma linha que não é isso. */
const keyValue = (text: string): { key: string; value: string } | undefined => {
  const hit = /^(['"]?)([^'":#]+)\1\s*:(?:\s+(.*))?$/.exec(text)

  return hit ? { key: (hit[2] ?? '').trim(), value: (hit[3] ?? '').trim() } : undefined
}

/** As linhas que dizem algo, com a indentação; ou o motivo de não dar para ler. */
const linesOf = (text: string): Line[] | string =>
  text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line, n) => ({ line, n: n + 1 }))
    .filter(({ line }) => line.trim() !== '' && !line.trim().startsWith('#'))
    .map(({ line, n }) => ({ indent: line.length - line.trimStart().length, text: line.trim(), n, tab: /^\s*\t/.test(line) }))
    .reduce<Line[] | string>((all, one) => (typeof all === 'string' ? all : one.tab ? `tabulação na linha ${one.n}` : [...all, one]), [])

/** As linhas embaixo da `at`, enquanto mais fundas que ela. */
const childrenOf = (lines: readonly Line[], at: number): Line[] => {
  const parent = lines[at]
  const out: Line[] = []

  for (let i = at + 1; i < lines.length; i++) {
    const line = lines[i]

    if (line === undefined || parent === undefined || line.indent <= parent.indent) {
      break
    }
    out.push(line)
  }

  return out
}

/** As filhas diretas de um bloco: as da primeira indentação dele. */
const directOf = (block: readonly Line[]): { line: Line; at: number }[] => {
  const indent = block[0]?.indent ?? 0

  return block.map((line, at) => ({ line, at })).filter(({ line }) => line.indent === indent)
}

/** O que foge do formato lido, como o motivo que o painel dá. */
const outOfSubset = (line: Line): string => {
  const kv = keyValue(line.text.replace(/^-\s+/, ''))
  const value = kv?.value ?? line.text.replace(/^-\s*/, '')

  return /^[&*]|\s[&*]\w|<<:/.test(value) || /^[&*]/.test(line.text) || line.text.startsWith('<<')
    ? `âncora ou alias na linha ${line.n}`
    : /^[|>][-+0-9]*$/.test(value)
      ? `texto de várias linhas na linha ${line.n}`
      : /^\{/.test(value)
        ? `bloco entre chaves na linha ${line.n}`
        : ''
}

const TYPES: readonly string[] = ['string', 'choice', 'boolean', 'number', 'environment']

/** Uma lista `[a, b]` de valores simples; undefined para outra coisa. */
const flowList = (value: string): string[] | undefined => {
  const hit = /^\[(.*)\]$/.exec(value.trim())

  if (!hit) {
    return undefined
  }
  const items = (hit[1] ?? '').split(',').map(one => one.trim()).filter(Boolean)

  return items.some(one => /[[\]{}]/.test(one)) ? undefined : items.map(one => scalarOf(one) ?? one)
}

/** Um input, pelas linhas embaixo do nome dele. */
const inputOf = (name: string, block: readonly Line[]): DispatchInput | string => {
  const input: DispatchInput = { name, description: '', type: 'string', default: '', options: [], required: false }

  for (const { line, at } of directOf(block)) {
    const bad = outOfSubset(line)

    if (bad !== '') {
      return bad
    }
    const kv = keyValue(line.text)

    if (kv === undefined) {
      return `linha ${line.n} fora do formato chave: valor`
    }
    const value = scalarOf(kv.value) ?? ''

    if (kv.key === 'options') {
      const flow = kv.value === '' ? undefined : flowList(kv.value)

      if (kv.value !== '' && flow === undefined) {
        return `opções na linha ${line.n} fora do formato de lista`
      }
      const items = flow ?? childrenOf(block, at).map(one => (/^-\s+/.test(one.text) ? scalarOf(one.text.replace(/^-\s+/, '')) : undefined))

      if (items.some(one => one === undefined)) {
        return `opções na linha ${line.n} fora do formato de lista`
      }
      input.options = items as string[]
    } else if (kv.key === 'type') {
      if (!TYPES.includes(value)) {
        return `tipo \`${value}\` desconhecido na linha ${line.n}`
      }
      input.type = value as InputType
    } else if (kv.key === 'description') {
      input.description = value
    } else if (kv.key === 'default') {
      input.default = value
    } else if (kv.key === 'required') {
      input.required = value === 'true'
    } else if (childrenOf(block, at).length > 0) {
      return `chave \`${kv.key}\` com bloco na linha ${line.n}`
    }
  }

  return input
}

/** O bloco `inputs` do `workflow_dispatch`, ou por que não deu para ler. */
const inputsOf = (block: readonly Line[]): Dispatch => {
  const inputs: DispatchInput[] = []

  for (const { line, at } of directOf(block)) {
    const bad = outOfSubset(line)

    if (bad !== '') {
      return { kind: 'free', why: bad }
    }
    const kv = keyValue(line.text)

    if (kv === undefined || kv.value !== '') {
      return { kind: 'free', why: `input na linha ${line.n} fora do formato` }
    }
    const one = inputOf(kv.key, childrenOf(block, at))

    if (typeof one === 'string') {
      return { kind: 'free', why: one }
    }
    inputs.push(one)
  }

  return { kind: 'inputs', inputs }
}

/** O disparo manual do arquivo: o `on:` do nível de cima como valor, lista ou bloco. */
export const dispatchOf = (text: string): Dispatch => {
  const lines = linesOf(text)

  if (typeof lines === 'string') {
    return { kind: 'free', why: lines }
  }
  const on = lines.findIndex(line => line.indent === 0 && /^(['"]?)on\1\s*:/.test(line.text))

  if (on < 0) {
    return { kind: 'none' }
  }
  const value = keyValue(lines[on]?.text ?? '')?.value ?? ''

  if (value !== '') {
    const list = flowList(value) ?? [scalarOf(value) ?? '']

    return list.includes('workflow_dispatch') ? { kind: 'inputs', inputs: [] } : value.startsWith('{') && /workflow_dispatch/.test(value) ? { kind: 'free', why: `bloco entre chaves na linha ${lines[on]?.n}` } : { kind: 'none' }
  }
  const events = childrenOf(lines, on)
  const dispatch = directOf(events).find(({ line }) => keyValue(line.text)?.key === 'workflow_dispatch' || line.text === '- workflow_dispatch')

  if (dispatch === undefined) {
    return { kind: 'none' }
  }
  const under = childrenOf(events, dispatch.at)
  const inputs = directOf(under).find(({ line }) => keyValue(line.text)?.key === 'inputs')

  if (inputs === undefined) {
    const told = keyValue(dispatch.line.text)?.value ?? ''

    return told === '' || told === '{}' || told === 'null' || told === '~' ? { kind: 'inputs', inputs: [] } : { kind: 'free', why: `workflow_dispatch na linha ${dispatch.line.n} fora do formato` }
  }
  const told = keyValue(inputs.line.text)?.value ?? ''

  if (told !== '') {
    return { kind: 'free', why: told.startsWith('{') ? `bloco entre chaves na linha ${inputs.line.n}` : `inputs na linha ${inputs.line.n} fora do formato` }
  }

  return inputsOf(childrenOf(under, inputs.at))
}

/** Por que o valor não serve no input; vazio quando serve. */
export const invalidValue = (input: DispatchInput, value: string): string =>
  input.type === 'choice' && input.options.length > 0 && !input.options.includes(value)
    ? `${input.name} só aceita ${input.options.join(' ou ')}`
    : input.type === 'boolean' && value !== 'true' && value !== 'false'
      ? `${input.name} só aceita true ou false`
      : input.required && value === ''
        ? `${input.name} é obrigatório`
        : ''

/** Campos livres, um `chave=valor` por linha, divididos no primeiro `=`; em `bad`, as linhas sem ele. */
export const freeFields = (text: string): { pairs: [string, string][]; bad: string[] } => {
  const pairs: [string, string][] = []
  const bad: string[] = []

  for (const line of text.split('\n').map(one => one.trim()).filter(Boolean)) {
    const at = line.indexOf('=')

    if (at <= 0) {
      bad.push(line)
    } else {
      pairs.push([line.slice(0, at).trim(), line.slice(at + 1)])
    }
  }

  return { pairs, bad }
}
