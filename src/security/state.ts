// security/state.ts: a sub-aba Segurança: quando os alertas são lidos, os locais dos segredos, o que
// está aberto na lista e o que cada tecla faz. Nenhuma muda um alerta no GitHub.
import { batch, createEffect, createMemo, createSignal, on } from 'solid-js'

import type { Agent } from '../agent.ts'
import type { Action, Core } from '../core.ts'
import { askRemote } from '../forge/choose.ts'
import type { Detect } from '../forge/detect.ts'
import { readAlerts, readLocations } from '../forge/github-security.ts'
import type { Failure, Forge } from '../forge/types.ts'
import { ICON } from '../icons.ts'
import type { Repo, SpecProject } from '../types.ts'
import { MAX_ASKED, securityAsk } from './ask.ts'
import { KINDS, KIND_NAME, alertsIn, changesOf, groupsOf, linksOf, nextFilter, pageOf, summaryOf } from './group.ts'
import type { AlertGroup, Filter, KindRead, Kinds, SecretPlaces, SecurityAlert, SecurityKind } from './group.ts'

/** Abrir a sub-aba lê de novo o que é mais velho que isto. */
export const STALE_MS = 5 * 60_000
/** Os segredos cujos locais são lidos ao mesmo tempo. */
const PLACES_AT_ONCE = 5
/** Quanto o cursor descansa num segredo antes de o Workbench buscar os locais dele. */
const REST_MS = 300

export type SecurityFailure = Extract<Failure, '' | 'no-cli' | 'no-login' | 'no-repo'> | 'not-github' | 'failed'
export type SecurityState = {
  /** A hora da última leitura; undefined antes da primeira. */
  readAt: number | undefined
  isLoading: boolean
  project: string
  remotes: readonly string[]
  forge: Forge | undefined
  /** Por que nenhum tipo pôde ser lido. */
  failure: SecurityFailure
  error: string
  kinds: Kinds
}
const UNREAD: KindRead = { alerts: [], isCut: false }
const NO_KINDS: Kinds = { dependabot: UNREAD, 'code-scanning': UNREAD, 'secret-scanning': UNREAD }
const EMPTY: SecurityState = { readAt: undefined, isLoading: false, project: '', remotes: [], forge: undefined, failure: '', error: '', kinds: NO_KINDS }

export const rowOf = { group: (key: string) => `sgrp:${key}`, alert: (id: string) => `salert:${id}`, kind: (kind: SecurityKind) => `skind:${kind}`, cut: (kind: SecurityKind) => `scut:${kind}` }

export type Security = ReturnType<typeof createSecurity>

