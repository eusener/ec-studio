// cli.mjs <pasta> <nome> <argv…>: um CLI de provedor de mentira. Responde pelo plano da pasta, só para o
// argv exato, e anota cada chamada, com o texto de um --body-file.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [dir, ...argv] = process.argv.slice(2)
const file = argv.find(one => one.startsWith('--body-file='))?.slice('--body-file='.length)
appendFileSync(join(dir, 'log'), `${JSON.stringify({ argv, ...(file === undefined ? {} : { body: readFileSync(file, 'utf8') }) })}\n`)
const plan = JSON.parse(readFileSync(join(dir, 'plan.json'), 'utf8'))
const fits = (wanted, given) => (wanted.endsWith('*') ? given.startsWith(wanted.slice(0, -1)) : wanted === given)
const hits = plan.filter(one => one.argv.length === argv.length && one.argv.every((word, at) => fits(word, argv[at])))
let answer

for (const one of hits) {
  if (one.once !== true) {
    answer = one
    break
  }
  try {
    writeFileSync(join(dir, `used-${plan.indexOf(one)}`), '', { flag: 'wx' })
    answer = one
    break
  } catch {
    // Essa resposta já foi dada.
  }
}
if (answer === undefined) {
  appendFileSync(join(dir, 'unexpected'), `${argv.join(' ')}\n`)
  process.stderr.write(`comando não previsto: ${argv.join(' ')}\n`)
  process.exit(97)
}
if (answer.wait) await new Promise(done => setTimeout(done, answer.wait))
if (answer.file !== undefined) writeFileSync(answer.file, 'x')
process.stderr.write(answer.stderr ?? '')
process.stdout.write((answer.stdout ?? '').repeat(answer.repeat ?? 1), () => process.exit(answer.exitCode ?? 0))
