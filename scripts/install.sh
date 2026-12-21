#!/usr/bin/env bash
set -euo pipefail

# Liga (por symlink) o plugin ec-studio, as skills e os agentes deste repositório no OpenCode.
# Rodar de novo não muda nada, e nenhum arquivo ou pasta real é sobrescrito.

ROOT="$(cd "$(dirname "$0")/.." && pwd -P)"
TARGET="${XDG_CONFIG_HOME:-$HOME/.config}/opencode"
REPLACE_LEGACY=0
CHANGED=0

usage() {
  cat <<'EOF'
Uso: install.sh [--project <pasta>] [--replace-legacy]

Liga o plugin ec-studio, as skills e os agentes deste repositório em ~/.config/opencode.

Opções:
  --project <pasta>  Instala em <pasta>/.opencode em vez de ~/.config/opencode
  --replace-legacy   Remove os links dos plugins antigos ec-ide e ec-spec
  -h, --help         Mostra esta ajuda
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --project)
      [[ $# -gt 1 ]] || { echo "erro: --project exige um caminho" >&2; exit 1; }
      TARGET="${2%/}/.opencode"
      shift 2
      ;;
    --replace-legacy) REPLACE_LEGACY=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "erro: argumento desconhecido: $1" >&2; usage >&2; exit 1 ;;
  esac
done

say() { echo "$1"; CHANGED=1; }
warn() { echo "aviso: $1" >&2; }

# O link aponta para este projeto: dentro desta pasta, ou para uma cópia dele que não existe mais.
is_ours() { # link, caminho dentro do projeto
  local to
  to="$(readlink "$1")"
  [[ "$to" == "$ROOT" || "$to" == "$ROOT"/* ]] && return 0
  [[ ! -e "$1" && "$to" == */ec-studio/"$2" ]]
}

link() { # caminho dentro do projeto, link
  local from="$ROOT${1:+/$1}" at="$2" was
  if [[ -L "$at" ]]; then
    was="$(readlink "$at")"
    [[ "$was" == "$from" ]] && return
    if [[ -e "$at" && ! "$at" -ef "$from" ]]; then
      warn "$at aponta para $was, que existe: deixei como está. Para usar este repositório, apague o link e rode de novo"
      return
    fi
    # Um nome antigo quebrado de outro projeto não é nosso para trocar.
    if [[ ! -e "$at" && "$(basename "$at")" == ec-spec-* ]] && ! is_ours "$at" "$1"; then
      warn "$at aponta para $was, de outro projeto: deixei como está"
      return
    fi
    ln -sfn "$from" "$at"
    say "trocado: $at -> $from (antes: $was)"
  elif [[ -e "$at" ]]; then
    warn "$at já existe e não é um link: deixei como está"
  else
    ln -s "$from" "$at"
    say "ligado: $at -> $from"
  fi
}

# Um nome ec-spec-* sai quando este repositório já traz o ec-studio-* no lugar dele.
retire() { # tipo (skills ou agents), nome
  local at="$TARGET/$1/$2" new="${2/ec-spec-/ec-studio-}"
  [[ -L "$at" ]] || return 0
  [[ -e "$ROOT/$1/$new" && ! -e "$ROOT/$1/$2" ]] || return 0
  if is_ours "$at" "$1/$2"; then
    rm "$at"
    say "removido: $at (agora é $new)"
  else
    warn "$at aponta para $(readlink "$at"), de outro projeto: deixei como está"
  fi
}

mkdir -p "$TARGET/plugins" "$TARGET/skills" "$TARGET/agents"

for old in ec-ide ec-spec; do
  at="$TARGET/plugins/$old"
  [[ -L "$at" ]] || continue
  if [[ "$REPLACE_LEGACY" -eq 1 ]]; then
    rm "$at"
    say "removido plugin antigo: $at"
  else
    warn "o plugin antigo $at continua ligado: rode com --replace-legacy para removê-lo"
  fi
done

link "" "$TARGET/plugins/ec-studio"
for kind in skills agents; do
  for from in "$ROOT/$kind"/*; do
    [[ -e "$from" ]] || continue
    # Uma skill é uma pasta: o ORIGEM.md, ao lado delas, não é uma.
    [[ "$kind" == skills && ! -d "$from" ]] && continue
    link "$kind/$(basename "$from")" "$TARGET/$kind/$(basename "$from")"
  done
done
retire skills ec-spec-intent
retire skills ec-spec-review
retire agents ec-spec-goldfish.md

echo
if [[ "$CHANGED" -eq 1 ]]; then
  echo "Pronto. Reinicie o OpenCode e tecle <leader>j (ctrl+x j) para abrir o ec-studio."
else
  echo "Nada a fazer: tudo já está ligado."
fi
