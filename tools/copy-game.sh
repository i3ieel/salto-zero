#!/usr/bin/env bash
# SALTO ZERO oficial beta: copia o jogo
# HTML5 oficial para dentro do wrapper (assets/www), sem tocar na pasta
# do jogo. Uso, a partir da raiz de salto-zero-native:
#   bash tools/copy-game.sh [pasta-do-jogo]
# Padrão: ~/workspace/salto-zero
#
# O que NÃO entra no APK: documentação (*.md em qualquer nível), tests/,
# screenshots/, APK/AAB e o restante de peso morto abaixo.
# O que ENTRA: o jogo e a pasta atlas/ (atlas/*.webp|png|jpg + JSON do
# atlas), que vira assets/www/atlas/ e é servida em /atlas/*.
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
    --exclude 'tests/' --exclude '*.md' \
    --exclude '*.apk' --exclude '*.aab' --exclude '.DS_Store' \
    --exclude 'icone.png' --exclude 'media-generation-*' \
    --exclude 'assets/' \
    "$SRC"/ "$DST"/
else
  cp -R "$SRC"/. "$DST"/
  rm -rf "$DST/.git" "$DST/node_modules" "$DST/screenshots" "$DST/tests" \
    "$DST/icone.png" "$DST"/media-generation-* "$DST/assets"
  find "$DST" -type d \( -name tests -o -name screenshots \) -prune -exec rm -rf {} +
  find "$DST" -type f \( -name '*.md' -o -name '*.apk' -o -name '*.aab' \) -delete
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
# Nada de documentação/teste/captura/APK dentro do APK.
LEAKED="$(find "$DST" \( -name '*.md' -o -name '*.apk' -o -name '*.aab' \
  -o -type d \( -name tests -o -name screenshots \) \) -print | head -20)"
if [ -n "$LEAKED" ]; then
  echo "ERRO: arquivos que não podem entrar no APK:" >&2
  echo "$LEAKED" >&2
  exit 1
fi
# assets/ antigo continua fora (peso morto); o atlas novo mora em atlas/.
if [ -e "$DST/assets" ]; then
  echo "ERRO: assets antigos nao podem entrar no APK (peso morto)." >&2
  exit 1
fi
if [ -d "$DST/atlas" ]; then
  echo "Atlas: $(find "$DST/atlas" -type f | wc -l) arquivo(s) em $DST/atlas"
else
  echo "AVISO: sem pasta atlas/ no jogo copiado (ok se esta versão não usa atlas)."
fi
echo "OK: $(find "$DST" -type f | wc -l) arquivos do jogo em $DST"
du -sh "$DST"
