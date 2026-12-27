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
    --exclude 'assets/characters/contact-sheet.png' \
    --exclude 'assets/characters/build-atlas.py' \
    --exclude 'assets/characters/README.md' \
    "$SRC"/ "$DST"/
else
  cp -R "$SRC"/. "$DST"/
  rm -rf "$DST/.git" "$DST/node_modules" "$DST/screenshots" "$DST/tests" "$DST/icone.png" "$DST"/media-generation-* \
    "$DST/assets/characters/contact-sheet.png" "$DST/assets/characters/build-atlas.py" \
    "$DST/assets/characters/README.md"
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
for f in assets/characters/characters-atlas.png assets/characters/characters-mask.png assets/characters/manifest.json; do
  if [ ! -f "$DST/$f" ]; then
    echo "ERRO: atlas de personagens faltando no pacote: $f" >&2
    exit 1
  fi
done
for f in assets/characters/contact-sheet.png assets/characters/build-atlas.py; do
  if [ -e "$DST/$f" ]; then
    echo "ERRO: arquivo de inspeção não pode entrar no APK: $f" >&2
    exit 1
  fi
done
echo "OK: $(find "$DST" -type f | wc -l) arquivos do jogo em $DST"
du -sh "$DST"
