// Cenários de tech-manual sobre a skill e o manual.py. O que o script faz é conferido pelos testes em
// Python que vêm com ele; aqui eles rodam uma vez, e cada cenário aponta os seus.
import assert from 'node:assert/strict'
import { execFile, spawnSync } from 'node:child_process'
import { globSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, it } from 'node:test'
import { promisify } from 'node:util'

const DIR = 'skills/ec-studio-manual-tecnico'
const python = promisify(execFile)('python3', ['-B', '-m', 'unittest', 'discover', '-v', '-s', `${DIR}/tests`], { encoding: 'utf8', maxBuffer: 1 << 24 }).then(
  ({ stderr }) => ({ isOk: true, told: stderr }),
  (why: { stderr?: string }) => ({ isOk: false, told: String(why.stderr) }),
)
/** O teste em Python de nome dado rodou e passou. */
const passed = async (...names: string[]) => {
  const { told } = await python
  for (const name of names) assert.match(told, new RegExp(`^${name} \\([^]*?\\.\\.\\. ok$`, 'm'), `${name}\n${told.slice(-2000)}`)
}
const skill = readFileSync(`${DIR}/SKILL.md`, 'utf8')

describe('tech-manual: o script', () => {
  it('todos os testes em Python passam', async () => {
    const { isOk, told } = await python
    assert.ok(isOk, told)
    assert.match(told, /Ran 35 tests/)
  })
  it('tech-manual · Projeto Python', () => passed('test_projeto_python'))
  it('tech-manual · Configuração parcial', () => passed('test_configuracao_parcial'))
  it('tech-manual · Hash suspeito', () => passed('test_hash_suspeito'))
  it('tech-manual · Commit sumido', () => passed('test_commit_sumido'))
  it('tech-manual · Regex inválida', () => passed('test_regex_invalida', 'test_json_invalido', 'test_campo_desconhecido', 'test_repositorio_inexistente'))
  it('tech-manual · Manual do corePlatform', () => passed('test_manual_do_coreplatform'))
  it('tech-manual · Manual numa subpasta', () => passed('test_manual_numa_subpasta'))
  it('tech-manual · Sem manual', () => passed('test_sem_manual'))
  it('tech-manual · Leitura do painel', () => passed('test_leitura_do_painel', 'test_cobertura_json_igual_no_painel'))
  it('tech-manual · Manual novo abre sem internet', () => passed('test_sem_recurso_externo', 'test_classes_dos_templates_existem_no_css'))
  it('tech-manual · Regras no prompt', () => passed('test_regras_no_prompt'))
  it('tech-manual · Chave na página', () => passed('test_chave_na_pagina', 'test_segredo_do_config'))
  it('tech-manual · Chave num problema', () => passed('test_chave_num_problema'))
  it('tech-manual · Tema próprio', () => passed('test_tema_proprio'))
})

describe('tech-manual: o texto da skill', () => {
  it('não cita outro agente, nem outro projeto', () => {
    for (const path of globSync(`${DIR}/{SKILL.md,references/*.md,assets/novo/*}`)) {
      assert.doesNotMatch(readFileSync(path, 'utf8'), /Claude|CLAUDE|\/ec-studio:|ec-studio:|AskUserQuestion|subagent_type|TodoWrite|Task tool|Agent tool|corePlatform|coreFrontend|OceanBlue|guard-destructive-db/i, path)
    }
    // Em assets/legado e no script, os valores do corePlatform são só o padrão de um manual sem config.json.
    assert.doesNotMatch(readFileSync(`${DIR}/scripts/manual.py`, 'utf8'), /\/ec-studio:|Claude/)
  })
  it('tem os seis modos, e acha o script pela pasta da skill', () => {
    for (const mode of ['status', 'atualizar', 'indice', 'novo-modulo', 'benchmark', 'criar']) assert.match(skill, new RegExp(`^## Modo \`${mode}\``, 'm'))
    assert.match(skill, /Base directory for this skill:/)
    assert.match(skill, /nunca uma cópia que o projeto tenha/)
    assert.match(skill, /Sem a ferramenta de subagente nesta sessão[^\n]*um módulo por vez/)
  })
  it('sem manual, o script sai com 2 e uma linha', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ec-manual-'))
    after(() => rmSync(dir, { recursive: true, force: true }))
    const ran = spawnSync('python3', ['-B', `${DIR}/scripts/manual.py`, 'painel', '--json', '--raiz', dir], { encoding: 'utf8' })
    assert.equal(ran.status, 2)
    assert.match(ran.stderr, /^manual_tecnico\/ não encontrado a partir de [^\n]+\n$/)
  })
})
