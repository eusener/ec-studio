// src/tui.tsx: plugin TUI unificado `ec-studio` para OpenCode v2.
// Combina 5 abas (Arquivos, Diffs, Git & Worktrees, OpenSpec e Projeto) em uma única
// sidebar HUD enxuta + Workbench em 2 colunas + atalhos <leader> sem conflitos.
import { readFile } from 'node:fs/promises'

import { Plugin } from '@opencode/plugin/tui'
import type { TuiPluginContext } from '@opencode/plugin/tui'
import { Show, createEffect, createMemo, createSignal } from 'solid-js'

import { pathExists } from './exec.ts'
import type { Ran } from './exec.ts'
import * as ops from './git.ts'
import {
  SYSTEM,
  buildPrompt,
  cleanMessage,
  gitIn,
  hasConflictMarkers,
  isConflict,
  isStaged,
  readDiff,
  readOperation,
  readStaged,
} from './git.ts'
import { openHelix } from './helix.ts'
import { ICON } from './icons.ts'
import { activityFilePath } from './index.ts'
import {
  EMPTY_ACTIVITY,
  EMPTY_SPEC_DOC,
  EMPTY_SPEC_PROJECT,
  MAX_DOC_CHARS,
  SPEC_REFRESH_MS,
  blockersOf,
  fileLabel,
  forField,
  hashText,
  isRunning,
  readSpecProjectState,
  readTextFile,
  resolveSpecFile,
  toSave,
  validateChange,
  writeTextFile,
} from './openspec.ts'
import { Header, HelpView, Legend } from './pane/chrome.tsx'
import type { KeyHint } from './pane/chrome.tsx'
import { DiffTab } from './pane/diff.tsx'
import { FilesTab } from './pane/files.tsx'
import { GitTab } from './pane/git.tsx'
import { ProjectTab } from './pane/project.tsx'
import { SpecTab } from './pane/spec.tsx'
import { Workbench } from './pane/workbench.tsx'
import { basename, dirname, firstLine, join } from './paths.ts'
import { OVERVIEW_MS, collectOverview, summary } from './project.ts'
import { EMPTY_REPO, EMPTY_VIEW, PLUGIN_ID, REFRESH_MS, TITLE, readFilePreview, readRepoState } from './repo.ts'
import type { FilePreview } from './repo.ts'
import {
  addReconcileFile,
  clearReconcileChange,
  currentSpecChange,
  cursorBranch,
  cursorFile,
  cursorUnstagedPath,
  filesOfArtifact,
  isSpecDocOpen,
  pruneReconcile,
  resolveCursor,
  rowKeysForTab,
  sortSpecChanges,
  stepCursor,
  switchTabState,
  toggleEnds,
  visibleSpecChanges,
} from './state.ts'
import { ENTER_CHORD, SIDEBAR_CHORD, SPEC_SUBS, TABS, WORKBENCH_CHORD, formatChord } from './tabs.ts'
import type {
  Activity,
  Change,
  MergeMode,
  ModeName,
  Overview,
  Repo,
  SpecDoc,
  SpecProject,
  SpecSubTab,
  Tab,
  View,
  Worktree,
} from './types.ts'
import { chip, modeLabel, resolveTone } from './ui-kit.ts'

const CODE_MODE = 'ec-studio-code'

const resolveCwd = (context: TuiPluginContext): string => {
  const fromLocation =
    context.location?.directory ??
    context.location?.project?.directory ??
    context.data.location?.default()?.directory

  return fromLocation && fromLocation.trim() !== '' ? fromLocation : process.cwd()
}

const extractReplyText = (response: unknown): string => {
  if (typeof response === 'string') return response
  if (response === null || typeof response !== 'object') return ''
  const obj = response as Record<string, unknown>

  if (typeof obj.text === 'string') return obj.text
  if (obj.data !== undefined) return extractReplyText(obj.data)
  if (Array.isArray(obj.parts)) {
    return obj.parts
      .map(part => (typeof (part as { text?: unknown }).text === 'string' ? (part as { text: string }).text : ''))
      .filter(Boolean)
      .join('\n')
  }
  if (obj.message !== undefined) return extractReplyText(obj.message)

  return ''
}

const readActivityFile = async (): Promise<Activity> => {
  try {
    const raw = await readFile(activityFilePath(), 'utf8')
    const parsed = JSON.parse(raw) as Partial<Activity>

    if (typeof parsed.change === 'string' && typeof parsed.what === 'string' && typeof parsed.at === 'number') {
      return { change: parsed.change, what: parsed.what, at: parsed.at }
    }
  } catch {
    // No live activity recorded yet.
  }

  return EMPTY_ACTIVITY
}