export const createSecurity = (core: Core, repo: Repo, specs: { project: SpecProject }, agent: Agent, detect: Detect, isOpen: () => boolean) => {
  const { host, ui, notify } = core
  const [state, setState] = createSignal<SecurityState>(EMPTY)
  const patch = (some: Partial<SecurityState>) => setState(was => ({ ...was, ...some }))
  const [places, setPlaces] = createSignal<Readonly<Record<string, SecretPlaces>>>({})
  const [filters, setFilters] = createSignal<Readonly<Record<string, Filter>>>({})
  const [opened, setOpened] = createSignal<ReadonlySet<string>>(new Set())
  const [detail, setDetail] = createSignal('')
  /** O grupo cujo pedido espera os locais dos segredos. */
  const [asking, setAsking] = createSignal('')
  // Um sinal: quem diz isso só existe depois daqui, e a conta de `isSeen` já foi feita.
  const [isCurrent, setIsCurrent] = createSignal<() => boolean>(() => false)
  const isGitSeen = createMemo(() => ui.state.tab === 'git' && repo.isRepo && isOpen())
  const isSeen = createMemo(() => isGitSeen() && isCurrent()())
  const session = () => host.session.id() ?? ''
  const filter = (): Filter => filters()[session()] ?? ''

  // ── Leitura ──
  /** Muda quando se passa a ler outro lugar: a resposta do anterior é jogada fora. */
  let turn = 0
  const read = async (): Promise<void> => {
    if (state().isLoading) return
    const mine = turn
    const cwd = host.session.cwd()
    const end = (some: Partial<SecurityState>) => {
      if (mine === turn) patch({ readAt: host.clock.now(), isLoading: false, error: '', ...some })
    }
    patch({ isLoading: true })
    try {
      const found = await detect.find(cwd)
      if (mine !== turn) return
      const { project, remotes } = found
      patch({ project, remotes })
      if (found.kind === 'no-repo') return end({ forge: undefined, failure: 'no-repo', error: found.error, kinds: NO_KINDS })
      if (found.kind === 'unknown-host') return end({ forge: undefined, failure: 'not-github', error: found.host, kinds: NO_KINDS })
      const { forge } = found
      if (forge.kind !== 'github') return end({ forge, failure: 'not-github', error: forge.host, kinds: NO_KINDS })

      const told = await Promise.all(KINDS.map(kind => readAlerts(host, cwd, forge.repo, kind)))
      if (mine !== turn) return
      const blocked = told.find(one => 'blocked' in one)
      if (blocked !== undefined) return end({ forge, failure: blocked.blocked, kinds: NO_KINDS })
      // O tipo que falhou fica com os alertas de antes, se eram do mesmo repositório.
      const was = state().forge?.repo === forge.repo ? state().kinds : NO_KINDS
      const kinds = Object.fromEntries(KINDS.map((kind, at): [SecurityKind, KindRead] => {
        const one = told[at]!

        return [kind, 'alerts' in one ? one : { ...was[kind], ...('fault' in one ? { fault: one.fault } : {}) }]
      })) as Kinds
      batch(() => {
        end({ forge, failure: '', kinds })
        setPlaces({})
        // O GitHub fechou o alerta que estava aberto aqui.
        if (!alertsIn(kinds).some(one => one.id === detail())) setDetail('')
      })
      const shown = alertHere()
      if (shown !== undefined && (detail() !== '' || core.wide())) void readPlaces(shown)
    } catch {
      end({ failure: 'failed' })
    }
  }

  // ── Locais de um segredo ──
  const reading = new Map<string, Promise<SecretPlaces>>()
  /** Lê uma vez os locais de um segredo; de novo depois de uma falha. */
  const readPlaces = (alert: SecurityAlert): Promise<SecretPlaces | undefined> => {
    const { forge } = state()
    const known = places()[alert.id]
    if (alert.kind !== 'secret-scanning' || forge === undefined) return Promise.resolve(undefined)
    if (known !== undefined && !known.isLoading && known.fault === undefined) return Promise.resolve(known)
    const key = `${turn} ${state().readAt} ${alert.id}`
    const running = reading.get(key)
    if (running !== undefined) return running
    const put = (told: SecretPlaces) => {
      if (key === `${turn} ${state().readAt} ${alert.id}`) setPlaces(was => ({ ...was, [alert.id]: told }))

      return told
    }
    put({ isLoading: true, locations: [] })
    const made = readLocations(host, host.session.cwd(), forge.repo, alert.number)
      .catch(() => ({ fault: { cause: 'failed', status: 0 } }) as const)
      .then(told => put({ isLoading: false, locations: [], ...told }))
      .finally(() => reading.delete(key))
    reading.set(key, made)

    return made
  }

  // ── A lista ──
  const links = createMemo(() => linksOf(specs.project.changes, specs.project.archived))
  const all = createMemo(() => groupsOf(alertsIn(state().kinds)))
  const groups = createMemo(() => all().filter(one => filter() === '' || one.kind === filter()))
  /** O alerta aberto no lugar da lista; no Workbench ele fica ao lado. */
  const shown = createMemo(() => (core.wide() || detail() === '' ? undefined : alertsIn(state().kinds).find(one => one.id === detail())))
  const under = (prefix: string): string | undefined => (isSeen() && ui.cursor().startsWith(prefix) ? ui.cursor().slice(prefix.length) : undefined)
  const alertHere = (): SecurityAlert | undefined => {
    const id = under('salert:')

    return shown() ?? (id === undefined ? undefined : groups().flatMap(one => one.alerts).find(one => one.id === id))
  }
  const groupHere = (): AlertGroup | undefined => {
    const key = alertHere()?.group ?? under('sgrp:')

    return key === undefined ? undefined : all().find(one => one.key === key)
  }
  const kindHere = (): SecurityKind | undefined => (groupHere()?.kind ?? KINDS.find(kind => [rowOf.kind(kind), rowOf.cut(kind)].includes(ui.cursor())))

  const toggle = (group: AlertGroup) =>
    batch(() => {
      ui.moveTo(rowOf.group(group.key))
      setOpened(was => new Set(was.has(group.key) ? [...was].filter(key => key !== group.key) : [...was, group.key]))
    })
  const open = (alert: SecurityAlert) => {
    batch(() => {
      ui.moveTo(rowOf.alert(alert.id))
      if (core.wide()) return
      setDetail(alert.id)
      ui.setTop(0)
    })
    void readPlaces(alert)
  }
  const back = (): (() => unknown) | undefined => {
    const alert = shown()
    if (alert !== undefined) {
      return () =>
        batch(() => {
          setDetail('')
          ui.moveTo(rowOf.alert(alert.id))
        })
    }
    const here = alertHere() === undefined ? undefined : groupHere()

    return here === undefined ? undefined : () => toggle(here)
  }

  // ── Ações ──
  const isReady = () => isSeen() && ui.menu() === undefined && state().readAt !== undefined && state().failure === ''
  const askKey = (group: AlertGroup) => `sec-new:${group.key}`
  /** O que o segundo toque confirma. */
  const askWords = (group: AlertGroup): string => {
    const [name] = changesOf(links(), group)

    return name === undefined ? 'substituir rascunho' : `já tem change: ${name}`
  }
  const typed = () => host.prompt.read()?.trim() ?? ''
  /** Põe no prompt o pedido da correção do grupo; os locais dos segredos que vão nele são lidos antes. */
  const requestChange = async () => {
    const group = groupHere()
    const { forge } = state()
    if (group === undefined || forge === undefined || asking() !== '') return
    const before = typed()
    if ((before !== '' || changesOf(links(), group).length > 0) && !ui.confirmed(askKey(group))) return
    const mine = turn
    const found = new Map<string, SecretPlaces>()

    if (group.kind === 'secret-scanning') {
      const queue = group.alerts.slice(0, MAX_ASKED)
      const work = async () => {
        for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
          const told = await readPlaces(next)
          if (told !== undefined) found.set(next.id, told)
        }
      }
      setAsking(group.key)
      await Promise.all(Array.from({ length: PLACES_AT_ONCE }, work)).finally(() => setAsking(''))
      if (mine !== turn) return
      if (typed() !== before) return notify(`${ICON.warn} o prompt mudou enquanto os locais eram lidos: tecle n de novo`, 'warning')
    }
    await agent.replace(securityAsk(group, found, pageOf(webOf(forge), group.kind, group)))
  }
  const webOf = (forge: Forge): string => `${forge.scheme}://${forge.host}/${forge.repo}`
  const urlHere = (): string => {
    const { forge } = state()
    const alert = alertHere()
    const kind = kindHere()

    return alert !== undefined ? alert.url : forge === undefined || kind === undefined ? '' : pageOf(webOf(forge), kind, groupHere())
  }
  const stepFilter = () =>
    batch(() => {
      const next = nextFilter(filter())
      const isGone = next !== '' && kindHere() !== undefined && kindHere() !== next
      setFilters(was => ({ ...was, [session()]: next }))
      if (isGone) ui.moveTo('')
    })
  const actions = {
    'new-change': {
      when: () => isReady() && groupHere() !== undefined,
      run: requestChange,
      label: () => {
        const group = groupHere()

        return asking() !== '' ? 'lendo locais…' : group === undefined ? 'nova change' : ui.ask(askKey(group), 'nova change', askWords(group))
      },
    },
    browse: { when: () => isReady() && urlHere() !== '', run: () => void host.openUrl(urlHere()) },
    filter: {
      // Sem um remoto escolhido, o texto da falha manda tocar `t` para escolher.
      when: () => (isReady() && shown() === undefined) || (isSeen() && state().failure === 'no-repo' && state().remotes.length > 1),
      run: () => (isReady() ? stepFilter() : askRemote(ui, 'vêm os alertas', state().remotes, state().forge, name => detect.setRemote(state().project, name))),
      label: () => (!isReady() ? 'remoto' : filter() === '' ? 'filtro' : `filtro: ${KIND_NAME[filter() as SecurityKind]}`),
    },
  } satisfies Record<string, Action>

  // ── Quando ler ──
  createEffect(on([isGitSeen, () => state().readAt === undefined], ([isHere, isNew]) => {
    if (isHere && isNew) void read()
  }))
  createEffect(on(isSeen, isHere => {
    const { readAt } = state()
    if (isHere && readAt !== undefined && host.clock.now() - readAt > STALE_MS) void read()
  }))
  // No Workbench, o segredo do cursor está aberto ao lado, e os locais dele com ele.
  createEffect(on(() => (core.wide() ? alertHere()?.id : undefined), id => {
    if (id?.startsWith('secret-scanning#') !== true) return
    host.clock.after(REST_MS, () => {
      const alert = alertHere()
      if (core.wide() && alert?.id === id && places()[id] === undefined) void readPlaces(alert)
    })
  }))

  const restart = () => {
    turn++
    batch(() => {
      setState(EMPTY)
      setPlaces({})
      setOpened(new Set<string>())
      setDetail('')
    })
  }
  detect.onChange(restart)

  return {
    ui,
    state,
    places: (id: string): SecretPlaces | undefined => places()[id],
    links,
    filter,
    groups,
    isGroupOpen: (key: string): boolean => opened().has(key),
    shown,
    alertHere,
    groupHere,
    asking,
    askKey,
    askWords,
    actions,
    toggle,
    open,
    back,
    /** O detalhe ocupa a coluna do painel: `j` e `k` rolam. */
    reading: () => shown() !== undefined,
    /** Nada antes da primeira leitura, nem quando não há o que ler. */
    summary: createMemo(() => {
      const { readAt, failure, kinds } = state()

      return readAt === undefined || failure !== '' ? undefined : summaryOf(kinds)
    }),
    bindCurrent: (seen: () => boolean) => void setIsCurrent(() => seen),
    /** O `r`: só com a sub-aba à mostra, e nunca duas leituras juntas. */
    reload: async () => {
      if (!isSeen() || state().isLoading) return
      detect.forget()
      await read()
    },
    restart,
  }
}
