#!/usr/bin/env bash
# Cria a página de release de uma tag já publicada, no provedor do origin: gh no GitHub, glab no GitLab,
# tea no Gitea e no Forgejo. O scripts/release.sh chama este depois do envio.
#
#   scripts/forge-release.sh <tag> [<tag-anterior>]
#   scripts/forge-release.sh --where <url>     só a detecção: host, caminho e provedor
#
# O provedor sai do host: github.com e gitlab.com pelo nome; outro, por EC_FORGE (gitlab ou gitea) ou
# pelo login em só um dos CLIs. Uma falha aqui vira aviso, com o comando para criar a página à mão, e a
# saída é 0: a tag já está no origin. A última linha diz `página: criada` ou `página: pendente (<causa>)`.
set -uo pipefail
shopt -s extglob
export GH_PROMPT_DISABLED=1

PREFIX=ec-studio-v

# where <url>: "host<TAB>caminho<TAB>ssh|web", como em src/forge/detect.ts. Falha num caminho local.
where() {
  local url=$1 scheme host port path kind
  if [[ $url =~ ^(https?|ssh|git)://([^@/]*@)?([^/:]+)(:([0-9]+))?/(.+)$ ]]; then
    scheme=${BASH_REMATCH[1],,} host=${BASH_REMATCH[3],,} port=${BASH_REMATCH[5]} path=${BASH_REMATCH[6]}
    if [[ $scheme == http* && -n $port && ! ( $scheme == https && $port == 443 ) && ! ( $scheme == http && $port == 80 ) ]]; then
      host=$host:$port
    fi
    [[ $scheme == http* ]] && kind=web || kind=ssh
  elif [[ $url =~ ^([^@/]+@)?([^/:]+):([^/].*)$ ]]; then
    host=${BASH_REMATCH[2],,} path=${BASH_REMATCH[3]} kind=ssh
  else
    return 1
  fi
  path=${path%%+(/)}; path=${path%.git}; path=${path%.GIT}; path=${path##+(/)}
  printf '%s\t%s\t%s\n' "$host" "$path" "$kind"
}

# same_host <host-do-login> <host> <ssh|web>: o mesmo host; pelo SSH, o mesmo nome sem a porta web.
same_host() { [[ "$1" == "$2" || ( "$3" == ssh && "${1%%:*}" == "$2" ) ]]; }

# cli <comando…>: sem perguntas e com limite de tempo.
cli() { timeout 60 "$@" < /dev/null; }

# tea_logins: "host<TAB>nome<TAB>caminho" de cada login do tea.
tea_logins() {
  local url name found h p
  cli tea login list -o json 2> /dev/null | node -e '
    let text = ""
    process.stdin.on("data", some => (text += some)).on("end", () => {
      try { for (const { url, name } of JSON.parse(text)) console.log(`${url}\t${name}`) } catch {}
    })' | while IFS=$'\t' read -r url name; do
    found=$(where "${url%/}/x") || continue
    IFS=$'\t' read -r h p _ <<< "$found"
    printf '%s\t%s\t%s\n' "$h" "$name" "${p%x}"
  done
}

# kind_of <host> <ssh|web>: github, gitlab, gitea, ou nada.
kind_of() {
  local host=$1 how=$2 in_glab=0 in_tea=0 h
  case $host in github.com) echo github; return ;; gitlab.com) echo gitlab; return ;; esac
  case ${EC_FORGE:-} in gitlab | gitea) echo "$EC_FORGE"; return ;; esac
  for h in $(cli glab auth status 2>&1 | sed -n 's/.*Logged in to \([^ ]*\) as .*/\1/p' | tr 'A-Z' 'a-z'); do
    same_host "$h" "$host" "$how" && in_glab=1
  done
  while IFS=$'\t' read -r h _; do
    [[ -n "$h" ]] && same_host "$h" "$host" "$how" && in_tea=1
  done < <(tea_logins)
  [[ $in_glab == 1 && $in_tea == 0 ]] && echo gitlab
  [[ $in_glab == 0 && $in_tea == 1 ]] && echo gitea
  return 0
}

