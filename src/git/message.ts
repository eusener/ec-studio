// git/message.ts: a mensagem do commit: o campo, e a gerada pelo modelo a partir do que entra.
import { createEffect, createSignal, on } from 'solid-js'

import type { Timer } from '../host.ts'
import { ICON } from '../icons.ts'
import { firstLine } from '../paths.ts'
import { changeOfBranch } from '../spec/parse.ts'
import * as ops from './commands.ts'
import type { Parts } from './parts.ts'

/** Quanto se espera pelo modelo. */
export const GENERATE_MS = 60_000

/** O que as Specs sabem das changes, para a mensagem citar o objetivo certo. */
export type Goals = {
  /** A change do branch, ou a em execução. */
  forBranch: (branch: string) => Promise<{ name: string; goal: string } | undefined>
  /** O objetivo de uma change; undefined quando ela não existe. */
  of: (change: string) => Promise<string | undefined>
}

export type Message = ReturnType<typeof createMessage>

export const createMessage = (parts: Parts, goals: Goals) => {
  const { core, repo, git, refuse, say, conflicts, readGitFile } = parts
  const { host, ui, busy } = core
  const [saved, setSaved] = createSignal('')
  /** O texto que o campo já tinha quando o merge parou: não é a mensagem dele. */
  let before = ''

  /** A do campo aberto, mesmo sem confirmar, ou a guardada. */
  const text = () => (ui.field()?.id === 'message' ? ui.drafts.get('message') : undefined) ?? saved()
  const set = (words: string) => {
    if (ui.field()?.id === 'message') ui.closeField()
    setSaved(words)
  }
  createEffect(on(() => repo.operation, operation => {
    if (operation === 'merge') before = text()
  }))

  /** A resposta do modelo, limpa; vazia, com o aviso, quando não veio. */
  const ask = async (prompt: string): Promise<string> => {
    let timer: Timer | undefined
    const late = new Promise<never>((_, reject) => {
      timer = host.clock.after(GENERATE_MS, () => reject(new Error(`sem resposta em ${GENERATE_MS / 1000} s`)))
    })
    try {
      const answer = await Promise.race([host.generateText(prompt), late])
      const words = ops.cleanMessage(answer ?? '')
      if (answer === undefined) refuse('geração indisponível: i escreve a mensagem')
      else if (words === '') refuse('o modelo não devolveu uma mensagem: i escreve')

      return words
    } catch (error) {
      refuse(`não consegui gerar a mensagem: ${firstLine(error instanceof Error ? error.message : String(error))}`)

      return ''
    } finally {
      timer?.cancel()
    }
  }
  const ofMerge = async (): Promise<string> => {
    const incoming = await ops.readIncoming(git(), readGitFile)
    // Só o branch que entra diz a change: não a que está em execução.
    const name = changeOfBranch(incoming.theirs.replace(/^(remotes\/)?[^/]+\/(?=feat\/)/, ''))
    const goal = name === '' ? undefined : await goals.of(name)

    return ask(`${ops.MERGE_SYSTEM}\n\n${ops.buildMergePrompt({ ...incoming, ours: repo.branch, ...(goal === undefined ? {} : { spec: { name, goal } }) })}`)
  }
  const ofStaged = async (): Promise<string> => {
    const { stat, diff } = await ops.readStaged(git())

    return ask(`${ops.SYSTEM}\n\n${ops.buildPrompt(stat, diff, await goals.forBranch(repo.branch))}`)
  }
  const generate = (): unknown => {
    const isMerge = repo.operation === 'merge'
    if (isMerge && conflicts().length > 0) return refuse('resolva os conflitos antes de gerar a mensagem do merge')
    if (!isMerge && !repo.changes.some(change => !ops.isConflict(change) && ops.isStaged(change))) {
      return refuse('nada em stage para descrever: marque arquivos com l ou a')
    }

    return busy('gerando mensagem…', async () => {
      const words = await (isMerge ? ofMerge() : ofStaged())
      if (words === '') return
      set(words)
      say(ICON.magic, `mensagem gerada: revise e ${isMerge ? 'continue com o' : 'faça o commit com c'}`)
    })
  }

  return {
    text,
    set,
    generate,
    /** A mensagem do merge que espera: só a escrita ou gerada depois que ele parou. */
    ofWaitingMerge: () => (repo.operation === 'merge' && text() !== before ? text().trim() : ''),
    /** Enter guarda o texto e chama `done`. */
    edit: (done: () => unknown) =>
      ui.openField(
        {
          id: 'message', at: 'message', label: 'mensagem do commit · Enter faz o commit', placeholder: 'feat(escopo): resumo', rows: 4,
          submit: async words => {
            setSaved(words.trim())
            if (words.trim() !== '') await done()
          },
        },
        text(),
      ),
  }
}
