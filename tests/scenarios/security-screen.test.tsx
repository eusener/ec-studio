// A sub-aba Segurança na tela de verdade, com um `gh` de mentira: as larguras, a coluna do Workbench e
// o texto de terceiros.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { KINDS } from '../../src/security/group.ts'
import type { SecurityKind } from '../../src/security/group.ts'
import { locationsArgv, securityArgv } from '../../src/forge/github-security.ts'
import { docked, workbench } from '../base.ts'
import { answerOf, clis, remotes } from '../forge-base.ts'
import type { Rule } from '../forge-base.ts'
import type { Ran } from '../../src/exec.ts'
import { put } from '../harness.tsx'
import { NONE, RECORDED, dep, linesOf, recorded } from '../security-base.ts'
import type { Answers } from '../security-base.ts'

/** Só a resposta, sem o comando gravado, que é de outro repositório. */
const answerIn = (ran: Answers[SecurityKind]): object => {
  const { exitCode, stdout, stderr } = ran as Ran

  return { exitCode, stdout, stderr }
}
const rulesOf = (some: Partial<Pick<Answers, SecurityKind>> = {}): Rule[] => [
  ['gh repo set-default --view', {}],
  ...KINDS.map((kind): Rule => [securityArgv('acme/app', kind), answerIn(some[kind] ?? RECORDED()[kind])]),
  [locationsArgv('acme/app', 1), answerOf('sintetico-github-security-locations')],
]
type Given = { width?: number; some?: Partial<Pick<Answers, SecurityKind>>; isWide?: boolean; prepare?: (dir: string) => void; urls?: Record<string, string> }
const onScreen = async ({ width = 46, some, isWide = false, prepare, urls }: Given = {}) => {
  const cli = clis(rulesOf(some))
  const { s, dir } = await (isWide ? workbench : docked)({ ...(isWide ? { terminal: width } : { width }), height: 50, prepare: made => (remotes(urls)(made), prepare?.(made)) })
  await s.key('3')
  await s.until(/Segurança/)
  for (const key of [']', ']']) await s.key(key)

  return { s, dir, cli }
}

describe('segurança: na tela', () => {
  for (const width of [46, 100]) {
    it(`a lista e o detalhe cabem em ${width} colunas`, async () => {
      const { s } = await onScreen({ width })
      const list = await s.until(/vitest \(npm\)/)
      assert.match(list, /Segurança\s+⚠ 2 crít · 4 alta/)
      assert.match(list, /❯ ▸ Amazon AWS Access K.* · 1 alerta · crítica/)
      await s.goTo(/▸ GitHub Personal/)
      for (const key of ['l', 'j', 'l']) await s.key(key)
      const detail = await s.until(/commit a1b2c3d/)
      assert.match(detail, /secret-scanning#1 +crítica/)
      assert.match(detail, /validade: ativo/)
      assert.match(detail, /config\/deploy\.env:3/)
      await s.key('h')
      await s.until(/❯ +#1 crítica/)
    })
  }
  it('os três contadores e a falha cabem ao lado do rótulo em 46 colunas', async () => {
    const { s } = await onScreen({ some: { dependabot: recorded('sintetico-github-security-no-scope') } })
    assert.match(await s.until(/gh auth refresh -s/), /Status +CI +Segurança +⚠ 2 crít · 3 alta · \?/)
  })
  it('security-alerts · Escape na descrição', async () => {
    const evil = '\u001b[31mvermelho\u001b[0m \u001b]0;titulo\u0007 \u009b2J fim \u202eavesso'
    const { s } = await onScreen({ width: 100, some: { dependabot: linesOf(dep(1, { description: evil, summary: evil, package: `v\u001b[7mi` })), 'code-scanning': NONE, 'secret-scanning': NONE } })
    await s.until(/vi \(npm\)/)
    for (const key of ['l', 'j', 'l']) await s.key(key)
    const told = await s.until(/vermelho/)
    assert.match(told, /vermelho {2,}2J fim avesso/)
    assert.doesNotMatch(told, /[\u001b\u009b\u0007\u202e]|\[31m|titulo/)
    const spans = s.screen.captureSpans().lines.flatMap(line => line.spans)
    const [plain] = spans.filter(one => one.text.includes('vermelho'))
    const [other] = spans.filter(one => one.text.includes('escopo'))
    assert.deepEqual(plain?.fg.toInts(), other?.fg.toInts())
  })
  it('no Workbench, o detalhe fica ao lado da lista', async () => {
    const { s } = await onScreen({ width: 150, isWide: true })
    await s.until(/vitest \(npm\)/)
    await s.goTo(/▸ vitest/)
    for (const key of ['l', 'j']) await s.key(key)
    const told = await s.until(/versão corrigida: 4\.1\.11/)
    assert.match(told, /❯ +#1 média .*│/)
  })
  it('a change que cita o alerta aparece no grupo dele', async () => {
    const { s } = await onScreen({
      width: 100,
      prepare: dir => put(dir, {
        'openspec/config.yaml': 'schema: spec-driven\n', 'openspec/changes/fix-vitest/.openspec.yaml': 'schema: spec-driven\ncreated: 2026-01-01\n',
        'openspec/changes/fix-vitest/INTENT.md': '---\nchange: fix-vitest\nalerts: [dependabot#2]\n---\n# Intent\n', 'openspec/changes/fix-vitest/proposal.md': '# Proposal\n',
        'openspec/changes/archive/2026-12-10-antiga/INTENT.md': '---\nchange: antiga\nalerts: [dependabot#3]\n---\n# Intent\n',
      }),
    })
    const told = await s.until(/⇐ fix-vitest 1\/2/)
    assert.match(told, /⇐ antiga \(arquivada\) 1\/1/)
  })
  it('num repositório do GitLab, o gh não é chamado', async () => {
    const { s, cli } = await onScreen({ urls: { origin: 'https://gitlab.com/acme/app.git' }, width: 100 })
    await s.until(/só são lidos no GitHub/)
    assert.equal(cli.count('gh'), 0)
  })
})
