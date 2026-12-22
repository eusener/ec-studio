// studio.ts: monta o ec-studio: o estado, as áreas e o que cada tecla faz.
import { createEffect, createMemo, createSignal, on } from 'solid-js'

import { createAgent } from './agent.ts'
import { createCi } from './ci/actions.ts'
import { createCore } from './core.ts'
import type { Action, Area, DrawContext } from './core.ts'
import { createDiffs } from './diff/state.ts'
import { diffLines, diffText } from './diff/view.ts'
import { createFiles } from './files/state.ts'
import { filesLines, previewLines } from './files/view.ts'
import { createDetect } from './forge/detect.ts'
import { createRepo } from './git/parts.ts'
import { createGitTab } from './git/tab.ts'
import { GIT_SUBS } from './git/subs.ts'
import { createHelix } from './helix.ts'
import type { Host } from './host.ts'
import { ICON } from './icons.ts'
import { createIssues } from './issues/state.ts'
import { helpLines } from './pane/help.ts'
import { cursorOf, ends, follow, rowsOf, step, stopsOf, warning } from './pane/lines.ts'
import type { Line, Seg } from './pane/lines.ts'
import { createUi, withOpen } from './pane/ui.ts'
import { createWindow } from './pane/window.ts'
import type { Screen } from './pane/window.ts'
import { createPrefs } from './prefs.ts'
import { createProject } from './project/state.ts'
import { projectDetail, projectLines } from './project/view.ts'
import { REFRESH_MS } from './repo.ts'
import { createSecurity } from './security/state.ts'
import { createSpecs } from './spec/state.ts'
import { specDetail, specLines } from './spec/view.ts'
import { MANUAL_KEYS, TABS, TAB_KEYS, TWO_COLUMNS, areaKey, commonKey, keyName } from './tabs.ts'
import type { KeyDef } from './tabs.ts'
import { createTests } from './tests-tab/state.ts'
import { testsDetail, testsLines } from './tests-tab/view.ts'
import type { Tab } from './types.ts'

export type Studio = ReturnType<typeof createStudio>
export type Hint = { key: string; label: string; run: () => unknown }

