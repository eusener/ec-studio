// tests/manual-base.ts: o ec-studio inteiro sobre um `Host` de memória, com um manual e um GitHub (ou
// GitLab) de mentira e o relógio na mão do teste. As teclas entram por `studio.press`, e a tela sai das linhas.
import { createRoot } from 'solid-js'

import type { Ran } from '../src/exec.ts'
import type { Screen } from '../src/pane/window.ts'
import type { ManualModule, ManualPanel } from '../src/project/manual.ts'
import { createStudio } from '../src/studio.ts'
import { later } from './base.ts'
import { fakeHost } from './host-fake.ts'

export const module = (num: string, more: Partial<ManualModule> = {}): ManualModule => ({
  num, titulo: `Módulo ${num}`, arquivo: `${num}-mod.html`, alteracoes: 0, alterados: [], desatualizado: false, pendente: false, problemas: {}, avisos: [], ...more,
})
const URGENCIES = ['Crítica', 'Alta', 'Média', 'Baixa']
export const manual = (modulos: ManualModule[], more: Partial<ManualPanel> = {}): ManualPanel => ({
  raiz: '/app',
  modulos,
  criticos: modulos.flatMap(one => (one.problemas.Crítica ?? []).map(problem => ({ ...problem, modulos: [one.num] }))),
  benchmarks: [],
  contagem: Object.fromEntries(URGENCIES.map(name => [name, modulos.reduce((sum, one) => sum + (one.problemas[name]?.length ?? 0), 0)])),
  cobertura: { total: 0, grupos: [] },
  validacao: { erros: [], avisos: [] },
  ...more,
})
export const problem = (txt: string, evid = 'src/a.ts:1') => ({ txt, evid })

type HubIssue = { number: number; title: string; body: string; labels: string[]; isOpen: boolean }
export type HubCall = { argv: string[]; body: string }
type Answer = Partial<Ran> | undefined | Promise<Partial<Ran> | undefined>

/** Um provedor que guarda o que se cria nele. `on` responde no lugar dele quando devolve algo. */
export const fakeHub = (kind: 'github' | 'gitlab' = 'github') => {
  const hub = {
    kind,
    issues: [] as HubIssue[],
    labels: [] as string[],
    calls: [] as HubCall[],
    next: 41,
    on: undefined as ((call: HubCall, words: string) => Answer) | undefined,
    count: (start: string) => hub.calls.filter(one => one.argv.join(' ').startsWith(start)).length,
    /** As criações pedidas, com o que cada uma levou. */
    created: () => hub.calls.filter(one => one.argv[1] === 'issue' && one.argv[2] === 'create').map(one => ({
      title: flag(one.argv, '--title='), labels: one.argv.filter(word => word.startsWith('--label=')).map(word => word.slice(8)), body: one.body,
    })),
    seed: (number: number, body: string, isOpen = true) => void hub.issues.push({ number, title: `Issue ${number}`, body, labels: ['manual-tecnico'], isOpen }),
  }

  return hub
}
export type Hub = ReturnType<typeof fakeHub>
const flag = (argv: readonly string[], name: string): string => argv.find(word => word.startsWith(name))?.slice(name.length) ?? ''
const json = (value: unknown): Partial<Ran> => ({ stdout: JSON.stringify(value) })

