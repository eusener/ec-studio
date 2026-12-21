// git/tags.ts: a seção Tags: as mais recentes, criar uma no HEAD e enviar ao remoto.
import { ICON } from '../icons.ts'
import { BLANK, button, cell, seg, title } from '../pane/lines.ts'
import type { Line } from '../pane/lines.ts'
import type { Repo } from '../types.ts'
import * as ops from './commands.ts'
import type { Parts } from './parts.ts'

export type Tags = ReturnType<typeof createTags>

export const createTags = ({ core, repo, git, say, refuse, attempt }: Parts) => ({
  create: () =>
    core.ui.openField(
      {
        id: 'tag-new', at: 'tag-new', label: 'nova tag', placeholder: 'v1.2.0',
        submit: text =>
          text.trim() === ''
            ? undefined
            : attempt('criando a tag…', async () => {
                const made = await ops.createTag(git(), text)

                if (made.kind === 'invalid') refuse(`"${text.trim()}" não é um nome de tag válido`)
                else if (made.kind === 'exists') refuse(`a tag ${text.trim()} já existe`)
                else if (made.kind === 'failed') core.fail('tag', made.ran)
                else say(ICON.check, `tag ${made.name} no HEAD`)

                return made.kind === 'done'
              }),
      },
      '',
    ),
  send: (name: string) => {
    const remote = ops.defaultRemote(repo)

    return remote === ''
      ? refuse('não há remoto definido: nada foi enviado')
      : core.busy(`enviando ${name}…`, async () => {
          if (!core.fail('enviar tag', await ops.pushTag(git(), remote, name))) say(ICON.tag, `${name} enviada ao ${remote}`)
        })
  },
})

export const tagLines = (repo: Repo, made: Tags): Line[] => [
  BLANK,
  title(ICON.tag, 'Tags', 'git', String(repo.tags.length)),
  ...repo.tags.map((tag): Line => ({
    cells: [{ segs: [seg(tag.name), seg(` · ${tag.age}`, 'dim')], flex: 'end' }],
    right: [button(`tag:${tag.name}`, 'enviar', 'link', () => made.send(tag.name))],
  })),
  { cells: [button('tag-new', 'nova tag', 'brand', made.create)] },
]
