#!/usr/bin/env bash
# Traz a última versão do ec-studio para esta máquina e religa o plugin, as skills e os agentes.
#
#   scripts/update.sh [--project <pasta>]
#
#   --project <pasta>  religa em <pasta>/.opencode, como no scripts/install.sh
#
# Só avança o branch atual até o upstream dele. Com mudanças locais ou histórico divergente, para sem
# alterar nada.
set -euo pipefail

main() {
local root out up behind before after install=()
root=$(cd "$(dirname "$0")/.." && pwd -P)
die() { echo "✘ $1" >&2; shift; for line in "$@"; do echo "  $line" >&2; done; exit 1; }

while [[ $# -gt 0 ]]; do
  case "$1" in
    --project) [[ $# -gt 1 ]] || die "--project exige um caminho"; install=(--project "$2"); shift ;;
    -h | --help) sed -n '2,9p' "$root/scripts/update.sh" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) die "argumento desconhecido: $1" ;;
  esac
  shift
done
in_repo() { git -C "$root" "$@"; }

out=$(in_repo status --porcelain --untracked-files=no)
[[ -z "$out" ]] || die "há mudanças locais, e nada foi atualizado:" "$out"
up=$(in_repo rev-parse --abbrev-ref --symbolic-full-name '@{upstream}' 2> /dev/null) || die "o branch atual não tem upstream, e nada foi atualizado" "escolha um: git -C $(printf %q "$root") branch --set-upstream-to=origin/main"
out=$(in_repo fetch --quiet 2>&1) || die "não consegui buscar a versão nova: ${out%%$'\n'*}" "nada foi atualizado"
before=$(in_repo rev-parse HEAD)
behind=$(in_repo rev-list --count "HEAD..$up")
if [[ $behind -gt 0 ]]; then
  in_repo merge-base --is-ancestor HEAD "$up" || die "o branch local e o $up divergiram, e nada foi atualizado" "há commits só nesta máquina: git -C $(printf %q "$root") log --oneline $up..HEAD"
  out=$(in_repo merge --quiet --ff-only "$up" 2>&1) || die "não consegui avançar até o $up, e nada foi atualizado:" "$out"
fi
after=$(in_repo rev-parse HEAD)
"$root/scripts/install.sh" ${install[@]+"${install[@]}"}
if [[ "$before" == "$after" ]]; then
  echo "✔ O ec-studio já estava na última versão ($(version))."
else
  echo "✔ ec-studio atualizado para a $(version). Reinicie o OpenCode para usar."
fi
exit 0
}
version() { sed -n 's/^  "version": "\(.*\)",$/\1/p' "$(dirname "$0")/../package.json" | head -n 1; }
main "$@"