const answerGitHub = (hub: Hub, { argv, body }: HubCall): Partial<Ran> => {
  const words = argv.slice(1, 3).join(' ')
  const isAll = argv.includes('--state') && argv[argv.indexOf('--state') + 1] === 'all'

  switch (words) {
    case 'repo set-default': return {}
    case 'repo view': return json({ nameWithOwner: 'acme/app', hasIssuesEnabled: true, url: 'https://github.com/acme/app' })
    case 'issue list':
      return json(hub.issues.filter(one => isAll ? one.labels.includes('manual-tecnico') : one.isOpen).map(one => ({
        number: one.number, title: one.title, body: one.body, state: one.isOpen ? 'OPEN' : 'CLOSED', labels: one.labels.map(name => ({ name })), updatedAt: '2026-12-01T10:00:00Z', url: '', createdAt: '2020-01-01T00:00:00Z',
      })))
    case 'label list': return json(hub.labels.map(name => ({ name })))
    case 'label create': return (hub.labels.push(argv[3] ?? ''), {})
    case 'issue create': return { stdout: `https://github.com/acme/app/issues/${make(hub, argv, body)}\n` }
  }

  return { exitCode: 97, stderr: `comando não previsto: ${argv.join(' ')}` }
}
const answerGitLab = (hub: Hub, { argv, body }: HubCall): Partial<Ran> => {
  switch (argv.slice(1, 3).join(' ')) {
    case 'auth status': return {}
    case 'repo view': return json({ path_with_namespace: 'acme/app', issues_enabled: true })
    case 'issue list':
      return json(hub.issues.filter(one => argv.includes('--all') ? one.labels.includes('manual-tecnico') : one.isOpen).map(one => ({
        iid: one.number, title: one.title, description: one.body, state: one.isOpen ? 'opened' : 'closed', labels: one.labels, updated_at: '2026-12-01T10:00:00Z',
      })))
    case 'label list': return json(hub.labels.map(name => ({ name })))
    case 'label create': return (hub.labels.push(flag(argv, '--name=')), {})
    case 'issue create': return { stdout: `https://gitlab.com/acme/app/-/issues/${make(hub, argv, body)}\n` }
  }

  return { exitCode: 97, stderr: `comando não previsto: ${argv.join(' ')}` }
}
const make = (hub: Hub, argv: readonly string[], body: string): number => {
  const number = hub.next++
  hub.issues.push({ number, title: flag(argv, '--title='), body, labels: argv.filter(word => word.startsWith('--label=')).map(word => word.slice(8)), isOpen: true })

  return number
}

export type Given = {
  panel?: ManualPanel
  /** Responde às chamadas ao manual.py no lugar do padrão. */
  python?: (argv: readonly string[]) => Answer
  hub?: Hub
  files?: Record<string, string>
  /** As changes ativas, para o OpenSpec listar; o INTENT.md delas vem em `files`. */
  changes?: readonly string[]
  draft?: string
  size?: { width: number; height: number }
  /** No painel ao lado da conversa, e não no Workbench. */
  isDocked?: boolean
}

