// tests-tab/script.ts: as chamadas ao qualidade.py da skill ec-studio-qualidade, que detecta, roda e
// guarda tudo. O script vem com o plugin e grava o mesmo formato do ec-studio do Claude Code (skills/ORIGEM.md).
import { fileURLToPath } from 'node:url'

import { isMissing } from '../exec.ts'
import type { System } from '../host.ts'
import { firstLine } from '../paths.ts'

/** Achado a partir deste arquivo, e não da pasta de configuração: vale por qualquer link de instalação. */
export const SCRIPT = fileURLToPath(new URL('../../skills/ec-studio-qualidade/scripts/qualidade.py', import.meta.url))

/** Quanto pode levar uma leitura (`painel`, `detectar`, `rodar --so-argv`). */
export const READ_MS = 30_000
/** Quanto o painel espera uma execução. O script encerra a suíte aos 585 s, e assim grava antes disto. */
export const RUN_MS = 600_000
export const NO_PYTHON = 'a aba Testes precisa do python3: instale o python3 (3.9 ou mais novo) e tecle r'

export type Answer = { kind: 'ok'; data: Record<string, unknown> } | { kind: 'late' } | { kind: 'failed'; error: string }

/** `mode: 'run'` é a execução em si: destacada, continua mesmo sem o painel e sem o OpenCode. */
export const callScript = async (system: System, root: string, args: readonly string[], mode: 'read' | 'run' = 'read'): Promise<Answer> => {
  const argv = ['python3', SCRIPT, ...args, '--raiz', root]
  const ran = mode === 'run' ? await system.process.detached(argv, root, RUN_MS) : await system.process.run(argv, root, READ_MS)

  if (ran.isLate === true) return { kind: 'late' }
  if (isMissing(ran)) return { kind: 'failed', error: NO_PYTHON }
  if (ran.exitCode !== 0) {
    // De um erro do Python, a causa é a última linha.
    return { kind: 'failed', error: firstLine(ran.stderr.trim().split('\n').at(-1) ?? '') || `qualidade.py saiu com ${ran.exitCode}` }
  }
  try {
    const data: unknown = JSON.parse(ran.stdout)
    if (data !== null && typeof data === 'object' && !Array.isArray(data)) return { kind: 'ok', data: data as Record<string, unknown> }
  } catch {
    // Cai na resposta inesperada.
  }

  return { kind: 'failed', error: 'qualidade.py: resposta inesperada' }
}
