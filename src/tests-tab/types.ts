// tests-tab/types.ts: o que o qualidade.py responde a `painel --json`.
export type TestCase = {
  arquivo: string
  nome: string
  estado: 'passou' | 'falhou' | 'pulado'
  ms: number | null
  mensagem: string
}

export type TestRun = {
  carimbo: string
  tipo: 'todos' | 'arquivo' | 'falhados' | 'cobertura'
  duracao_ms: number
  /** O código de saída do comando. */
  saida: number
  tempo_esgotado: boolean
  sem_resultado: boolean
  saida_inicio: string
  aviso: string | null
  testes: TestCase[]
}

export type FileCoverage = {
  arquivo: string
  pct: number
  /** As faixas de linhas; null quando o formato não as traz. */
  sem_cobertura: [number, number][] | null
}

export type Coverage = {
  total: number | null
  dica: string | null
  arquivos: FileCoverage[]
  diferenca_pp: number | null
  /** Falso quando o comando mudou desde a anterior; null sem anterior. */
  comparavel: boolean | null
  saida_inicio: string
}

export type SlowTest = { arquivo: string; nome: string; ms: number }
export type FlakyTest = { arquivo: string; nome: string; passou: number; falhou: number }
export type SpecRow = {
  tipo: 'spec' | 'change'
  nome: string
  arquivo: string
  total: number
  /** null sem nenhuma execução completa. */
  com_teste: number | null
  sem_teste: string[]
}

export type TestsPanel = {
  raiz: string
  config: { runner?: unknown; comando: string[]; args_resultado?: string[] | null; comando_cobertura?: string[] | null } | null
  config_erro: string | null
  detectado: string | null
  /** A execução em andamento, de qualquer sessão, pela trava no disco. */
  rodando: { argv: string[] } | null
  ultima: TestRun | null
  cobertura: Coverage | null
  lentos: SlowTest[] | null
  instaveis: FlakyTest[]
  specs: { existe: boolean; completa: boolean; linhas: SpecRow[] }
}
