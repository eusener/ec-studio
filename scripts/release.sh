#!/usr/bin/env bash
# Publica uma versão do ec-studio: confere os tipos, os testes e a documentação, sobe a versão, commita,
# cria a tag ec-studio-v<versão>, envia o branch e a tag ao origin e cria a página de release.
#
#   scripts/release.sh [patch|minor|major] [--yes] [--dry-run]
#
#   --yes      publica sem perguntar; obrigatório sem terminal
#   --dry-run  faz as conferências, mostra o resumo e não muda nada
#
# Só no branch main, com a árvore limpa e em dia com o origin/main. Se o envio falhar, o commit e a tag
# ficam nesta máquina, e rodar de novo envia essa mesma versão.
set -euo pipefail

main() {
local PREFIX=ec-studio-v FILES=(package.json package-lock.json docs/index.html)
cd "$(dirname "$0")/.."
die() { echo "✘ $1" >&2; shift; for line in "$@"; do echo "  $line" >&2; done; exit 1; }

local bump=patch yes=0 dry=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    patch | minor | major) bump=$1 ;;
    --yes) yes=1 ;;
    --dry-run) dry=1 ;;
    -h | --help) sed -n '2,12p' scripts/release.sh | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) die "argumento desconhecido: $1" ;;
  esac
  shift
done

# ── O estado do repositório e do origin ──
local out
out=$(git fetch --quiet --tags origin 2>&1) || die "não consegui ler o origin: ${out%%$'\n'*}" "nada mudou"
[[ "$(git branch --show-current)" == main ]] || die "publique a partir do branch main (este é o $(git branch --show-current))"
out=$(git status --porcelain --untracked-files=all)
[[ -z "$out" ]] || die "há mudanças fora de um commit:" "$out"
git rev-parse --quiet --verify origin/main > /dev/null || die "o origin não tem o branch main"
git merge-base --is-ancestor origin/main HEAD || die "o main está atrás do origin/main, ou os dois divergiram" "rode antes: scripts/update.sh"
[[ $yes == 1 || $dry == 1 || -t 0 ]] || die "sem um terminal para confirmar, só com --yes"

local old new tag remote here pending=() resume=0 prev
old=$(node -p 'require("./package.json").version')
[[ "$old" =~ ^([0-9]+)\.([0-9]+)\.([0-9]+)$ ]] || die "a versão do package.json não é x.y.z: $old"
case $bump in
  major) new=$((BASH_REMATCH[1] + 1)).0.0 ;;
  minor) new=${BASH_REMATCH[1]}.$((BASH_REMATCH[2] + 1)).0 ;;
  patch) new=${BASH_REMATCH[1]}.${BASH_REMATCH[2]}.$((BASH_REMATCH[3] + 1)) ;;
esac
remote=$(git ls-remote --tags --refs origin "refs/tags/$PREFIX*" 2>&1) || die "não consegui ler as tags do origin: ${remote%%$'\n'*}" "nada mudou"
remote=$(sed 's#.*refs/tags/##' <<< "$remote")
here=$(git tag -l "$PREFIX*" --points-at HEAD)
mapfile -t pending < <(comm -23 <(git tag -l "$PREFIX*" | sort) <(sort <<< "$remote"))
[[ "${pending[*]-}" == "" ]] && pending=()