export default Plugin.define({
  id: PLUGIN_ID,
  setup(context) {
    const [view, setView] = createSignal<View>({ ...EMPTY_VIEW })
    const [repo, setRepo] = createSignal<Repo>({ ...EMPTY_REPO })
    const [overview, setOverview] = createSignal<Overview | null>(null)
    const [specProject, setSpecProject] = createSignal<SpecProject>({ ...EMPTY_SPEC_PROJECT })
    const [specDoc, setSpecDoc] = createSignal<SpecDoc>({ ...EMPTY_SPEC_DOC })
    const [specActivity, setSpecActivity] = createSignal<Activity>({ ...EMPTY_ACTIVITY })
    const [collapsed, setCollapsed] = createSignal<boolean>(context.options?.collapsed === true)
    const [mode, setMode] = createSignal<ModeName>('normal')
    const [preview, setPreview] = createSignal<FilePreview | null>(null)
    const [liveDiff, setLiveDiff] = createSignal<{ path: string; text: string }>({ path: '', text: '' })
    const [workbenchOpen, setWorkbenchOpen] = createSignal<boolean>(false)

    let popMode: (() => void) | undefined
    let lastRoute: { type: string; sessionID?: string; name?: string; data?: Record<string, unknown> } = {
      type: 'home',
    }
    let lastSessionID: string | undefined
    let previewSeq = 0
    let diffSeq = 0
    let refreshing = false
    let refreshAgain = false
    let specRefreshing = false
    let specRefreshAgain = false
    let overviewRunning = false

    const tone = createMemo(() => resolveTone(context.theme))
    const notify = (message: string, variant: 'info' | 'success' | 'warning' | 'error' = 'info') => {
      context.ui.toast.show({ message, variant })
    }
    const patch = (partial: Partial<View>) => {
      setView(current => ({ ...current, ...partial }))
    }

    const rememberRoute = () => {
      const cur = context.ui.router.current()

      if (cur.type !== 'plugin' || cur.name !== PLUGIN_ID) {
        lastRoute = { ...cur }
        const sid = cur.sessionID ?? (typeof cur.data?.sessionID === 'string' ? cur.data.sessionID : undefined)

        if (sid) lastSessionID = sid
      }
    }

    const isWorkbenchActive = (): boolean => {
      const cur = context.ui.router.current()

      return (cur.type === 'plugin' && cur.name === PLUGIN_ID) || workbenchOpen()
    }

    const isCodeActive = (): boolean => {
      const m = mode()

      if (m === 'insert') return false

      return m === 'code' || isWorkbenchActive()
    }

    rememberRoute()

    // ── Derived OpenSpec state ──
    const specAll = createMemo(() => sortSpecChanges(specProject().changes, specActivity()))
    const specVisible = createMemo(() => visibleSpecChanges(specAll(), view().specSub, view().filter))
    const specCurrent = createMemo(() => currentSpecChange(specVisible(), view().specSelected))
    const specDocOpen = createMemo(() => isSpecDocOpen(view(), specDoc(), specCurrent()))
    const pendingReconcile = createMemo(() => {
      const cur = specCurrent()

      return cur === undefined ? [] : (view().reconcile[cur.name] ?? [])
    })

    // ── Cursor ──
    const currentRowKeys = createMemo(() =>
      rowKeysForTab(view(), repo(), specProject(), specVisible(), specCurrent(), specDocOpen()),
    )
    const activeCursorKey = createMemo(() => {
      const v = view()

      if (v.tab === 'spec' && v.specSub === 'changes') {
        const cur = specCurrent()

        return cur === undefined ? '' : `spec-change:${cur.name}`
      }

      return resolveCursor(currentRowKeys().map(key => ({ key })), v.cursor).key
    })

    // ── Mode & Navigation ──
    const enterCode = () => {
      setCollapsed(false)
      if (mode() !== 'code') {
        popMode?.()
        popMode = context.keymap.mode.push(CODE_MODE)
        setMode('code')
      }
    }

    const leaveCode = () => {
      popMode?.()
      popMode = undefined
      setMode('normal')
      patch({ armed: '', help: false })
    }

    const collapsePane = () => {
      leaveCode()
      setCollapsed(true)
    }

    const togglePane = () => {
      if (collapsed()) {
        setCollapsed(false)
        void refreshAll()
        notify('Painel ec-studio aberto.', 'info')
      } else {
        collapsePane()
        notify('Painel ec-studio recolhido.', 'info')
      }
    }

    const openWorkbench = () => {
      rememberRoute()
      setCollapsed(false)
      setWorkbenchOpen(true)
      context.ui.router.navigate({ type: 'plugin', name: PLUGIN_ID })
      enterCode()
      void refreshAll()
    }

    const closeWorkbench = () => {
      setWorkbenchOpen(false)
      leaveCode()
      if (lastSessionID !== undefined) {
        if (context.ui.tabs?.enabled?.() && typeof context.ui.tabs.focus === 'function') {
          context.ui.tabs.focus(lastSessionID)
        }
        context.ui.router.navigate({ type: 'session', sessionID: lastSessionID })

        return
      }
      if (lastRoute.type !== 'plugin' || lastRoute.name !== PLUGIN_ID) {
        context.ui.router.navigate(lastRoute)
      } else {
        context.ui.router.navigate({ type: 'home' })
      }
    }

    const toggleWorkbench = () => {
      if (isWorkbenchActive()) closeWorkbench()
      else openWorkbench()
    }

    const isSpecEditLocked = (): boolean => {
      if (!view().specEditing) return false
      notify(`${ICON.warn} grave ou cancele a edição antes`, 'warning')

      return true
    }

    const switchTab = (tab: Tab, fromGlobalChord = false) => {
      if (isSpecEditLocked()) return
      setCollapsed(false)
      if (fromGlobalChord) {
        enterCode()
      }
      setView(prev => switchTabState(prev, tab))
      void refreshRepo()
      if (tab === 'spec') void refreshSpec()
    }

    const switchSpecSub = (sub: SpecSubTab) => {
      if (isSpecEditLocked()) return
      patch({ specSub: sub, armed: '', cursor: '', filter: '' })
    }

    const cycleSpecSub = (delta: 1 | -1) => {
      const idx = SPEC_SUBS.findIndex(item => item.sub === view().specSub)
      const next = SPEC_SUBS[(Math.max(0, idx) + delta + SPEC_SUBS.length) % SPEC_SUBS.length]

      if (next) switchSpecSub(next.sub)
    }

    // ── Session Prompt Dispatch ──
    const dispatchPrompt = async (text: string, told: string): Promise<void> => {
      const route = context.ui.router.current()
      const sessionID = route.sessionID ?? lastSessionID ?? lastRoute.sessionID

      if (sessionID !== undefined && context.client.session?.prompt !== undefined) {
        try {
          if (isWorkbenchActive()) closeWorkbench()
          await context.client.session.prompt({ sessionID, text })
          notify(`${ICON.agent} ${told}`, 'success')

          return
        } catch (error) {
          notify(`${ICON.warn} ${String(error)}`, 'error')

          return
        }
      }
      if (context.client.session?.create !== undefined && context.client.session?.prompt !== undefined) {
        try {
          const created = await context.client.session.create({
            location: context.location ?? context.data.location?.default(),
          })
          const sid =
            (created as { data?: { id?: string }; id?: string })?.data?.id ?? (created as { id?: string })?.id

          if (sid) {
            setWorkbenchOpen(false)
            leaveCode()
            context.ui.router.navigate({ type: 'session', sessionID: sid })
            await context.client.session.prompt({ sessionID: sid, text })
            notify(`${ICON.agent} ${told}`, 'success')

            return
          }
        } catch (error) {
          notify(`${ICON.warn} ${String(error)}`, 'error')

          return
        }
      }
      await context.ui.dialog.alert({ title: 'ec-studio · Copie para o prompt', message: text })
    }

    // ── Refresh Loops ──
    const refreshRepo = async (): Promise<void> => {
      rememberRoute()
      const curRoute = context.ui.router.current()
      const onRoute = curRoute.type === 'plugin' && curRoute.name === PLUGIN_ID

      if (onRoute !== workbenchOpen()) setWorkbenchOpen(onRoute)
      if (refreshing) {
        refreshAgain = true

        return
      }
      refreshing = true

      try {
        do {
          refreshAgain = false
          const current = view()
          const fresh = await readRepoState(resolveCwd(context), current.dir, current.diffPath)

          if (JSON.stringify(fresh) !== JSON.stringify(repo())) {
            setRepo(fresh)
          }
        } while (refreshAgain)
      } finally {
        refreshing = false
      }
    }

    const loadSpecDoc = async (changeName: string, root: string, files: string[], file: string): Promise<boolean> => {
      const path = resolveSpecFile({ root, files }, file)
      const text = path === undefined ? undefined : await readTextFile(path)

      if (text === undefined) {
        notify(`${ICON.warn} ${file} não existe mais`, 'warning')

        return false
      }
      setSpecDoc({ change: changeName, file, text, hash: hashText(text) })

      return true
    }

    const syncSpecDoc = async (state: SpecProject): Promise<void> => {
      const names = new Set(state.changes.map(change => change.name))
      const chosen = view()

      if (Object.keys(chosen.reconcile).some(name => !names.has(name))) {
        patch({ reconcile: pruneReconcile(chosen.reconcile, names) })
      }
      const shown = specDoc()

      if (shown.file === '') return
      const change = state.changes.find(one => one.name === shown.change)
      const path = change === undefined ? undefined : resolveSpecFile(change, shown.file)
      const text = path === undefined ? undefined : await readTextFile(path)

      if (text === undefined) {
        setSpecDoc({ ...EMPTY_SPEC_DOC })
        if (view().specFile === shown.file) {
          patch({ specFile: '', specEditing: false, specEditConflict: false, specEditBase: '', specDraft: '' })
        }

        return
      }
      const hash = hashText(text)

      if (hash !== shown.hash) setSpecDoc({ ...shown, text, hash })
    }

    const refreshSpec = async (): Promise<void> => {
      if (specRefreshing) {
        specRefreshAgain = true

        return
      }
      specRefreshing = true

      try {
        do {
          specRefreshAgain = false
          const [fresh, latestActivity] = await Promise.all([
            readSpecProjectState(resolveCwd(context)),
            readActivityFile(),
          ])

          if (JSON.stringify(latestActivity) !== JSON.stringify(specActivity())) setSpecActivity(latestActivity)
          if (JSON.stringify(fresh) !== JSON.stringify(specProject())) setSpecProject(fresh)
          if (fresh.isProject) await syncSpecDoc(fresh)
        } while (specRefreshAgain)
      } finally {
        specRefreshing = false
      }
    }

    const refreshOverview = async (): Promise<void> => {
      if (overviewRunning) return
      overviewRunning = true

      try {
        const fresh = await collectOverview(resolveCwd(context))

        if (JSON.stringify(fresh) !== JSON.stringify(overview())) setOverview(fresh)
      } finally {
        overviewRunning = false
      }
    }

    const refreshAll = async (): Promise<void> => {
      await Promise.all([refreshRepo(), refreshSpec(), refreshOverview()])
    }

    // ── Live Workbench Preview & Diff Sync ──
    createEffect(() => {
      const isOpen = workbenchOpen()
      const v = view()
      const r = repo()
      const cur = activeCursorKey()

      if (!isOpen || r.root === '') return
      if (v.tab === 'files') {
        const file = cursorFile({ ...v, cursor: cur })

        if (!file) {
          setPreview(null)

          return
        }
        const seq = ++previewSeq
        void readFilePreview(r.root, file).then(doc => {
          if (seq === previewSeq) setPreview(doc)
        })
      }
    })

    createEffect(() => {
      const isOpen = workbenchOpen()
      const v = view()
      const r = repo()
      const cur = activeCursorKey()

      if (!isOpen || !r.isRepo || r.root === '') return
      let path = ''

      if (v.tab === 'diff') {
        path =
          v.diffPath !== ''
            ? v.diffPath
            : cur.startsWith('diff:')
              ? cur.slice('diff:'.length)
              : (r.changes[0]?.path ?? '')
      } else if (v.tab === 'git') {
        path = cursorFile({ ...v, cursor: cur }) ?? ''
      }

      if (path === '') {
        setLiveDiff({ path: '', text: '' })

        return
      }
      const seq = ++diffSeq
      const ch = r.changes.find(one => one.path === path)
      void readDiff(gitIn(r.root), ch, path).then(text => {
        if (seq === diffSeq) setLiveDiff({ path, text })
      })
    })

    // ── Helpers ──
    const busy = async (line: string, action: () => Promise<void>): Promise<void> => {
      patch({ busy: line })

      try {
        await action()
      } catch (error) {
        notify(`${ICON.warn} ${String(error)}`, 'error')
      } finally {
        patch({ busy: '' })
        await refreshAll()
      }
    }

    const fail = (what: string, ran: Ran): boolean => {
      if (ran.exitCode === 0) return false
      notify(`${ICON.warn} ${what}: ${firstLine(ran.stderr || ran.stdout) || `saiu com ${ran.exitCode}`}`, 'error')

      return true
    }

    const toldConflicts = async (root: string, what: string, ran: Ran): Promise<boolean> => {
      if (ran.exitCode === 0) return false
      if ((await readOperation(gitIn(root), pathExists, root)) !== '') {
        notify(`${ICON.warn} ${what} parou em conflitos: resolva na aba Git`, 'warning')

        return true
      }
      fail(what, ran)

      return true
    }

    const withDialog = async <T,>(fn: () => Promise<T>): Promise<T> => {
      setMode('insert')

      try {
        return await fn()
      } finally {
        setMode(popMode !== undefined ? 'code' : 'normal')
      }
    }

    const selectOption = async <T,>(
      title: string,
      options: Array<{ label: string; value: T; description?: string }>,
    ): Promise<T | undefined> => {
      if (typeof context.ui.dialog.select !== 'function') return undefined
      const picked = await withDialog(() => context.ui.dialog.select({ title, options }))

      return picked === null || picked === undefined ? undefined : picked
    }

    // ── Commit Message Generator (Spec-aware!) ──
    const generateCommitMessage = async (): Promise<string | undefined> => {
      const state = repo()
      const { stat, diff } = await readStaged(gitIn(state.root))

      if (diff.trim() === '' && stat.trim() === '') {
        notify(`${ICON.warn} nada em stage para descrever`, 'warning')

        return undefined
      }
      const sessionApi = context.client.session

      if (sessionApi?.create === undefined || sessionApi?.prompt === undefined) {
        notify(`${ICON.warn} cliente de sessão indisponível; use 'i' para digitar`, 'warning')

        return undefined
      }
      const created = await sessionApi.create({
        location: context.location ?? context.data.location?.default(),
        title: 'ec-studio: commit message',
      })
      const sid =
        (created as { data?: { id?: string }; id?: string })?.data?.id ?? (created as { id?: string })?.id

      if (!sid) {
        notify(`${ICON.warn} não consegui criar sessão auxiliar`, 'warning')

        return undefined
      }
      const activeSpec = specCurrent()
      const specContext =
        activeSpec !== undefined && specProject().isProject
          ? `${activeSpec.name}${activeSpec.intent ? ` (${activeSpec.intent})` : ''}`
          : undefined

      try {
        const reply = await sessionApi.prompt({
          sessionID: sid,
          text: `${SYSTEM}\n\n${buildPrompt(stat, diff, specContext)}`,
        })
        const cleaned = cleanMessage(extractReplyText(reply))

        if (cleaned === '') {
          notify(`${ICON.warn} resposta vazia do modelo`, 'warning')

          return undefined
        }

        return cleaned
      } finally {
        await sessionApi.delete?.({ sessionID: sid }).catch(() => undefined)
      }
    }

    // ── Files, Diffs, Agent & Helix Actions ──
    const openFileInHelix = (relPath: string) => {
      void openHelix(repo().root, relPath, notify, refreshAll)
    }

    const askAgent = async (targetPath?: string) => {
      const state = repo()
      const current = view()
      const file = targetPath ?? cursorFile({ ...current, cursor: activeCursorKey() })

      if (!file) {
        notify(`${ICON.warn} posicione o cursor em um arquivo primeiro`, 'warning')

        return
      }
      const ch = state.changes.find(one => one.path === file)
      const isConflictFile = ch !== undefined && isConflict(ch)
      const defaultPrompt = isConflictFile
        ? `Analise e resolva o conflito de merge no arquivo \`${file}\`, preservando as mudanças necessárias de ambos os lados.`
        : current.tab === 'diff' || (current.tab === 'git' && ch !== undefined)
          ? `Revise o diff atual do arquivo \`${file}\` e aponte riscos, bugs ou melhorias antes do commit.`
          : `Analise o arquivo \`${file}\` e me diga como podemos melhorá-lo.`

      const typed = await withDialog(() =>
        context.ui.dialog.prompt({
          title: `Enviar para o agente · ${basename(file)}`,
          placeholder: 'instrução para o agente',
          initial: defaultPrompt,
          multiline: true,
        }),
      )
      const text = (typed ?? '').trim()

      if (text !== '') await dispatchPrompt(text, `enviado sobre ${basename(file)}`)
    }

    const promptFilter = async () => {
      const title =
        view().tab === 'diff'
          ? 'Filtrar diffs'
          : view().tab === 'spec'
            ? 'Filtrar changes'
            : 'Filtrar arquivos'
      const typed = await withDialog(() =>
        context.ui.dialog.prompt({
          title,
          placeholder: 'trecho do nome (vazio limpa)',
          initial: view().filter,
        }),
      )

      if (typed !== undefined && typed !== null) patch({ filter: typed.trim(), cursor: '' })
    }

    // ── Git & Worktree Actions ──
    const editMessage = async () => {
      const typed = await withDialog(() =>
        context.ui.dialog.prompt({
          title: 'Mensagem do commit',
          placeholder: 'feat(escopo): resumo',
          initial: view().message,
          multiline: true,
        }),
      )

      if (typed !== undefined && typed !== null) patch({ message: typed })
    }

    const doGenerate = () =>
      busy('gerando mensagem…', async () => {
        const staged = repo().changes.filter(ch => !isConflict(ch) && isStaged(ch))

        if (staged.length === 0) {
          notify(`${ICON.warn} nada em stage para descrever`, 'warning')

          return
        }
        const msg = await generateCommitMessage()

        if (msg !== undefined && msg !== '') {
          patch({ message: msg })
          notify(`${ICON.magic} mensagem gerada`, 'success')
        }
      })

    const doCommit = () =>
      busy('commit…', async () => {
        const state = repo()
        const staged = state.changes.filter(ch => !isConflict(ch) && isStaged(ch))

        if (staged.length === 0) {
          notify(`${ICON.warn} nada em stage: marque os arquivos primeiro`, 'warning')

          return
        }
        const message = view().message.trim()

        if (message === '') {
          const generated = await generateCommitMessage()

          if (generated !== undefined && generated !== '') {
            patch({ message: generated })
            notify(`${ICON.magic} mensagem gerada: revise e confirme (c)`, 'info')
          }

          return
        }
        if (!fail('commit', await ops.commit(gitIn(state.root), message))) {
          patch({ message: '' })
          notify(`${ICON.commit} ${firstLine(message)}`, 'success')
        }
      })

    const doPush = () =>
      busy('push…', async () => {
        const state = repo()

        if (!fail('push', await ops.push(gitIn(state.root), state))) {
          notify(`${ICON.push} push de ${state.branch} feito`, 'success')
        }
      })

    const doFetch = () =>
      busy('fetch…', async () => {
        if (!fail('fetch', await ops.fetchAll(gitIn(repo().root)))) notify(`${ICON.fetch} fetch feito`, 'success')
      })

    const doPull = () =>
      busy('pull…', async () => {
        const state = repo()

        if (!state.hasUpstream) {
          notify(`${ICON.warn} ${state.branch} não tem upstream: faça push primeiro`, 'warning')

          return
        }
        if (!(await toldConflicts(state.root, 'pull', await ops.pull(gitIn(state.root))))) {
          notify(`${ICON.pull} pull de ${state.branch} feito`, 'success')
        }
      })

    const runMerge = (branch: string, mode: MergeMode = 'default') =>
      busy(mode === 'squash' ? `squash de ${branch}…` : `merge de ${branch}…`, async () => {
        patch({ armed: '' })
        const state = repo()
        const merged = await ops.merge(gitIn(state.root), branch, mode)

        if (!(await toldConflicts(state.root, 'merge', merged))) {
          notify(
            mode === 'squash'
              ? `${ICON.merge} squash de ${branch} em stage — revise e faça commit (c)`
              : `${ICON.merge} ${branch} entrou em ${state.branch}`,
            'success',
          )
        }
      })

    const doMerge = async (branch: string) => {
      const key = `merge:${branch}`

      if (view().armed !== key) {
        patch({ armed: key })

        return
      }
      await runMerge(branch, 'default')
    }

    const runRebase = (branch: string) =>
      busy(`rebase sobre ${branch}…`, async () => {
        patch({ armed: '' })
        const state = repo()

        if (!(await toldConflicts(state.root, 'rebase', await ops.rebase(gitIn(state.root), branch)))) {
          notify(`${ICON.merge} ${state.branch} rebaseada sobre ${branch}`, 'success')
        }
      })

    const doSwitchBranch = (branch: string, isRemote = false) =>
      busy(`trocando para ${branch}…`, async () => {
        patch({ armed: '' })
        const state = repo()

        if (!isRemote && state.worktrees.some(wt => !wt.isCurrent && wt.branch === branch)) {
          notify(`${ICON.warn} "${branch}" já está ativa em outra worktree`, 'warning')

          return
        }
        const ran = isRemote
          ? await ops.trackBranch(gitIn(state.root), branch)
          : await ops.switchBranch(gitIn(state.root), branch)

        if (!fail('trocar branch', ran)) notify(`${ICON.branch} agora em ${branch}`, 'success')
      })

    const promptNewBranch = async (initial = '') => {
      const typed = await withDialog(() =>
        context.ui.dialog.prompt({
          title: 'Nova branch',
          placeholder: 'feat/minha-branch',
          initial,
        }),
      )
      const name = (typed ?? '').trim()

      if (name === '') return
      await busy(`criando branch ${name}…`, async () => {
        const created = await ops.createBranch(gitIn(repo().root), name)

        if (created.kind === 'invalid') notify(`${ICON.warn} "${name}" não é um nome de branch válido`, 'warning')
        else if (created.kind === 'exists') notify(`${ICON.warn} a branch "${name}" já existe`, 'warning')
        else if (created.kind === 'failed') fail('nova branch', created.ran)
        else notify(`${ICON.branch} branch ${created.branch} criada e ativa`, 'success')
      })
    }

    const promptRenameBranch = async (targetBranch?: string) => {
      const oldName = targetBranch ?? repo().branch

      if (oldName === '' || oldName === 'HEAD solto') {
        notify(`${ICON.warn} não é possível renomear em HEAD solto`, 'warning')

        return
      }
      const typed = await withDialog(() =>
        context.ui.dialog.prompt({
          title: `Renomear branch ${oldName}`,
          placeholder: 'novo nome',
          initial: oldName,
        }),
      )
      const newName = (typed ?? '').trim()

      if (newName === '' || newName === oldName) return
      await busy(`renomeando ${oldName}…`, async () => {
        const renamed = await ops.renameBranch(gitIn(repo().root), oldName, newName)

        if (renamed.kind === 'invalid') notify(`${ICON.warn} "${newName}" inválido`, 'warning')
        else if (renamed.kind === 'failed') fail('renomear branch', renamed.ran)
        else notify(`${ICON.branch} ${oldName} → ${renamed.branch}`, 'success')
      })
    }

    const doDeleteBranch = async (branch: string, opts?: { skipInitialArm?: boolean; force?: boolean }) => {
      const state = repo()

      if (state.worktrees.some(wt => !wt.isCurrent && wt.branch === branch)) {
        notify(`${ICON.warn} "${branch}" está em uso em outra worktree`, 'warning')

        return
      }
      const forceKey = `del-force:${branch}`
      const delKey = `del:${branch}`
      const isForce = opts?.force === true || view().armed === forceKey

      if (!isForce && !opts?.skipInitialArm && view().armed !== delKey) {
        patch({ armed: delKey })

        return
      }
      let needsForceConfirm = false

      await busy(`removendo branch ${branch}…`, async () => {
        patch({ armed: '' })
        const deleted = await ops.deleteBranch(gitIn(repo().root), branch, isForce)

        if (deleted.kind === 'done') {
          notify(`${ICON.trash} branch ${branch} removida${isForce ? ' (-D)' : ''}`, 'success')
        } else if (deleted.kind === 'unmerged') {
          if (opts?.skipInitialArm && typeof context.ui.dialog.confirm === 'function') {
            needsForceConfirm = true
          } else {
            patch({ armed: forceKey })
            notify(`${ICON.warn} "${branch}" não está mesclada — acione de novo para forçar (-D)`, 'warning')
          }
        } else {
          fail('deletar branch', deleted.ran)
        }
      })

      if (needsForceConfirm) {
        const confirmed = await withDialog(() =>
          context.ui.dialog.confirm({
            title: `Forçar remoção de ${branch}?`,
            message: `"${branch}" tem commits não mesclados. Executar "git branch -D ${branch}"?`,
            label: { confirm: 'Remover (-D)', cancel: 'Cancelar' },
          }),
        )

        if (confirmed) await doDeleteBranch(branch, { skipInitialArm: true, force: true })
      }
    }

    const promptPickBranch = async () => {
      const state = repo()
      const { local, remote } = await ops.listAllBranches(gitIn(state.root), state.branch)
      const wtSet = new Set(state.worktrees.filter(wt => !wt.isCurrent).map(wt => wt.branch))
      const localSet = new Set([state.branch, ...local])
      const options: Array<{ label: string; value: { branch: string; isRemote: boolean }; description?: string }> = []

      for (const branch of local) {
        if (wtSet.has(branch)) continue
        options.push({
          label: branch,
          value: { branch, isRemote: false },
          description: state.mergedBranches.includes(branch) ? 'local · mesclada' : 'local',
        })
      }
      for (const ref of remote) {
        const short = ref.slice(ref.indexOf('/') + 1)

        if (localSet.has(short)) continue
        options.push({ label: ref, value: { branch: ref, isRemote: true }, description: 'remota · cria local' })
      }
      if (typeof context.ui.dialog.select !== 'function') {
        const typed = await withDialog(() =>
          context.ui.dialog.prompt({ title: `Trocar branch (atual: ${state.branch})`, placeholder: 'nome da branch' }),
        )
        const target = (typed ?? '').trim()

        if (target !== '') await doSwitchBranch(target)

        return
      }
      if (options.length === 0) {
        notify(`${ICON.warn} nenhuma outra branch disponível`, 'warning')

        return
      }
      const chosen = await selectOption(`Trocar de branch (atual: ${state.branch})`, options)

      if (chosen !== undefined) await doSwitchBranch(chosen.branch, chosen.isRemote)
    }

    const openBranchOptions = async (branch: string, isRemote = false) => {
      const state = repo()
      const inWorktree = !isRemote && state.worktrees.some(wt => !wt.isCurrent && wt.branch === branch)

      if (typeof context.ui.dialog.select !== 'function') {
        await runMerge(branch, 'no-ff')

        return
      }
      type Act = 'm:def' | 'm:noff' | 'm:sq' | 'm:ff' | 'rb' | 'sw' | 'rn' | 'del' | 'delf'
      const options: Array<{ label: string; value: Act; description?: string }> = [
        { label: 'Merge padrão', value: 'm:def', description: `git merge ${branch} em ${state.branch}` },
        { label: 'Merge --no-ff', value: 'm:noff', description: 'sempre cria commit de merge' },
        { label: 'Merge --squash', value: 'm:sq', description: 'agrupa commits em stage sem commitar' },
        { label: 'Merge --ff-only', value: 'm:ff', description: 'somente fast-forward' },
        { label: `Rebase sobre ${branch}`, value: 'rb', description: `reaplica ${state.branch} sobre ${branch}` },
      ]

      if (!inWorktree) {
        options.push({ label: `Trocar para ${branch}`, value: 'sw', description: isRemote ? 'switch --track' : 'git switch' })
      }
      if (!isRemote) {
        options.push({ label: `Renomear ${branch}`, value: 'rn', description: 'git branch -m' })
        if (!inWorktree) {
          options.push(
            { label: `Deletar ${branch} (-d)`, value: 'del', description: 'remove apenas se mesclada' },
            { label: 'Forçar remoção (-D)', value: 'delf', description: 'remove mesmo sem merge' },
          )
        }
      }
      const action = await selectOption(`Branch: ${branch}`, options)

      if (action === 'm:def') await runMerge(branch, 'default')
      else if (action === 'm:noff') await runMerge(branch, 'no-ff')
      else if (action === 'm:sq') await runMerge(branch, 'squash')
      else if (action === 'm:ff') await runMerge(branch, 'ff-only')
      else if (action === 'rb') await runRebase(branch)
      else if (action === 'sw') await doSwitchBranch(branch, isRemote)
      else if (action === 'rn') await promptRenameBranch(branch)
      else if (action === 'del') await doDeleteBranch(branch, { skipInitialArm: true })
      else if (action === 'delf') {
        const ok =
          typeof context.ui.dialog.confirm === 'function'
            ? await withDialog(() =>
                context.ui.dialog.confirm({
                  title: `Forçar remoção de ${branch}?`,
                  message: `Executar "git branch -D ${branch}"?`,
                  label: { confirm: 'Remover (-D)', cancel: 'Cancelar' },
                }),
              )
            : true

        if (ok) await doDeleteBranch(branch, { skipInitialArm: true, force: true })
      }
    }

    const promptMergeDialog = async () => {
      const under = cursorBranch({ tab: view().tab, cursor: activeCursorKey() })

      if (under !== undefined) {
        await openBranchOptions(under)

        return
      }
      const state = repo()
      const { local, remote } = await ops.listAllBranches(gitIn(state.root), state.branch)
      const options = [
        ...local.map(branch => ({
          label: branch,
          value: { branch, isRemote: false },
          description: state.mergedBranches.includes(branch) ? 'local · mesclada' : 'local',
        })),
        ...remote.map(ref => ({ label: ref, value: { branch: ref, isRemote: true }, description: 'remota' })),
      ]

      if (options.length === 0) {
        notify(`${ICON.warn} nenhuma outra branch para merge/rebase`, 'warning')

        return
      }
      const chosen = await selectOption(`Merge / Rebase em ${state.branch}`, options)

      if (chosen !== undefined) await openBranchOptions(chosen.branch, chosen.isRemote)
    }

    const promptDeleteBranch = async () => {
      const under = cursorBranch({ tab: view().tab, cursor: activeCursorKey() })

      if (under !== undefined) {
        await doDeleteBranch(under)

        return
      }
      const state = repo()
      const { local } = await ops.listAllBranches(gitIn(state.root), state.branch)
      const wtSet = new Set(state.worktrees.filter(wt => !wt.isCurrent).map(wt => wt.branch))
      const deletable = local.filter(branch => !wtSet.has(branch))

      if (deletable.length === 0) {
        notify(`${ICON.warn} nenhuma branch local para deletar`, 'warning')

        return
      }
      const chosen = await selectOption(
        'Deletar branch local',
        deletable.map(branch => ({
          label: branch,
          value: branch,
          description: state.mergedBranches.includes(branch) ? 'mesclada (-d seguro)' : 'não mesclada',
        })),
      )

      if (chosen !== undefined) await doDeleteBranch(chosen, { skipInitialArm: true })
    }

    const promptNewWorktree = async () => {
      const typed = await withDialog(() =>
        context.ui.dialog.prompt({ title: 'Nova worktree', placeholder: 'nome da branch' }),
      )
      const branch = (typed ?? '').trim()

      if (branch === '') return
      await busy('criando worktree…', async () => {
        const state = repo()
        const main = state.worktrees.find(tree => tree.isMain)?.path ?? state.root
        const added = await ops.addWorktree(gitIn(state.root), { main, branch })

        if (added.kind === 'invalid') notify(`${ICON.warn} "${branch}" inválido`, 'warning')
        else if (added.kind === 'failed') fail('worktree', added.ran)
        else notify(`${ICON.trees} worktree criada em ${added.target}`, 'success')
      })
    }

    const removeWorktree = async (tree: Worktree) => {
      const armKey = `wt:${tree.path}`

      if (view().armed !== armKey) {
        patch({ armed: armKey })

        return
      }
      await busy('removendo worktree…', async () => {
        patch({ armed: '' })
        if (!fail('worktree', await ops.removeWorktree(gitIn(repo().root), tree.path))) {
          notify(`${ICON.trash} worktree removida`, 'success')
        }
      })
    }

    const doStashPush = () =>
      busy('guardando stash…', async () => {
        if (repo().changes.length === 0) {
          notify(`${ICON.warn} nada para guardar no stash`, 'warning')

          return
        }
        if (!fail('stash', await ops.stashPush(gitIn(repo().root)))) {
          notify(`${ICON.stash} alterações guardadas no stash`, 'success')
        }
      })

    const doStashPop = (ref?: string) =>
      busy('aplicando stash…', async () => {
        if (!(await toldConflicts(repo().root, 'stash pop', await ops.stashPop(gitIn(repo().root), ref)))) {
          notify(`${ICON.pop} stash aplicado e removido`, 'success')
        }
      })

    const doStashShortcut = async () => {
      if (repo().changes.length > 0) await doStashPush()
      else if (repo().stashes > 0) await doStashPop()
      else notify(`${ICON.warn} nada para guardar ou restaurar`, 'warning')
    }

    const openStashList = async () => {
      const entries = await ops.listStashes(gitIn(repo().root))

      if (entries.length === 0) {
        notify(`${ICON.warn} nenhum stash salvo`, 'warning')

        return
      }
      const chosen = await selectOption(
        `Stashes (${entries.length})`,
        entries.map(entry => ({ label: entry.ref, value: entry, description: entry.message })),
      )

      if (chosen === undefined) return
      const action = await selectOption(`${chosen.ref} · ${chosen.message}`, [
        { label: 'Aplicar e remover (pop)', value: 'pop' as const },
        { label: 'Aplicar mantendo (apply)', value: 'apply' as const },
        { label: 'Remover (drop)', value: 'drop' as const },
      ])

      if (action === 'pop') await doStashPop(chosen.ref)
      else if (action === 'apply') {
        await busy(`aplicando ${chosen.ref}…`, async () => {
          if (!(await toldConflicts(repo().root, 'stash apply', await ops.stashApply(gitIn(repo().root), chosen.ref)))) {
            notify(`${ICON.pop} ${chosen.ref} aplicado`, 'success')
          }
        })
      } else if (action === 'drop') {
        await busy(`removendo ${chosen.ref}…`, async () => {
          if (!fail('stash drop', await ops.stashDrop(gitIn(repo().root), chosen.ref))) {
            notify(`${ICON.trash} ${chosen.ref} removido`, 'info')
          }
        })
      }
    }

    const doDiscard = async (path: string) => {
      const change = repo().changes.find(one => one.path === path)

      if (change === undefined) return
      const key = `discard:${path}`

      if (view().armed !== key) {
        patch({ armed: key })

        return
      }
      await busy(`descartando ${basename(path)}…`, async () => {
        patch({ armed: '' })
        if (!fail('descartar', await ops.discardChange(gitIn(repo().root), change))) {
          notify(`${ICON.trash} ${path} descartado`, 'info')
        }
      })
    }

    const doContinue = () =>
      busy(`continuando ${repo().operation}…`, async () => {
        const state = repo()
        const conflicts = state.changes.filter(isConflict)

        if (conflicts.length > 0) {
          notify(`${ICON.warn} ainda há ${conflicts.length} conflito(s)`, 'warning')

          return
        }
        if (!(await toldConflicts(state.root, state.operation, await ops.proceed(gitIn(state.root), state.operation)))) {
          notify(`${ICON.check} ${state.operation} concluído`, 'success')
        }
      })

    const doSkip = () =>
      busy(`pulando commit…`, async () => {
        const state = repo()

        if (state.operation !== 'rebase' && state.operation !== 'cherry-pick') return
        if (!(await toldConflicts(state.root, `${state.operation} --skip`, await ops.skip(gitIn(state.root), state.operation)))) {
          notify(`${ICON.skip} commit pulado`, 'info')
        }
      })

    const doAbort = async () => {
      const state = repo()

      if (state.operation === '') return
      if (view().armed !== 'abort') {
        patch({ armed: 'abort' })

        return
      }
      await busy(`abortando ${state.operation}…`, async () => {
        patch({ armed: '' })
        if (!fail(`${state.operation} --abort`, await ops.abort(gitIn(state.root), state.operation))) {
          notify(`${ICON.stop} ${state.operation} abortado`, 'info')
        }
      })
    }

    const doKeepSide = async (change: Change, side: 'ours' | 'theirs') => {
      const key = `${side}:${change.path}`

      if (view().armed !== key) {
        patch({ armed: key })

        return
      }
      await busy(side === 'ours' ? 'mantendo nosso…' : 'mantendo deles…', async () => {
        patch({ armed: '' })
        const kept = await ops.keepSide(gitIn(repo().root), change, side)

        fail(kept.step === 'add' ? 'git add' : 'git checkout', kept.ran)
      })
    }

    const doMarkResolved = (change: Change) =>
      busy('marcando resolvido…', async () => {
        let text = ''

        try {
          text = await readFile(join(repo().root, change.path), 'utf8')
        } catch {
          text = ''
        }
        if (hasConflictMarkers(text)) {
          notify(`${ICON.warn} ${basename(change.path)} ainda tem marcadores de conflito`, 'warning')

          return
        }
        fail('git add', await ops.markResolved(gitIn(repo().root), change.path))
      })

    const doStage = (path: string) => busy('stage…', async () => { fail('git add', await ops.stage(gitIn(repo().root), path)) })
    const doUnstage = (path: string) => busy('unstage…', async () => { fail('git restore', await ops.unstage(gitIn(repo().root), path)) })
    const doStageAll = () => busy('stage…', async () => { fail('git add', await ops.stageAll(gitIn(repo().root))) })
    const doUnstageAll = () => busy('unstage…', async () => { fail('git restore', await ops.unstageAll(gitIn(repo().root))) })

    // ── OpenSpec Actions (com ponte nativa para Git!) ──
    const doSpecBranch = async () => {
      const cur = specCurrent()

      if (cur === undefined || !repo().isRepo) return
      const suggested = `feat/${cur.name}`

      if (repo().branch === suggested) {
        notify(`${ICON.branch} você já está na branch ${suggested}`, 'info')

        return
      }
      const { local } = await ops.listAllBranches(gitIn(repo().root), repo().branch)

      if (local.includes(suggested)) {
        await doSwitchBranch(suggested)
      } else {
        await promptNewBranch(suggested)
      }
    }

    const openSpecFile = async (file: string) => {
      const cur = specCurrent()

      if (cur === undefined || isSpecEditLocked()) return
      if (file !== '' && !(await loadSpecDoc(cur.name, cur.root, cur.files, file))) {
        patch({ specSub: 'docs', specFile: '' })

        return
      }
      patch({ specSub: 'docs', specFile: file, armed: '', cursor: '', specEditConflict: false })
    }

    const openSpecArtifact = async (id: string) => {
      const cur = specCurrent()

      if (cur === undefined) return
      const files = filesOfArtifact(cur, id)
      await openSpecFile(files.length === 1 ? (files[0] ?? '') : '')
    }

    const doSpecApply = async () => {
      const cur = specCurrent()

      if (cur === undefined) return
      const blockers = blockersOf(cur, specProject())

      if (blockers.length > 0 && view().armed !== `apply:${cur.name}`) {
        patch({ armed: `apply:${cur.name}` })
        notify(`${ICON.lock} depende de ${blockers.join(', ')}: x de novo executa`, 'warning')

        return
      }
      patch({ armed: '' })
      await dispatchPrompt(
        `Use a skill openspec-apply-change para implementar a change "${cur.name}".`,
        `executando ${cur.name}`,
      )
    }

    const doSpecReview = async () => {
      const cur = specCurrent()

      if (cur === undefined) return
      await dispatchPrompt(
        `Use a skill ec-spec-review para fazer a revisão elephant-goldfish da change "${cur.name}".`,
        `revisão de ${cur.name} pedida`,
      )
    }

    const doSpecValidate = async () => {
      const cur = specCurrent()

      if (cur === undefined) return
      patch({ busy: `validando ${cur.name}…` })
      const res = await validateChange(specProject().root, cur.name)
      patch({ busy: '' })
      notify(res.message, res.ok ? 'success' : 'warning')
    }

    const doSpecArchive = async () => {
      const cur = specCurrent()

      if (cur === undefined) return
      if (view().armed !== `archive:${cur.name}`) {
        patch({ armed: `archive:${cur.name}` })

        return
      }
      patch({ armed: '' })
      await dispatchPrompt(
        `Use a skill openspec-archive-change para arquivar a change "${cur.name}".`,
        `arquivando ${cur.name}`,
      )
    }

    const doSpecReconcile = async () => {
      const cur = specCurrent()
      const pending = pendingReconcile()

      if (cur === undefined || pending.length === 0) return
      patch({ reconcile: clearReconcileChange(view().reconcile, cur.name) })
      await dispatchPrompt(
        `Use a skill openspec-update-change na change "${cur.name}": editei à mão ${pending.join(', ')}. Reconcilie os outros artefatos e o INTENT.md.`,
        `reconciliação de ${cur.name} pedida`,
      )
    }

    const doSpecNewChange = async () => {
      if (isSpecEditLocked()) return
      const typed = await withDialog(() =>
        context.ui.dialog.prompt({
          title: 'Nova change OpenSpec',
          placeholder: 'o que você quer construir?',
          multiline: true,
        }),
      )
      const text = (typed ?? '').trim()

      if (text !== '') {
        await dispatchPrompt(`Use a skill openspec-propose para propor uma nova change: ${text}`, 'proposta enviada')
      }
    }

    const doSpecHelix = async () => {
      const cur = specCurrent()

      if (cur === undefined) return
      const path = resolveSpecFile(cur, view().specFile)

      if (path === undefined) return
      const before = hashText((await readTextFile(path)) ?? '')
      const changeName = cur.name
      const relFile = view().specFile

      await openHelix(cur.root, path, notify, async () => {
        const after = await readTextFile(path)

        if (after !== undefined && hashText(after) !== before) {
          patch({ reconcile: addReconcileFile(view().reconcile, changeName, relFile) })
        }
        await refreshSpec()
      })
    }

    const saveSpecEdit = async (typed: string, baseHash: string, isForced: boolean) => {
      const cur = specCurrent()

      if (cur === undefined) return
      const relFile = view().specFile
      const path = resolveSpecFile(cur, relFile)

      if (path === undefined) {
        patch({ specFile: '', specEditing: false, specEditConflict: false, specEditBase: '', specDraft: '' })

        return
      }
      const disk = (await readTextFile(path)) ?? ''

      if (!isForced && hashText(disk) !== baseHash) {
        patch({ specDraft: typed, specEditBase: baseHash, specEditConflict: true, specEditing: false })
        notify(`${ICON.warn} ${fileLabel(relFile)} mudou no disco`, 'warning')

        return
      }
      const next = toSave(disk, typed)

      if (next !== disk) {
        await writeTextFile(path, next)
        patch({ reconcile: addReconcileFile(view().reconcile, cur.name, relFile) })
        notify(`${ICON.check} ${fileLabel(relFile)} salvo`, 'success')
      }
      patch({ specEditing: false, specEditConflict: false, specEditBase: '', specDraft: '' })
      await loadSpecDoc(cur.name, cur.root, cur.files, relFile)
      void refreshSpec()
    }

    const doSpecQuickEdit = async () => {
      const cur = specCurrent()

      if (cur === undefined || !specDocOpen()) return
      if (specDoc().text.length > MAX_DOC_CHARS) {
        notify(`${ICON.warn} arquivo grande: abra no Helix (e)`, 'warning')

        return
      }
      if (!(await loadSpecDoc(cur.name, cur.root, cur.files, view().specFile))) return
      const fresh = specDoc()
      const initial = forField(fresh.text)

      patch({ specEditing: true, specEditBase: fresh.hash, specEditConflict: false, specDraft: initial })
      const typed = await withDialog(() =>
        context.ui.dialog.prompt({ title: `Editar ${fileLabel(view().specFile)}`, initial, multiline: true }),
      )

      if (typed === undefined || typed === null) {
        patch({ specEditing: false, specEditConflict: false, specEditBase: '', specDraft: '' })

        return
      }
      await saveSpecEdit(typed, fresh.hash, false)
    }

    const doSpecReloadConflict = async () => {
      const cur = specCurrent()

      if (cur === undefined) return
      await loadSpecDoc(cur.name, cur.root, cur.files, view().specFile)
      patch({ specEditConflict: false, specEditBase: '', specDraft: '' })
      notify('Arquivo recarregado do disco.', 'info')
    }

    // ── Row Activation & Navigation ──
    const activateRow = async (key: string) => {
      const state = repo()
      const current = view()

      if (key === 'dir-up') {
        patch({ dir: dirname(current.dir), filter: '', cursor: '' })
        await refreshRepo()
      } else if (key.startsWith('dir:')) {
        const name = key.slice('dir:'.length)
        patch({ dir: join(current.dir, name).replace(/^\//, ''), filter: '', cursor: '' })
        await refreshRepo()
      } else if (key.startsWith('file:')) {
        openFileInHelix(join(current.dir, key.slice('file:'.length)).replace(/^\//, ''))
      } else if (key === 'diff-back') {
        patch({ diffPath: '', cursor: '' })
        await refreshRepo()
      } else if (key === 'diff-edit') {
        openFileInHelix(current.diffPath)
      } else if (key.startsWith('diff:')) {
        const path = key.slice('diff:'.length)

        if (isWorkbenchActive()) openFileInHelix(path)
        else {
          patch({ diffPath: path, cursor: '' })
          await refreshRepo()
        }
      } else if (key.startsWith('staged:')) await doUnstage(key.slice('staged:'.length))
      else if (key.startsWith('tree:')) await doStage(key.slice('tree:'.length))
      else if (key === 'stage-all') await doStageAll()
      else if (key === 'unstage-all') await doUnstageAll()
      else if (key === 'generate') await doGenerate()
      else if (key === 'commit') await doCommit()
      else if (key === 'push') await doPush()
      else if (key === 'fetch') await doFetch()
      else if (key === 'pull') await doPull()
      else if (key === 'stash-push') await doStashPush()
      else if (key === 'stash-pop') await doStashPop()
      else if (key === 'stash-list') await openStashList()
      else if (key === 'br-new') await promptNewBranch()
      else if (key === 'br-pick') await promptPickBranch()
      else if (key === 'br-rename') await promptRenameBranch()
      else if (key.startsWith('br-switch:')) await doSwitchBranch(key.slice('br-switch:'.length))
      else if (key.startsWith('br-merge:')) await doMerge(key.slice('br-merge:'.length))
      else if (key.startsWith('br-ops:')) await openBranchOptions(key.slice('br-ops:'.length))
      else if (key.startsWith('br-del:')) await doDeleteBranch(key.slice('br-del:'.length))
      else if (key === 'wt-new') await promptNewWorktree()
      else if (key.startsWith('wt-rm:')) {
        const wt = state.worktrees.find(one => one.path === key.slice('wt-rm:'.length))

        if (wt) await removeWorktree(wt)
      } else if (key === 'op-continue') await doContinue()
      else if (key === 'op-skip') await doSkip()
      else if (key === 'op-abort') await doAbort()
      else if (key.startsWith('c-edit:')) openFileInHelix(key.slice('c-edit:'.length))
      else if (key.startsWith('c-ours:')) {
        const ch = state.changes.find(one => one.path === key.slice('c-ours:'.length))

        if (ch) await doKeepSide(ch, 'ours')
      } else if (key.startsWith('c-theirs:')) {
        const ch = state.changes.find(one => one.path === key.slice('c-theirs:'.length))

        if (ch) await doKeepSide(ch, 'theirs')
      } else if (key.startsWith('c-done:')) {
        const ch = state.changes.find(one => one.path === key.slice('c-done:'.length))

        if (ch) await doMarkResolved(ch)
      } else if (key.startsWith('spec-change:')) {
        if (isSpecEditLocked()) return
        const name = key.slice('spec-change:'.length)
        const cur = specCurrent()
        patch({
          specSelected: name,
          specSub: 'detail',
          armed: '',
          cursor: '',
          filter: '',
          specFile: name === cur?.name ? view().specFile : '',
        })
      } else if (key.startsWith('spec-artifact:')) await openSpecArtifact(key.slice('spec-artifact:'.length))
      else if (key.startsWith('spec-file:')) await openSpecFile(key.slice('spec-file:'.length))
    }

    const moveCursor = (delta: 1 | -1) => {
      if (view().tab === 'spec' && isSpecEditLocked()) return
      const next = stepCursor(currentRowKeys().map(key => ({ key })), activeCursorKey(), delta)

      if (next === '') return
      if (view().tab === 'spec' && view().specSub === 'changes' && next.startsWith('spec-change:')) {
        patch({ specSelected: next.slice('spec-change:'.length), armed: '', specFile: '' })
      } else {
        patch({ cursor: next, armed: '' })
      }
    }

    const jumpEnds = () => {
      if (view().tab === 'spec' && isSpecEditLocked()) return
      const next = toggleEnds(currentRowKeys().map(key => ({ key })), activeCursorKey())

      if (next === '') return
      if (view().tab === 'spec' && view().specSub === 'changes' && next.startsWith('spec-change:')) {
        patch({ specSelected: next.slice('spec-change:'.length), armed: '', specFile: '' })
      } else {
        patch({ cursor: next, armed: '' })
      }
    }

    const goBack = async () => {
      const current = view()

      if (current.tab === 'files' && current.dir !== '') {
        patch({ dir: dirname(current.dir), filter: '', cursor: '' })
        await refreshRepo()
      } else if (current.tab === 'diff' && current.diffPath !== '') {
        patch({ diffPath: '', cursor: '' })
        await refreshRepo()
      } else if (current.tab === 'spec') {
        if (current.specSub === 'docs' && specDocOpen()) await openSpecFile('')
        else if (current.specSub !== 'changes') switchSpecSub('changes')
      }
    }

    // ── Contextual Hints ──
    const tabHints = createMemo((): KeyHint[] => {
      const v = view()
      const r = repo()
      const hints: KeyHint[] = []
      const fileUnder = cursorFile({ ...v, cursor: activeCursorKey() })

      if (v.tab === 'files') {
        hints.push({ id: 'filter', hotkey: 'f', label: 'filtro' })
        if (fileUnder !== undefined) {
          hints.push({ id: 'helix', hotkey: 'e', label: 'helix' }, { id: 'agent', hotkey: 'y', label: 'agente' })
        }
      } else if (v.tab === 'diff' && r.isRepo) {
        if (v.diffPath === '' && r.changes.length > 0) hints.push({ id: 'filter', hotkey: 'f', label: 'filtro' })
        if (fileUnder !== undefined) {
          hints.push({ id: 'helix', hotkey: 'e', label: 'helix' }, { id: 'agent', hotkey: 'y', label: 'agente' })
        }
      } else if (v.tab === 'git' && r.isRepo) {
        const cur = activeCursorKey()
        const unstagedUnder = cursorUnstagedPath({ tab: v.tab, cursor: cur })

        hints.push(
          { id: 'commit', hotkey: 'c', label: 'commit' },
          { id: 'gen', hotkey: 'm', label: 'msg IA' },
          { id: 'push', hotkey: 's', label: 'push' },
          { id: 'stage', hotkey: 'a', label: 'stage' },
          { id: 'unstage', hotkey: 'u', label: 'unstage' },
          { id: 'fetch', hotkey: 't', label: 'fetch' },
          { id: 'pull', hotkey: 'p', label: 'pull' },
          { id: 'stash', hotkey: 'w', label: 'stash' },
        )
        if (r.operation === '') {
          hints.push(
            { id: 'new-br', hotkey: 'n', label: 'branch' },
            { id: 'sw-br', hotkey: 'b', label: 'trocar' },
            { id: 'merge', hotkey: 'v', label: 'merge' },
            { id: 'del-br', hotkey: 'd', label: 'del' },
          )
        } else {
          hints.push(
            { id: 'cont', hotkey: 'o', label: 'continuar' },
            { id: 'abort', hotkey: 'z', label: v.armed === 'abort' ? 'abortar? z' : 'abortar' },
          )
        }
        if (fileUnder !== undefined) {
          hints.push({ id: 'helix', hotkey: 'e', label: 'helix' }, { id: 'agent', hotkey: 'y', label: 'agente' })
        }
        if (unstagedUnder !== undefined) {
          hints.push({
            id: 'discard',
            hotkey: 'x',
            label: v.armed === `discard:${unstagedUnder}` ? 'descartar? x' : 'descartar',
          })
        }
      } else if (v.tab === 'spec' && specProject().isProject) {
        const cur = specCurrent()

        if ((v.specSub === 'changes' || v.specSub === 'detail') && cur !== undefined) {
          hints.push(
            { id: 'apply', hotkey: 'x', label: v.armed === `apply:${cur.name}` ? 'executar? x' : 'executar' },
            { id: 'review', hotkey: 'v', label: 'revisar' },
            { id: 'validate', hotkey: 'y', label: 'validar' },
            { id: 'archive', hotkey: 'z', label: v.armed === `archive:${cur.name}` ? 'arquivar? z' : 'arquivar' },
          )
          if (r.isRepo) hints.push({ id: 'sp-br', hotkey: 'b', label: 'branch' })
          hints.push({ id: 'sp-new', hotkey: 'n', label: 'nova' })
        } else if (v.specSub === 'docs' && specDocOpen()) {
          hints.push({ id: 'helix', hotkey: 'e', label: 'helix' }, { id: 'edit', hotkey: 'i', label: 'editar' })
        }
        if (pendingReconcile().length > 0) {
          hints.push({ id: 'rec', hotkey: 's', label: `reconciliar (${pendingReconcile().length})` })
        }
        hints.push({ id: 'sub', hotkey: '[/]', label: 'sub-aba' })
      }

      return hints
    })

    const legendHints = createMemo((): KeyHint[] => {
      if (view().help) return []
      const keys = [...tabHints()]

      if (
        (view().tab === 'files' && view().dir !== '') ||
        (view().tab === 'diff' && view().diffPath !== '') ||
        (view().tab === 'spec' && view().specSub === 'docs' && specDocOpen())
      ) {
        keys.push({ id: 'back', hotkey: 'h', label: 'volta' })
      }

      return keys
    })

    // ── Sidebar Panel ──
    const Panel = (panelProps: { width: number }) => {
      const v = view
      const r = repo
      const isCode = () => isCodeActive()

      return (
        <box flexDirection="column" paddingLeft={0} paddingRight={1}>
          <Header
            tone={tone()}
            view={v()}
            mode={mode()}
            width={panelProps.width}
            onEnter={enterCode}
            onRefresh={() => void refreshAll()}
            onExpand={openWorkbench}
            onCollapse={collapsePane}
            onTab={tab => switchTab(tab, false)}
          />

          <Show when={!v().help} fallback={<HelpView tone={tone()} tabKeys={tabHints()} />}>
            <Show when={v().tab === 'files'}>
              <FilesTab
                tone={tone()}
                view={v()}
                repo={r()}
                width={panelProps.width}
                cursorKey={activeCursorKey()}
                isCode={isCode()}
                onDirUp={() => void activateRow('dir-up')}
                onOpenDir={relPath => {
                  patch({ dir: relPath, filter: '', cursor: '' })
                  void refreshRepo()
                }}
                onOpenFile={openFileInHelix}
                onClearFilter={() => patch({ filter: '' })}
              />
            </Show>

            <Show when={v().tab === 'diff'}>
              <DiffTab
                tone={tone()}
                view={v()}
                repo={r()}
                width={panelProps.width}
                cursorKey={activeCursorKey()}
                isCode={isCode()}
                onOpenDiff={path => {
                  patch({ diffPath: path, cursor: '' })
                  void refreshRepo()
                }}
                onBack={() => void activateRow('diff-back')}
                onOpenHelix={openFileInHelix}
                onClearFilter={() => patch({ filter: '' })}
              />
            </Show>

            <Show when={v().tab === 'git'}>
              <GitTab
                tone={tone()}
                view={v()}
                repo={r()}
                width={panelProps.width}
                cursorKey={activeCursorKey()}
                isCode={isCode()}
                onStage={path => void doStage(path)}
                onUnstage={path => void doUnstage(path)}
                onStageAll={() => void doStageAll()}
                onUnstageAll={() => void doUnstageAll()}
                onEditMessage={() => void editMessage()}
                onGenerate={() => void doGenerate()}
                onCommit={() => void doCommit()}
                onPush={() => void doPush()}
                onFetch={() => void doFetch()}
                onPull={() => void doPull()}
                onStashPush={() => void doStashPush()}
                onStashPop={() => void doStashPop()}
                onStashList={() => void openStashList()}
                onCreateBranch={() => void promptNewBranch()}
                onPickBranch={() => void promptPickBranch()}
                onRenameBranch={() => void promptRenameBranch()}
                onSwitchBranch={branch => void doSwitchBranch(branch)}
                onMerge={branch => void doMerge(branch)}
                onBranchOptions={branch => void openBranchOptions(branch)}
                onDeleteBranch={branch => void doDeleteBranch(branch)}
                onCreateWorktree={() => void promptNewWorktree()}
                onRemoveWorktree={tree => void removeWorktree(tree)}
                onContinue={() => void doContinue()}
                onSkip={() => void doSkip()}
                onAbort={() => void doAbort()}
                onConflictHelix={openFileInHelix}
                onKeepSide={(ch, side) => void doKeepSide(ch, side)}
                onMarkResolved={ch => void doMarkResolved(ch)}
              />
            </Show>

            <Show when={v().tab === 'spec'}>
              <SpecTab
                tone={tone()}
                view={v()}
                project={specProject()}
                doc={specDoc()}
                activity={specActivity()}
                allChanges={specAll()}
                visible={specVisible()}
                current={specCurrent()}
                isDocOpen={specDocOpen()}
                width={panelProps.width}
                cursorKey={activeCursorKey()}
                isCode={isCode()}
                isGitRepo={r().isRepo}
                pendingReconcile={pendingReconcile()}
                onSubTab={switchSpecSub}
                onOpenDetail={change => void activateRow(`spec-change:${change.name}`)}
                onClearFilter={() => patch({ filter: '' })}
                onApply={() => void doSpecApply()}
                onReview={() => void doSpecReview()}
                onValidate={() => void doSpecValidate()}
                onArchive={() => void doSpecArchive()}
                onSpecBranch={() => void doSpecBranch()}
                onNewChange={() => void doSpecNewChange()}
                onOpenArtifact={id => void openSpecArtifact(id)}
                onOpenFile={file => void openSpecFile(file)}
                onHelix={() => void doSpecHelix()}
                onQuickEdit={() => void doSpecQuickEdit()}
                onOverwrite={() => void saveSpecEdit(v().specDraft, v().specEditBase, true)}
                onReload={() => void doSpecReloadConflict()}
                onCancelConflict={() => patch({ specEditConflict: false, specEditBase: '', specDraft: '' })}
                onReconcile={() => void doSpecReconcile()}
              />
            </Show>

            <Show when={v().tab === 'project'}>
              <ProjectTab tone={tone()} overview={overview()} width={panelProps.width} />
            </Show>
          </Show>

          <Legend
            tone={tone()}
            mode={mode()}
            width={panelProps.width}
            showHelp={v().help}
            hints={legendHints()}
            onEnter={enterCode}
            onCollapse={collapsePane}
            onHelp={() => patch({ help: !v().help })}
          />
        </box>
      )
    }

    // ── OpenCode TUI Slots ──
    const disposeSidebar = context.ui.slot({
      append: 'sidebar.content',
      render: () => (
        <Show when={!collapsed()}>
          <Panel width={32} />
        </Show>
      ),
    })

    const disposeCollapsedBar = context.ui.slot({
      prepend: 'session.composer.top',
      render: () => (
        <Show when={collapsed()}>
          <box flexDirection="row" height={1} onMouseDown={enterCode}>
            <text fg={tone().brand}>
              <b>{`${ICON.logo} ${TITLE}`}</b>
            </text>
            <text fg={tone().dim}>{' [+] '}</text>
            <text fg={tone().brand}>
              <b>{formatChord(ENTER_CHORD)}</b>
            </text>
            <text fg={tone().dim}> abre</text>
          </box>
        </Show>
      ),
    })

    const disposeFooterStatus = context.ui.slot({
      append: 'prompt.footer.status',
      render: () => {
        const currentMode = mode()
        const sp = specProject()
        const hasSpecs = sp.isProject && sp.changes.length > 0

        if (currentMode === 'normal' && !hasSpecs) return null
        const running = sp.changes.find(change => isRunning(change.name, specActivity()))
        const openQ = sp.changes.reduce((sum, change) => sum + change.review.open, 0)
        const modeSeg = currentMode === 'normal' ? undefined : chip(modeLabel(PLUGIN_ID, currentMode))

        return (
          <box flexDirection="row" gap={1}>
            <Show when={modeSeg}>
              {seg => (
                <text fg={tone()[seg().tone!]} bg={tone()[seg().bgTone!]}>
                  <b>{seg().text}</b>
                </text>
              )}
            </Show>
            <Show when={hasSpecs}>
              <box flexDirection="row" gap={1}>
                <text fg={tone().brand}>
                  <b>{`${ICON.spec} spec`}</b>
                </text>
                <text fg={tone().dim}>{`${sp.changes.length} chg`}</text>
                <Show when={running !== undefined}>
                  <text fg={tone().ok}>
                    {`${ICON.dot} ${running!.name} ${running!.completedTasks}/${running!.totalTasks}`}
                  </text>
                </Show>
                <Show when={openQ > 0}>
                  <text fg={tone().note}>{`${ICON.review} ${openQ}`}</text>
                </Show>
              </box>
            </Show>
          </box>
        )
      },
    })

    // ── Full-screen 2-Column Workbench Route ──
    const disposeRoute = context.ui.router.register({
      name: PLUGIN_ID,
      render: () => (
        <Workbench
          tone={tone()}
          view={view()}
          repo={repo()}
          overview={overview()}
          specProject={specProject()}
          specDoc={specDoc()}
          specActivity={specActivity()}
          specAll={specAll()}
          specVisible={specVisible()}
          specCurrent={specCurrent()}
          isSpecDocOpen={specDocOpen()}
          pendingReconcile={pendingReconcile()}
          mode={mode()}
          width={Math.max(52, (context.renderer?.width ?? 100) - 2)}
          cursorKey={activeCursorKey()}
          isCode={isCodeActive()}
          hints={tabHints()}
          preview={preview()}
          liveDiffPath={liveDiff().path}
          liveDiffText={liveDiff().text}
          onEnter={enterCode}
          onRefresh={() => void refreshAll()}
          onClose={closeWorkbench}
          onTab={tab => switchTab(tab, false)}
          onSpecSub={switchSpecSub}
          onHelp={() => patch({ help: !view().help })}
          onAskAgent={path => void askAgent(path)}
          onDirUp={() => void activateRow('dir-up')}
          onOpenDir={relPath => {
            patch({ dir: relPath, filter: '', cursor: '' })
            void refreshRepo()
          }}
          onOpenFile={openFileInHelix}
          onClearFilter={() => patch({ filter: '' })}
          onOpenDiff={path => patch({ diffPath: '', cursor: `diff:${path}` })}
          onStage={path => void doStage(path)}
          onUnstage={path => void doUnstage(path)}
          onStageAll={() => void doStageAll()}
          onUnstageAll={() => void doUnstageAll()}
          onEditMessage={() => void editMessage()}
          onGenerate={() => void doGenerate()}
          onCommit={() => void doCommit()}
          onPush={() => void doPush()}
          onFetch={() => void doFetch()}
          onPull={() => void doPull()}
          onStashPush={() => void doStashPush()}
          onStashPop={() => void doStashPop()}
          onStashList={() => void openStashList()}
          onCreateBranch={() => void promptNewBranch()}
          onPickBranch={() => void promptPickBranch()}
          onRenameBranch={() => void promptRenameBranch()}
          onSwitchBranch={branch => void doSwitchBranch(branch)}
          onMerge={branch => void doMerge(branch)}
          onBranchOptions={branch => void openBranchOptions(branch)}
          onDeleteBranch={branch => void doDeleteBranch(branch)}
          onCreateWorktree={() => void promptNewWorktree()}
          onRemoveWorktree={tree => void removeWorktree(tree)}
          onContinue={() => void doContinue()}
          onSkip={() => void doSkip()}
          onAbort={() => void doAbort()}
          onConflictHelix={openFileInHelix}
          onKeepSide={(ch, side) => void doKeepSide(ch, side)}
          onMarkResolved={ch => void doMarkResolved(ch)}
          onSpecOpenDetail={change => void activateRow(`spec-change:${change.name}`)}
          onSpecApply={() => void doSpecApply()}
          onSpecReview={() => void doSpecReview()}
          onSpecValidate={() => void doSpecValidate()}
          onSpecArchive={() => void doSpecArchive()}
          onSpecBranch={() => void doSpecBranch()}
          onSpecNewChange={() => void doSpecNewChange()}
          onSpecOpenArtifact={id => void openSpecArtifact(id)}
          onSpecOpenFile={file => void openSpecFile(file)}
          onSpecHelix={() => void doSpecHelix()}
          onSpecQuickEdit={() => void doSpecQuickEdit()}
          onSpecOverwrite={() => void saveSpecEdit(view().specDraft, view().specEditBase, true)}
          onSpecReload={() => void doSpecReloadConflict()}
          onSpecCancelConflict={() => patch({ specEditConflict: false, specEditBase: '', specDraft: '' })}
          onSpecReconcile={() => void doSpecReconcile()}
        />
      ),
    })

    // ── Global Keymap Layer (<leader> chords + slash + palette) ──
    const disposeGlobalKeys = context.keymap.layer(() => ({
      mode: 'global',
      priority: 10,
      commands: [
        {
          id: 'ec-studio.toggle',
          title: 'ec-studio: Abrir/fechar sidebar',
          group: 'ec-studio',
          bind: SIDEBAR_CHORD,
          palette: true,
          slash: { name: 'ec-studio', aliases: ['ec-sidebar', 'ec-ide', 'ec-spec'] },
          run: () => togglePane(),
        },
        {
          id: 'ec-studio.workbench',
          title: 'ec-studio: Abrir/fechar Workbench (2 colunas)',
          group: 'ec-studio',
          bind: WORKBENCH_CHORD,
          palette: true,
          slash: { name: 'ec-workbench', aliases: ['ec-wb'] },
          run: () => toggleWorkbench(),
        },
        {
          id: 'ec-studio.project',
          title: 'ec-studio: Resumo do projeto atual',
          group: 'ec-studio',
          palette: true,
          slash: { name: 'ec-projeto' },
          run: async () => {
            await refreshOverview()
            const info = overview()
            await context.ui.dialog.alert({
              title: 'ec-studio · Projeto',
              message: info === null ? 'Não consegui ler o projeto.' : summary(info),
            })
          },
        },
        {
          id: 'ec-studio.enter',
          title: 'ec-studio: Entrar no modo CODE',
          group: 'ec-studio',
          bind: ENTER_CHORD,
          palette: true,
          run: () => enterCode(),
        },
        ...TABS.map(def => ({
          id: `ec-studio.tab.${def.tab}`,
          title: `ec-studio: Aba ${def.label}`,
          group: 'ec-studio',
          bind: def.chord,
          palette: true,
          run: () => switchTab(def.tab, true),
        })),
      ],
    }))

    // ── Unified CODE + Workbench Keymap Layers (cobre mode: CODE_MODE e mode: 'global') ──
    // Cada bind é sempre string simples (ex.: 'j' e 'down' em comandos distintos) para máxima
    // compatibilidade com o parser do OpenCode, sempre retorna o array completo com `enabled()`,
    // e usa dedup por microtask (`oncePerKey`) para nunca duplicar passos entre camadas.
    let handledKeyTick = false
    const oncePerKey = (fn: () => void): boolean => {
      if (handledKeyTick) return true
      handledKeyTick = true
      queueMicrotask(() => {
        handledKeyTick = false
      })
      fn()

      return true
    }

    type CodeKeySpec = {
      id: string
      title: string
      keys: string[]
      run: () => void
    }

    const codeKeySpecs: CodeKeySpec[] = [
      {
        id: 'ec-studio.code.esc',
        title: 'Voltar / Fechar Workbench',
        keys: ['escape'],
        run: () => {
          if (view().help) patch({ help: false })
          else if (view().armed !== '') patch({ armed: '' })
          else if (isWorkbenchActive()) closeWorkbench()
          else leaveCode()
        },
      },
      {
        id: 'ec-studio.code.quit',
        title: 'Sair / Fechar Workbench',
        keys: ['q'],
        run: () => {
          if (isWorkbenchActive()) closeWorkbench()
          else leaveCode()
        },
      },
      {
        id: 'ec-studio.code.wb',
        title: 'Alternar Workbench (2 colunas)',
        keys: ['tab', 'shift+w'],
        run: () => toggleWorkbench(),
      },
      {
        id: 'ec-studio.code.down',
        title: 'Descer',
        keys: ['j', 'down'],
        run: () => moveCursor(1),
      },
      {
        id: 'ec-studio.code.up',
        title: 'Subir',
        keys: ['k', 'up'],
        run: () => moveCursor(-1),
      },
      {
        id: 'ec-studio.code.ends',
        title: 'Topo/fim',
        keys: ['g'],
        run: () => jumpEnds(),
      },
      {
        id: 'ec-studio.code.open',
        title: 'Acionar linha',
        keys: ['l', 'right', 'return'],
        run: () => {
          const key = activeCursorKey()

          if (key !== '') void activateRow(key)
        },
      },
      {
        id: 'ec-studio.code.back',
        title: 'Voltar',
        keys: ['h', 'left', 'backspace'],
        run: () => void goBack(),
      },
      {
        id: 'ec-studio.code.refresh',
        title: 'Atualizar',
        keys: ['r'],
        run: () => void refreshAll(),
      },
      {
        id: 'ec-studio.code.help',
        title: 'Ajuda',
        keys: ['0'],
        run: () => patch({ help: !view().help }),
      },
      {
        id: 'ec-studio.code.collapse',
        title: 'Recolher',
        keys: ['-'],
        run: () => {
          if (isWorkbenchActive()) closeWorkbench()
          else collapsePane()
        },
      },
      {
        id: 'ec-studio.code.subPrev',
        title: 'Sub-aba anterior (OpenSpec)',
        keys: ['['],
        run: () => {
          if (view().tab === 'spec') cycleSpecSub(-1)
        },
      },
      {
        id: 'ec-studio.code.subNext',
        title: 'Próxima sub-aba (OpenSpec)',
        keys: [']'],
        run: () => {
          if (view().tab === 'spec') cycleSpecSub(1)
        },
      },
      ...TABS.map(def => ({
        id: `ec-studio.code.tab.${def.tab}`,
        title: `Aba ${def.label}`,
        keys: [def.digit],
        run: () => switchTab(def.tab, false),
      })),
      {
        id: 'ec-studio.code.filter',
        title: 'Filtro',
        keys: ['f'],
        run: () => {
          if (
            view().tab === 'files' ||
            view().tab === 'diff' ||
            (view().tab === 'spec' && view().specSub === 'changes')
          ) {
            void promptFilter()
          }
        },
      },
      {
        id: 'ec-studio.code.helix',
        title: 'Abrir no Helix',
        keys: ['e'],
        run: () => {
          if (view().tab === 'spec' && view().specSub === 'docs' && specDocOpen()) {
            void doSpecHelix()

            return
          }
          const target = cursorFile({ ...view(), cursor: activeCursorKey() })

          if (target !== undefined) openFileInHelix(target)
        },
      },
      {
        id: 'ec-studio.code.agentOrValidate',
        title: 'Enviar ao agente / Validar Spec',
        keys: ['y', '@'],
        run: () => {
          if (view().tab === 'spec' && (view().specSub === 'changes' || view().specSub === 'detail')) {
            void doSpecValidate()
          } else {
            void askAgent()
          }
        },
      },
      {
        id: 'ec-studio.code.new',
        title: 'Nova branch / Nova change',
        keys: ['n'],
        run: () => {
          if (view().tab === 'git' && repo().isRepo && repo().operation === '') void promptNewBranch()
          else if (view().tab === 'spec' && specProject().isProject) void doSpecNewChange()
        },
      },
      {
        id: 'ec-studio.code.insert',
        title: 'Editar mensagem / documento',
        keys: ['i'],
        run: () => {
          if (view().tab === 'git' && repo().isRepo) void editMessage()
          else if (view().tab === 'spec' && view().specSub === 'docs' && specDocOpen()) void doSpecQuickEdit()
          else if (view().tab === 'spec' && view().specSub === 'changes' && specProject().isProject) void doSpecNewChange()
        },
      },
      {
        id: 'ec-studio.code.z',
        title: 'Abortar / Remover / Arquivar',
        keys: ['z'],
        run: () => {
          if (view().tab === 'git') {
            if (repo().operation !== '') void doAbort()
            else {
              const cur = activeCursorKey()

              if (cur.startsWith('br-del:')) void doDeleteBranch(cur.slice('br-del:'.length))
              else if (cur.startsWith('wt-rm:')) {
                const wt = repo().worktrees.find(one => one.path === cur.slice('wt-rm:'.length))

                if (wt) void removeWorktree(wt)
              }
            }
          } else if (view().tab === 'spec' && (view().specSub === 'changes' || view().specSub === 'detail')) {
            void doSpecArchive()
          }
        },
      },
      {
        id: 'ec-studio.code.x',
        title: 'Descartar alteração / Executar change',
        keys: ['x'],
        run: () => {
          if (view().tab === 'spec' && (view().specSub === 'changes' || view().specSub === 'detail')) {
            void doSpecApply()
          } else if (view().tab === 'git') {
            const target = cursorUnstagedPath({ tab: view().tab, cursor: activeCursorKey() })

            if (target !== undefined) void doDiscard(target)
          }
        },
      },
      {
        id: 'ec-studio.code.v',
        title: 'Merge / Revisar change',
        keys: ['v'],
        run: () => {
          if (view().tab === 'git' && repo().isRepo && repo().operation === '') void promptMergeDialog()
          else if (view().tab === 'spec' && (view().specSub === 'changes' || view().specSub === 'detail')) void doSpecReview()
        },
      },
      {
        id: 'ec-studio.code.b',
        title: 'Trocar branch / Branch da change',
        keys: ['b'],
        run: () => {
          if (view().tab === 'git' && repo().isRepo && repo().operation === '') void promptPickBranch()
          else if (view().tab === 'spec' && repo().isRepo) void doSpecBranch()
        },
      },
      {
        id: 'ec-studio.code.s',
        title: 'Push / Reconciliar',
        keys: ['s'],
        run: () => {
          if (view().tab === 'git' && repo().isRepo) void doPush()
          else if (view().tab === 'spec' && specProject().isProject) void doSpecReconcile()
        },
      },
      { id: 'ec-studio.code.stageAll', title: 'Stage tudo', keys: ['a'], run: () => { if (view().tab === 'git') void doStageAll() } },
      { id: 'ec-studio.code.unstageAll', title: 'Unstage tudo', keys: ['u'], run: () => { if (view().tab === 'git') void doUnstageAll() } },
      { id: 'ec-studio.code.generate', title: 'Gerar mensagem', keys: ['m'], run: () => { if (view().tab === 'git') void doGenerate() } },
      { id: 'ec-studio.code.commit', title: 'Commit', keys: ['c'], run: () => { if (view().tab === 'git') void doCommit() } },
      { id: 'ec-studio.code.fetch', title: 'Fetch', keys: ['t'], run: () => { if (view().tab === 'git') void doFetch() } },
      { id: 'ec-studio.code.pull', title: 'Pull', keys: ['p'], run: () => { if (view().tab === 'git') void doPull() } },
      { id: 'ec-studio.code.stash', title: 'Stash', keys: ['w'], run: () => { if (view().tab === 'git' && repo().isRepo) void doStashShortcut() } },
      { id: 'ec-studio.code.delBranch', title: 'Deletar branch', keys: ['d'], run: () => { if (view().tab === 'git' && repo().isRepo && repo().operation === '') void promptDeleteBranch() } },
      { id: 'ec-studio.code.continue', title: 'Continuar operação', keys: ['o'], run: () => { if (view().tab === 'git' && repo().operation !== '') void doContinue() } },
    ]

    const expandCommands = (suffix: string, enabled: () => boolean) =>
      codeKeySpecs.flatMap(spec =>
        spec.keys.map((key, idx) => ({
          id: idx === 0 ? `${spec.id}${suffix}` : `${spec.id}.${idx}${suffix}`,
          title: spec.title,
          bind: key,
          enabled,
          run: () => oncePerKey(spec.run),
        })),
      )

    const disposeCodeKeys = context.keymap.layer(() => ({
      mode: CODE_MODE,
      priority: 100,
      commands: expandCommands('', () => mode() !== 'insert'),
    }))

    const disposeActiveGlobalKeys = context.keymap.layer(() => ({
      mode: 'global',
      priority: 100,
      commands: expandCommands('.active', () => isCodeActive()),
    }))

    // ── Polling & Session Events ──
    void refreshAll()
    const repoTimer = setInterval(() => void refreshRepo(), REFRESH_MS)
    const specTimer = setInterval(() => void refreshSpec(), SPEC_REFRESH_MS)
    const overviewTimer = setInterval(() => void refreshOverview(), OVERVIEW_MS)
    const stopExec = context.data.on('session.execution.succeeded', () => void refreshAll())

    return () => {
      clearInterval(repoTimer)
      clearInterval(specTimer)
      clearInterval(overviewTimer)
      stopExec()
      popMode?.()
      disposeActiveGlobalKeys()
      disposeCodeKeys()
      disposeGlobalKeys()
      disposeRoute()
      disposeFooterStatus()
      disposeCollapsedBar()
      disposeSidebar()
    }
  },
})