export const createStudio = (host: Host, screen: Screen) => {
  const prefs = createPrefs(host)
  const ui = createUi(host, { tab: TABS.some(one => one.tab === prefs.tab()) ? prefs.tab() : 'files' })
  const win = createWindow(host, screen, ui, prefs)
  ui.bindFocus(win.focused)
  const core = createCore(host, ui, win.wide)
  const agent = createAgent(core, win.toPrompt)
  const helix = createHelix(core)
  const { repo, load } = createRepo(core)
  const specs = createSpecs(core, repo, agent, helix, win.isOpen)
  const detect = createDetect(host)
  const project = createProject(core, agent, win.isOpen)
  const issues = createIssues(core, repo, specs, project, agent, helix, detect, win.isOpen)
  const ci = createCi(core, repo, agent, detect, win.isOpen)
  const security = createSecurity(core, repo, specs, agent, detect, win.isOpen)
  const git = createGitTab(core, repo, agent, helix, specs.goals, GIT_SUBS.map(make => make({ ci, security, repo })))
  const tests = createTests(core, repo, agent, helix, win.isOpen)
  ci.bindCurrent(() => git.current().id === 'ci')
  security.bindCurrent(() => git.current().id === 'security')
  specs.bindBranches(git.branches)
  const files = createFiles(core, repo, agent, helix)
  const diffs = createDiffs(core, repo, agent, helix, git.file)
  git.bindDiff(diffs.shown)
  /** O tamanho do desenho, dito por ele. */
  const [size, setSize] = createSignal({ width: 80, height: 24 })

  core.onRefresh(load, 'first')
  core.onRefresh(diffs.reload)
  core.onRefresh(git.reload)
  const refreshAll = () => Promise.all([core.refresh(), project.readOverview()])
  /** O `r`: tudo, e também as issues, o CI ou os alertas quando são eles que estão à mostra. */
  const refreshHere = () => Promise.all([tests.clear(), refreshAll(), issues.reload(), ci.reload(), security.reload(), project.reloadManual()])
  /** O fim de um turno do agente, que pode ter mexido em tudo, também no manual. */
  const turnEnded = () => Promise.all([refreshAll(), project.reloadManual()])

  const home = host.env('HOME')
  const specParts = () => ({ specs, ui, repo, issues })
  const AREAS: Readonly<Record<Tab, Area>> = {
    files: {
      lines: at => filesLines(files, repo, ui, at),
      detail: at => previewLines(files.preview(), at.width),
      reading: files.reading,
      actions: files.actions,
      back: files.back,
    },
    diff: {
      lines: at => diffLines(diffs, repo, ui, at),
      detail: () => diffText(diffs.shown()),
      reading: diffs.reading,
      actions: diffs.actions,
      back: diffs.back,
    },
    git: {
      lines: at => git.current().lines(at),
      detail: at => git.current().detail?.(at) ?? [],
      reading: () => git.current().reading?.() === true,
      get actions() {
        return git.current().actions
      },
      get keys() {
        return git.current().keys
      },
      get keysOf() {
        return git.current().label
      },
      back: () => git.current().back?.(),
      locked: () => git.current().locked?.() ?? '',
    },
    spec: {
      lines: at => specLines(specParts(), at),
      detail: at => specDetail(specParts(), at),
      reading: specs.reading,
      get actions() {
        return issues.problems.isListed() ? issues.problemActions : ui.state.specSub === 'issues' ? issues.actions : { ...specs.actions, 'new-issue': issues.actions['new-issue'] }
      },
      get keys() {
        return issues.keys()
      },
      get keysOf() {
        return issues.problems.isListed() ? 'problemas do manual' : undefined
      },
      back: () => (issues.problems.isListed() ? issues.problems.leave : specs.back()),
      locked: specs.locked,
    },
    project: {
      lines: at => projectLines(project, ui, home, at),
      detail: at => projectDetail(project, at.width),
      actions: project.actions,
      get keys() {
        return project.sub() === 'manual' ? MANUAL_KEYS : undefined
      },
      keysOf: 'Manual',
    },
    tests: {
      lines: at => testsLines(tests, ui, at),
      detail: at => testsDetail(tests, at.width),
      actions: tests.actions,
      back: tests.back,
    },
  }
  const area = () => AREAS[ui.state.tab]
  const keys = () => area().keys ?? TAB_KEYS[ui.state.tab]
  /** Leva a uma sub-aba da aba Git. */
  const openGitSub = (id: string) =>
    guarded(() => {
      setTab('git')
      git.setSub(id)
    })

  // ── Linhas à mostra ──
  const isSplit = createMemo(() => win.wide() && size().width >= TWO_COLUMNS)
  const listWidth = createMemo(() => (isSplit() ? Math.floor((size().width - 3) * 0.45) : size().width))
  const detailWidth = createMemo(() => (isSplit() ? size().width - 3 - listWidth() : size().width))
  /** Empilhado, o detalhe fica com a metade de baixo, sob uma régua. */
  const listHeight = createMemo(() => (win.wide() && !isSplit() ? Math.ceil((size().height - 1) / 2) : size().height))
  const detailHeight = createMemo(() => (isSplit() ? size().height : size().height - 1 - listHeight()))

  /** O erro de uma aba fica no lugar dela, e o resto do painel segue. */
  const safely = (width: number, draw: () => Line[]): Line[] => {
    try {
      return draw()
    } catch (error) {
      return warning('esta aba falhou ao desenhar', String(error), 'r atualiza; as outras abas continuam', width)
    }
  }
  const lines = createMemo(() => {
    const on: DrawContext = { width: listWidth(), wide: win.wide() }
    const { keys: own, keysOf } = area()
    if (ui.state.help) return helpLines(ui.state.tab, screen.chord(), on.width, own === undefined ? undefined : { ...(keysOf === undefined ? {} : { label: keysOf }), keys: own })
    const room = Math.max(1, listHeight() - 3)

    return safely(on.width, () =>
      withOpen(ui, area().lines(on), on.width).map(line => (line.field === undefined ? line : { ...line, field: { rows: Math.min(line.field.rows, room) } })),
    )
  })
  const detail = createMemo(() =>
    win.wide() && !ui.state.help ? safely(detailWidth(), () => area().detail?.({ width: detailWidth(), wide: true }) ?? []) : [],
  )
  const stops = createMemo(() => stopsOf(lines()))
  const cursor = createMemo(() => {
    const at = ui.state.cursor
    const first = ui.menu()?.items[0]?.key

    // A escolha do cursor sumiu de um menu aberto: ele fica no menu, não cai numa ação da aba.
    return cursorOf(stops(), first === undefined || stops().some(stop => stop.key === at) ? at : first)
  })
  ui.bindCursor(cursor)
  const total = createMemo(() => lines().reduce((sum, line) => sum + rowsOf(line), 0))
  const isReading = () => ui.state.help || area().reading?.() === true

  // A linha do cursor, e o menu ou campo aberto embaixo dela, ficam à vista.
  const inView = createMemo((): readonly [number, number] => {
    const at = stops().find(stop => stop.key === cursor())?.line ?? 0
    const all = lines()
    const field = all.findIndex(line => line.field !== undefined)
    const rowAt = (index: number) => all.slice(0, index).reduce((sum, line) => sum + rowsOf(line), 0)
    if (field !== -1) return [rowAt(field) - 1, rowAt(field + 1)]
    const count = ui.menu()?.items.length ?? 0
    const isMenu = count > 0 && at + count < all.length
    const from = rowAt(at)
    const to = isMenu ? rowAt(at + Math.min(count, listHeight() - 1)) : from
    // Nas pontas, vai junto o que não tem parada: o topo da aba, ou as últimas linhas dela.
    const isFirst = at === stops()[0]?.line && to < listHeight()
    const isLast = at === stops().at(-1)?.line && total() - from <= listHeight()

    return [isFirst ? 0 : from, isLast ? total() - 1 : to]
  }, undefined, { equals: (one, other) => one[0] === other[0] && one[1] === other[1] })
  createEffect(
    on([inView, listHeight, total], ([[from, to], height, all]) => {
      if (!isReading()) ui.setTop(top => follow(top, Math.max(0, from), to, height, all))
      else ui.setTop(top => Math.max(0, Math.min(top, all - height)))
    }),
  )
  // O texto que abre pelo fim pede um topo além dele: quem corta é a tela.
  const lastTop = () => Math.max(0, total() - listHeight())
  const lastDetailTop = () => Math.max(0, detail().length - detailHeight())
  const scroll = (by: number) => ui.setTop(top => Math.max(0, Math.min(Math.min(top, lastTop()) + by, lastTop())))
  const scrollDetail = (by: number) => ui.setDetailTop(top => Math.max(0, Math.min(Math.min(top, lastDetailTop()) + by, lastDetailTop())))

  // ── Navegação ──
  const guarded = (run: () => unknown) => {
    const why = area().locked?.() ?? ''
    if (why === '') return run()

    return core.notify(`${ICON.warn} ${why}`, 'warning')
  }
  const setTab = (tab: Tab) =>
    guarded(() => {
      if (tab !== ui.state.tab) {
        ui.reset({ tab })
        prefs.setTab(tab)
      } else ui.set({ help: false })
    })
  /** O que `h` fecha ou sobe agora: primeiro o que está aberto por cima. */
  const back = (): (() => unknown) | undefined => {
    const field = ui.field()
    if (ui.state.help) return () => ui.set({ help: false })
    if (field !== undefined) {
      return () => {
        ui.closeField()
        field.cancel?.()
      }
    }

    return ui.menu() !== undefined ? ui.closeMenu : area().back?.()
  }
  const leave = () => {
    if (ui.state.help) return ui.set({ help: false })
    if (win.wide()) win.shrink()

    return screen.focusPrompt()
  }
  const move = (by: 1 | -1) => (isReading() ? scroll(by) : ui.moveTo(step(stops(), cursor(), by)))
  const page = (by: 1 | -1) => (win.wide() && !ui.state.help ? scrollDetail(by * (detailHeight() - 1)) : scroll(by * (listHeight() - 1)))
  const openHere = () => (ui.state.help ? undefined : stops().find(stop => stop.key === cursor())?.press())

  const stepSub = (by: 1 | -1) =>
    ui.state.tab === 'spec' ? void specs.stepSub(by) : ui.state.tab === 'git' ? guarded(() => git.stepSub(by)) : ui.state.tab === 'tests' ? tests.stepSub(by) : ui.state.tab === 'project' ? project.stepSub() : undefined
  /** As sub-abas da aba à mostra. */
  const subs = (): { label: string; isOn: boolean; press: () => unknown; badge?: Seg | undefined }[] =>
    ui.state.help ? []
    : ui.state.tab === 'spec'
      ? specs.subs().map(({ sub, label }) => ({ label, isOn: ui.state.specSub === sub, press: () => specs.setSub(sub) }))
    : ui.state.tab === 'git' && repo.isRepo ? git.subs().map(one => ({ ...one, press: () => guarded(one.press) }))
    : ui.state.tab === 'tests' ? tests.subs()
    : ui.state.tab === 'project' ? project.subs()
    : []

  const COMMON: Readonly<Record<string, () => unknown>> = {
    down: () => move(1),
    up: () => move(-1),
    open: openHere,
    back: () => back()?.(),
    ends: () => (isReading() ? ui.setTop(top => (top === 0 ? lastTop() : 0)) : ui.moveTo(ends(stops(), cursor()))),
    'sub-prev': () => stepSub(-1),
    'sub-next': () => stepSub(1),
    'page-down': () => page(1),
    'page-up': () => page(-1),
    workbench: win.toggleWorkbench,
    refresh: refreshHere,
    collapse: win.collapse,
    quit: () => (win.wide() ? leave() : undefined),
    leave,
    help: () => {
      ui.set({ help: !ui.state.help })
      ui.setTop(0)
    },
  }
  const actionOf = (def: KeyDef | undefined): Action | undefined => (def === undefined || ui.state.help ? undefined : area().actions[def.id])

  /** Uma tecla solta em CODE. A que não vale aqui não faz nada. */
  const press = (key: string) => {
    const common = commonKey(key)
    const tab = TABS[Number(key) - 1]
    if (common !== undefined) return ui.press(common.keys[0] ?? key, COMMON[common.id] ?? (() => undefined))
    if (tab !== undefined) return ui.press(key, () => setTab(tab.tab))
    const def = areaKey(keys(), key)
    const action = actionOf(def)

    return action?.when() === true ? ui.press(def?.keys[0] ?? key, action.run) : ui.disarm()
  }
  /** Um clique vale o mesmo que `l` na linha; um campo ou menu que abra ganha o teclado. */
  const click = (key: string | undefined, run: () => unknown) => {
    if (key !== undefined) ui.moveTo(key)
    ui.press('clique', run)
    if (ui.state.editing || ui.menu() !== undefined) win.focus()
  }

  /** As teclas que valem com o cursor onde está. */
  const hints = createMemo((): Hint[] => {
    if (ui.state.help) return []

    return keys().flatMap(def => {
      const action = area().actions[def.id]

      return action?.when() === true ? [{ key: keyName(def.keys[0] ?? ''), label: action.label?.() ?? def.label, run: action.run }] : []
    })
  })

  // Outra pasta de projeto: tudo recomeça.
  createEffect(
    on(host.session.cwd, () => {
      files.restart()
      diffs.restart()
      git.restart()
      specs.restart()
      issues.restart()
      ci.restart()
      security.restart()
      tests.restart()
      project.restart()
      ui.reset()
      void refreshAll()
    }),
  )
  const timer = host.clock.every(REFRESH_MS, () => {
    void core.tick()
    project.tick()
  })

  return {
    host, ui, win, screen, repo, specs, issues, ci, security, project, lines, detail, cursor, hints, subs, setTab, openGitSub, press, click, back, scroll, scrollDetail,
    refreshAll, refreshHere, turnEnded, setSize, isSplit, listWidth, detailWidth, listHeight, detailHeight, total,
    top: () => Math.min(ui.top(), lastTop()),
    detailTop: () => Math.min(ui.detailTop(), lastDetailTop()),
    stop: () => {
      timer.cancel()
      specs.stop()
      issues.stop()
      ci.stop()
      tests.stop()
    },
  }
}
