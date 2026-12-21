#!/usr/bin/env bash
set -euo pipefail

# Refaz as imagens de docs/assets a partir das telas do plugin num repositório de exemplo.
# Precisa do chromium e de uma JetBrainsMono Nerd Font.
cd "$(dirname "$0")/.."
exec node --import ./tests/setup.mjs tests/prints.tsx
