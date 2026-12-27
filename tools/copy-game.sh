#!/usr/bin/env bash
# Copia o jogo HTML5 para dentro do wrapper (assets/www), sem tocar na
# pasta do jogo. Uso, a partir da raiz do repositório salto-zero:
#   bash tools/copy-game.sh [pasta-do-jogo]
# Padrão: ~/workspace/salto-zero
set -euo pipefail

SRC="${1:-$HOME/workspace/salto-zero}"
DST="app/src/main/assets/www"

if [ ! -f "$SRC/index.html" ]; then
  echo "ERRO: $SRC/index.html não existe — o jogo ainda não está pronto." >&2
  exit 1
fi

mkdir -p "$DST"
# Limpa o destino (placeholder/jogo velho) e copia só o jogo.
find "$DST" -mindepth 1 -delete
if command -v rsync >/dev/null 2>&1; then
  rsync -a \
    --exclude '.git/' --exclude 'node_modules/' --exclude 'screenshots/' \
    --exclude '*.apk' --exclude '.DS_Store' --exclude 'tests/' \
    --exclude 'icone.png' --exclude 'media-generation-*' \
    --exclude 'assets/' \
    "$SRC"/ "$DST"/
else
  cp -R "$SRC"/. "$DST"/
  rm -rf "$DST/.git" "$DST/node_modules" "$DST/screenshots" "$DST/tests" "$DST/icone.png" "$DST"/media-generation-* "$DST/assets"
fi

test -f "$DST/index.html"
if grep -q "SALTO-ZERO-WRAPPER-PLACEHOLDER" "$DST/index.html"; then
  echo "ERRO: placeholder ainda presente depois da cópia." >&2
  exit 1
fi
if grep -RInE '(src|href)=["'"'"']https?://' "$DST" --include='*.html'; then
  echo "ERRO: recurso externo (CDN) no HTML — o jogo deve ser offline." >&2
  exit 1
fi
# v0.8: personagens desenhados em codigo (rig Canvas), sem atlas/assets.
if [ -e "$DST/assets" ]; then
  echo "ERRO: assets antigos nao podem entrar no APK (peso morto)." >&2
  exit 1
fi
echo "OK: $(find "$DST" -type f | wc -l) arquivos do jogo em $DST"
du -sh "$DST"
