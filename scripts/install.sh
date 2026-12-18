#!/usr/bin/env bash
set -euo pipefail

# Instala (via symlink) o plugin unificado ec-studio, suas skills e o agente
# ec-spec-goldfish no OpenCode (global: ~/.config/opencode, ou --project <dir>).

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TARGET="${XDG_CONFIG_HOME:-$HOME/.config}/opencode"
REPLACE_LEGACY=0

usage() {
  cat <<'EOF'
Uso: install.sh [--project <pasta>] [--replace-legacy]

Instala o plugin unificado ec-studio (servidor + TUI + skills + agente goldfish)
globalmente em ~/.config/opencode.

Opções:
  --project <dir>   Instala em <dir>/.opencode em vez de ~/.config/opencode
  --replace-legacy  Remove symlinks antigos de ec-ide e ec-spec para evitar duplicação
  -h, --help        Mostra esta ajuda
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --project)
      shift
      [[ $# -gt 0 ]] || { echo "erro: --project exige um caminho" >&2; exit 1; }
      TARGET="${1%/}/.opencode"
      shift
      ;;
    --replace-legacy)
      REPLACE_LEGACY=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "erro: argumento desconhecido: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

mkdir -p "$TARGET/plugins" "$TARGET/skills" "$TARGET/agents"

if [[ "$REPLACE_LEGACY" -eq 1 ]]; then
  for old in ec-ide ec-spec; do
    if [[ -L "$TARGET/plugins/$old" ]]; then
      rm -f "$TARGET/plugins/$old"
      echo "removido plugin legado: $TARGET/plugins/$old"
    fi
  done
fi

ln -sfn "$ROOT" "$TARGET/plugins/ec-studio"
ln -sfn "$ROOT/skills/ec-spec-intent" "$TARGET/skills/ec-spec-intent"
ln -sfn "$ROOT/skills/ec-spec-review" "$TARGET/skills/ec-spec-review"
ln -sfn "$ROOT/agents/ec-spec-goldfish.md" "$TARGET/agents/ec-spec-goldfish.md"

echo "plugin ligado: $TARGET/plugins/ec-studio -> $ROOT"
echo "skills ligadas: ec-spec-intent, ec-spec-review"
echo "agente ligado: ec-spec-goldfish.md"
echo ""
echo "Pronto! Reinicie o OpenCode e use <leader>0 (CODE) ou <leader>w (Workbench 2 colunas)."