if [[ ${#pending[@]} == 1 && "${pending[0]}" == "$PREFIX$old" ]] && grep -qxF "$PREFIX$old" <<< "$here"; then
  resume=1 new=$old
elif [[ ${#pending[@]} -gt 0 ]]; then
  tag=${pending[0]}
  die "a tag $tag só existe nesta máquina, e não é a deste commit" \
    "para enviá-la, com os commits dela: git push --atomic origin $tag^{commit}:refs/heads/main refs/tags/$tag" "para apagá-la: git tag -d $tag"
fi
tag=$PREFIX$new
if [[ $resume == 0 ]]; then
  git rev-parse --quiet --verify "refs/tags/$tag" > /dev/null && die "a tag $tag já existe"
  [[ -z "$here" ]] || die "nada a publicar: este commit já é a ${here%%$'\n'*}" "se faltar a página: scripts/forge-release.sh ${here%%$'\n'*}"
fi
prev=$(git tag -l "$PREFIX*" --merged HEAD --sort=-v:refname | grep -vxF "$tag" | head -n 1 || true)

# ── As conferências, ao mesmo tempo ──
local logs name failed=0 jobs=() head
head=$(git rev-parse HEAD)
logs=$(mktemp -d)
trap 'kill $(jobs -p) 2> /dev/null || true; rm -rf "'"$logs"'"' EXIT
for name in check test; do
  [[ $name == check ]] && echo "› conferindo os tipos e a documentação" || echo "› rodando os testes"
  npm run --silent "$name" > "$logs/$name" 2>&1 < /dev/null &
  jobs+=("$!")
done
for name in check test; do
  if ! wait "${jobs[0]}"; then
    failed=1
    echo "✘ npm run $name falhou:" >&2
    # As falhas do node ficam no fim da saída, depois deste título.
    (grep -q 'failing tests' "$logs/$name" && sed -n '/failing tests/,$p' "$logs/$name" || tail -n 40 "$logs/$name") | head -n 60 >&2
  fi
  jobs=("${jobs[@]:1}")
done
[[ $failed == 0 ]] || die "nada foi publicado: corrija e rode de novo"
[[ -z "$(git status --porcelain --untracked-files=all)" && "$(git rev-parse HEAD)" == "$head" ]] || die "o repositório mudou durante as conferências: rode de novo"

# ── O resumo e a confirmação ──
echo
if [[ $resume == 1 ]]; then echo "Enviar a $new, que ficou só nesta máquina"; else echo "Publicar a $new (hoje: $old)"; fi
echo "origin: $(git remote get-url origin | sed -E 's#://[^/@]*@#://#')"
echo "commits desde ${prev:-o começo}:"
git --no-pager log --format='  - %s' ${prev:+"$prev.."}HEAD
if [[ -d manual_tecnico ]]; then
  echo "manual técnico:"
  # Só um aviso: a publicação segue.
  if ! out=$(python3 skills/ec-studio-manual-tecnico/scripts/manual.py status 2>&1); then
    echo "  ⚠ não consegui ler o estado: $(grep -v '^\s*$' <<< "$out" | tail -n 1)"
  elif grep -q '\[DESATUALIZADO\]' <<< "$out"; then
    grep '\[DESATUALIZADO\]' <<< "$out" | sed -E 's/^([0-9]+) +([0-9]+) .* [0-9-]{10} (.*[^ ]) +\[DESATUALIZADO\]$/  ⚠ \1 \3: desatualizado (\2 arquivos mudaram)/'
  else
    echo "  em dia"
  fi
fi
echo
if [[ $dry == 1 ]]; then echo "Simulação: nada foi alterado nem enviado."; exit 0; fi
if [[ $yes == 0 ]]; then
  local answer=""
  read -r -p "Publicar a $new? [s/N] " answer || true
  [[ "$answer" =~ ^([sS]|[sS]im)$ ]] || die "não publicado: nada mudou"
fi

# ── A versão, o commit, a tag e o envio ──
if [[ $resume == 0 ]]; then
  undo() { git restore --staged --worktree -- "${files[@]}"; }
  local files=() file
  for file in "${FILES[@]}"; do git ls-files --error-unmatch "$file" > /dev/null 2>&1 && files+=("$file"); done
  if ! node - "$old" "$new" "${files[@]}" << 'JS'
const { readFileSync, writeFileSync } = require('node:fs')
const [old, next, ...files] = process.argv.slice(2)
for (const file of files) {
  const text = readFileSync(file, 'utf8')
  if (file.endsWith('.json')) {
    const told = JSON.parse(text)
    told.version = next
    if (told.packages?.[''] !== undefined) told.packages[''].version = next
    writeFileSync(file, `${JSON.stringify(told, null, 2)}\n`)
  } else writeFileSync(file, text.replaceAll(`v${old}`, `v${next}`))
}
JS
  then undo; die "não consegui subir a versão: nada mudou"; fi
  if ! { git add -- "${files[@]}" && git commit --quiet -m "chore: versão $new"; }; then undo; die "o commit da versão falhou: nada mudou"; fi
  git tag "$tag" || { git reset --quiet --hard "$head"; die "não consegui criar a tag $tag: nada mudou"; }
fi
echo "› enviando a $new"
git push --quiet --atomic origin HEAD:refs/heads/main "refs/tags/$tag" || die "o envio falhou: a $new está só nesta máquina" "rode scripts/release.sh de novo para enviá-la"
echo "✔ $tag publicada"
scripts/forge-release.sh "$tag" "$prev" || echo "página: pendente (o forge-release.sh falhou)"
exit 0
}
main "$@"