# O tea api sai com 0 em qualquer resposta HTTP: vale o status, no stderr.
tea_release_exists() { cli tea api -l "$1" -i "/repos/$2/releases/tags/$3" 2>&1 > /dev/null | head -n 1 | grep -q ' 200 '; }

case "${1:-}" in
  -h | --help) sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
esac
if [[ "${1:-}" == --where ]]; then
  found=$(where "${2:?"--where pede a URL"}") || { echo "?"; exit 0; }
  IFS=$'\t' read -r host path how <<< "$found"
  kind=$(EC_FORGE='' kind_of "$host" "$how")
  printf '%s\t%s\t%s\n' "$host" "$path" "${kind:-?}"
  exit 0
fi

tag=${1:?"uso: forge-release.sh <tag> [<tag-anterior>]"}
prev=${2:-}
self="scripts/forge-release.sh $tag${prev:+ $prev}"
pending() { # causa, comando
  echo "⚠ a página de release não foi criada: $1" >&2
  echo "  para criar à mão: $2" >&2
  echo "página: pendente ($1)"
  exit 0
}

cd "$(git rev-parse --show-toplevel 2> /dev/null || echo .)" || exit 0
for one in "$tag" ${prev:+"$prev"}; do
  [[ "$one" == "$PREFIX"+([0-9]).+([0-9]).+([0-9]) ]] && git rev-parse --quiet --verify "refs/tags/$one" > /dev/null || {
    echo "✘ $one não é uma tag $PREFIX<versão> deste repositório" >&2
    exit 1
  }
done
title="ec-studio v${tag#"$PREFIX"}"
notes=$(git log --format='- %s' ${prev:+"$prev.."}"$tag" -- 2> /dev/null) || pending "não achei a tag $tag" "$self"
url=$(git remote get-url origin 2> /dev/null) || pending "o repositório não tem o remoto origin" "no site do provedor, a partir da tag $tag"
found=$(where "$url") || pending "o origin não é de um provedor" "no site do provedor, a partir da tag $tag"
IFS=$'\t' read -r host path how <<< "$found"
kind=$(kind_of "$host" "$how")
case $kind in
  github) tool=gh ;;
  gitlab) tool=glab ;;
  gitea) tool=tea ;;
  *) pending "não sei o tipo de $host" "EC_FORGE=gitlab $self   (ou EC_FORGE=gitea)" ;;
esac
command -v "$tool" > /dev/null || pending "falta o $tool para o $host" "instale o $tool e rode: ${EC_FORGE:+EC_FORGE=$EC_FORGE }$self"

case $kind in
  github)
    make=(gh release create "$tag" -R "$path" --verify-tag --title "$title" --notes "$notes")
    exists=(cli gh release view "$tag" -R "$path")
    ;;
  gitlab)
    make=(glab release create "$tag" -R "$host/$path" --name "$title" --notes "$notes" --no-update)
    exists=(cli glab release view "$tag" -R "$host/$path")
    ;;
  gitea)
    login=$(tea_logins | while IFS=$'\t' read -r h n p; do same_host "$h" "$host" "$how" && { printf '%s\t%s\n' "$n" "$p"; break; }; done)
    IFS=$'\t' read -r login base <<< "$login"
    [[ -n "$login" ]] || pending "o tea não tem login em $host" "tea login add --url $([[ $url == http://* ]] && echo http || echo https)://$host && EC_FORGE=gitea $self"
    repo=$path
    [[ -n "${base%/}" ]] && repo=${path#"${base%/}/"}
    make=(tea releases create --login "$login" --repo "$repo" --tag "$tag" --title "$title" --note "$notes")
    exists=(tea_release_exists "$login" "$repo" "$tag")
    ;;
esac

by_hand=$(printf '%q ' "${make[@]}")
"${exists[@]}" > /dev/null 2>&1 && pending "a release $tag já existe no $host" "nada a fazer; para trocá-la, apague-a no $host e rode: ${by_hand% }"
if out=$(cli "${make[@]}" 2>&1); then
  echo "✔ página de release $tag criada no $host"
  echo "página: criada"
else
  why=$(grep -v '^\s*$' <<< "$out" | grep -v '^\s*ERROR\s*$' | head -n 1)
  pending "o $tool falhou: ${why:-sem resposta}" "${by_hand% }"
fi
