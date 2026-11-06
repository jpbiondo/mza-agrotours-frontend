#!/usr/bin/env bash
# Instalado como root en /usr/local/bin/agrotours-web-deploy. El pipeline solo puede ejecutarlo, no modificarlo.
#
#   agrotours-web-deploy <sha> < release.tar.gz   instala ese release y lo activa
#   agrotours-web-deploy <sha> < /dev/null        reactiva un release que ya está en la instancia (rollback)
set -euo pipefail

APP_DIR=/opt/agrotours-web
RELEASES="$APP_DIR/releases"
SERVICE=agrotours-web
RUN_USER=agrotours-web
PORT=3000
TIMEOUT=60
KEEP=5
MAX_BYTES=$((300 * 1024 * 1024))

if [ "$#" -ne 1 ] || [[ ! "$1" =~ ^[0-9a-f]{40}$ ]]; then
  echo "Uso: agrotours-web-deploy <sha completo del commit> < release.tar.gz" >&2
  exit 1
fi
SHA="$1"
TARGET="$RELEASES/$SHA"

# Un deploy a la vez.
exec 9> /run/agrotours-web-deploy.lock
flock -n 9 || { echo "Ya hay un deploy en curso." >&2; exit 1; }

if [ -d "$TARGET" ]; then
  echo "El release $SHA ya está en la instancia; se reactiva sin descomprimir."
else
  # Se descomprime como el usuario del servicio, no como root: un tarball armado
  # a mano no puede escribir fuera de la carpeta de releases.
  TMP="$RELEASES/.tmp-$SHA"
  rm -rf "$TMP"
  install -d -o "$RUN_USER" -g "$RUN_USER" -m 755 "$TMP"
  if ! head -c "$MAX_BYTES" | runuser -u "$RUN_USER" -- \
      tar -xzf - -C "$TMP" --no-same-owner --no-same-permissions; then
    rm -rf "$TMP"
    echo "No se pudo descomprimir el release (¿llegó vacío o cortado?)." >&2
    exit 1
  fi
  if [ ! -f "$TMP/server.js" ]; then
    rm -rf "$TMP"
    echo "El release no trae server.js; no es un build standalone de Next." >&2
    exit 1
  fi
  mv "$TMP" "$TARGET"
fi

PREV=$(readlink -f "$APP_DIR/current" 2>/dev/null || true)
[ -n "$PREV" ] && [ "$PREV" != "$TARGET" ] && ln -sfn "$PREV" "$APP_DIR/previous"

activar() {
  ln -sfn "$1" "$APP_DIR/current.new"
  mv -T "$APP_DIR/current.new" "$APP_DIR/current"
  systemctl restart "$SERVICE"
}

responde() {
  local code
  for ((i = 0; i < TIMEOUT; i += 2)); do
    sleep 2
    code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/" || true)
    # 2xx/3xx/4xx: Next levantó y está respondiendo. 5xx o sin respuesta: no.
    if [ "$code" != "000" ] && [ "${code:0:1}" != "5" ]; then
      return 0
    fi
  done
  return 1
}

activar "$TARGET"
if responde; then
  echo "Front arriba con $SHA"
  # Se conservan los últimos $KEEP releases, sin tocar el activo ni el anterior.
  ls -1t "$RELEASES" | { grep -E '^[0-9a-f]{40}$' || true; } | tail -n +$((KEEP + 1)) | while read -r old; do
    [ "$RELEASES/$old" = "$TARGET" ] || [ "$RELEASES/$old" = "$PREV" ] || rm -rf "${RELEASES:?}/$old"
  done
  exit 0
fi

echo "El front no respondió en ${TIMEOUT}s con $SHA." >&2
journalctl -u "$SERVICE" -n 100 --no-pager >&2 || true
if [ -n "$PREV" ] && [ "$PREV" != "$TARGET" ]; then
  echo "Volviendo a $(basename "$PREV")..." >&2
  activar "$PREV"
  responde && echo "Restaurado $(basename "$PREV")." >&2 || echo "Tampoco responde la versión anterior." >&2
fi
exit 1