export const open = async ({ panel, python, hub = fakeHub(), files = {}, changes, draft, isDocked = false, size = { width: isDocked ? 60 : 120, height: 200 } }: Given = {}) => {
  const state = { panel, python, isRoute: !isDocked, isFocused: true }
  const calls: string[][] = []
  const opened: string[] = []
  const fake = fakeHost({ files: { '/app/a.ts': 'x', '/app/openspec/changes/add-export/tasks.md': '- [ ] 1', ...files }, ...(draft === undefined ? {} : { draft }) })
  const answer = async (argv: readonly string[]): Promise<Partial<Ran>> => {
    const [name = ''] = argv
    if (name === 'python3') {
      const told = await state.python?.(argv)
      if (told !== undefined) return told
      if (argv.includes('painel')) return state.panel === undefined ? { exitCode: 2, stderr: 'manual_tecnico/ não encontrado' } : json(state.panel)

      return {}
    }
    if (name === 'git') {
      const words = argv.filter(one => one !== '--literal-pathspecs').join(' ')
      if (words.includes('--show-toplevel')) return { stdout: '/app\n' }
      if (words === 'git remote') return { stdout: 'origin\n' }
      if (words.includes('remote get-url')) return { stdout: `https://${hub.kind}.com/acme/app.git\n` }

      return {}
    }
    if (name === 'gh' || name === 'glab') {
      const file = flag(argv, '--body-file=')
      const call = { argv: [...argv], body: file === '' ? flag(argv, '--description=') : (fake.files.get(file) ?? '') }
      hub.calls.push(call)

      return (await hub.on?.(call, argv.join(' '))) ?? (hub.kind === 'github' ? answerGitHub : answerGitLab)(hub, call)
    }

    if (name === 'openspec' && changes !== undefined) {
      return argv[1] === 'list' ? json({ root: { path: '/app' }, changes: changes.map(one => ({ name: one, completedTasks: 0, totalTasks: 1, status: 'in-progress' })) }) : json({ changes: [] })
    }

    return name === 'openspec' ? { exitCode: 1, stderr: 'sem openspec' } : {}
  }
  fake.host.process.run = async argv => {
    calls.push([...argv])

    return { exitCode: 0, stdout: '', stderr: '', ...(await answer(argv)) }
  }
  fake.host.openUrl = async url => void opened.push(url)
  const screen: Screen = {
    hasPanel: true, isRoute: () => state.isRoute, width: () => 200, openPanel: () => true, closePanel: () => undefined, focusPrompt: () => undefined,
    hasTerminal: () => false, openRoute: () => undefined, leaveRoute: () => undefined, chord: () => '^x j',
  }
  const start = () =>
    createRoot(dispose => {
      const studio = createStudio(fake.host, screen)
      studio.setSize(size)
      if (isDocked) {
        studio.win.mounted({
          name: 'ec-studio', width: size.width, presentation: 'panel', get focused() { return state.isFocused }, focus: () => undefined, toggleFullscreen: () => undefined,
        })
      }

      return { studio, dispose }
    })
  let on = start()
  later(() => (on.studio.stop(), on.dispose()))
  const settle = async () => {
    for (let turn = 0; turn < 40; turn++) await fake.tick(0)
  }
  const lineText = (line: { cells: readonly { segs: readonly { text: string }[]; key?: string }[]; right?: readonly { segs: readonly { text: string }[] }[] }) =>
    [...line.cells, ...(line.right ?? [])].map(one => one.segs.map(part => part.text).join('')).join(' ').trimEnd()
  const text = () => on.studio.lines().map(lineText).join('\n')

  await settle()

  return {
    get studio() {
      return on.studio
    },
    fake,
    hub,
    state,
    calls,
    opened,
    settle,
    text,
    /** O texto sem as quebras que a largura dá. */
    words: () => text().replace(/\s+/g, ' '),
    detail: () => on.studio.detail().map(lineText).join('\n'),
    hint: (key: string) => on.studio.hints().find(one => one.key === key)?.label,
    toasts: fake.toasts,
    key: async (...names: string[]) => {
      for (const name of names) {
        void on.studio.press(name)
        await settle()
      }
    },
    /** O Enter de um campo aberto. */
    enter: async (typed: string) => {
      void on.studio.ui.submitField(typed)
      await settle()
    },
    fieldText: () => {
      const id = on.studio.ui.field()?.id ?? ''

      return on.studio.ui.drafts.get(id) ?? ''
    },
    tick: async (ms: number) => {
      await fake.tick(ms)
      await settle()
    },
    /** Descarrega e carrega o plugin, como o OpenCode ao recarregar. */
    reload: async () => {
      on.studio.stop()
      on.dispose()
      on = start()
      await settle()
    },
  }
}
export type Opened = Awaited<ReturnType<typeof open>>

/** Na sub-aba Manual. */
export const onManual = async (given: Given = {}) => {
  const made = await open(given)
  await made.key('5', ']')

  return made
}
/** Na sub-aba Issues. */
export const onIssues = async (given: Given = {}) => {
  const made = await open(given)
  await made.key('4', '[')

  return made
}
/** Na lista de problemas do manual. */
export const onProblems = async (given: Given = {}) => {
  const made = await onIssues(given)
  await made.key('m')

  return made
}

/** Oito problemas, dois de cada urgência, em dois módulos. */
export const EIGHT = manual(['01', '02'].map(num => module(num, { problemas: Object.fromEntries(URGENCIES.map(name => [name, [problem(`${name} do ${num}`)]])) })))
