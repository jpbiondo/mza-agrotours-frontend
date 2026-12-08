#!/bin/bash
#
# Instala un release del front (build standalone de Next) y lo activa. Si no
# responde, vuelve al release que estaba activo antes.
#
# Instalado como root en /usr/local/bin/agrotours-web-deploy. El pipeline solo
# puede ejecutarlo, no modificarlo.
#
# Uso:
#   agrotours-web-deploy <sha> < release.tar.gz
#     Instala ese release y lo activa.
#   agrotours-web-deploy <sha> < /dev/null
#     Reactiva un release que ya está en la instancia (rollback).
#
# Sale con 0 solo si el release nuevo quedó respondiendo; con 1 en cualquier
# otro caso, aunque el rollback haya funcionado.

set -euo pipefail

readonly APP_DIR='/opt/agrotours-web'
readonly RELEASES_DIR="${APP_DIR}/releases"
readonly LOCK_FILE='/run/agrotours-web-deploy.lock'
readonly SERVICE='agrotours-web'
readonly RUN_USER='agrotours-web'
readonly HEALTH_URL='http://127.0.0.1:3000/'
readonly TIMEOUT_SECONDS=60
readonly POLL_SECONDS=2
readonly KEEP_RELEASES=5
readonly MAX_BYTES=$(( 300 * 1024 * 1024 ))

log() {
  echo "[$(date +'%Y-%m-%dT%H:%M:%S%z')]: $*"
}

err() {
  echo "[$(date +'%Y-%m-%dT%H:%M:%S%z')]: $*" >&2
}

#######################################
# Dice si Next está respondiendo: 2xx, 3xx o 4xx cuentan como arriba; 5xx o
# sin respuesta, no.
#######################################
is_up() {
  local code
  code="$(curl -s -o /dev/null --max-time 5 -w '%{http_code}' \
    "${HEALTH_URL}")" || return 1
  [[ "${code}" != 000 && "${code}" != 5?? ]]
}

wait_until_up() {
  local elapsed
  for (( elapsed = 0; elapsed < TIMEOUT_SECONDS; elapsed += POLL_SECONDS )); do
    sleep "${POLL_SECONDS}"
    if is_up; then
      return 0
    fi
  done
  return 1
}

dump_service_logs() {
  journalctl -u "${SERVICE}" -n 100 --no-pager >&2 || true
}

#######################################
# Descomprime el release que llega por stdin y lo deja en la carpeta de
# releases. Se descomprime como el usuario del servicio, no como root: un
# tarball armado a mano no puede escribir fuera de la carpeta de releases.
# Arguments:
#   SHA del release.
# Returns:
#   0 si quedó instalado, 1 si el tarball no sirve.
#######################################
install_release() {
  local -r sha="$1"
  local -r tmp="${RELEASES_DIR}/.tmp-${sha}"

  rm -rf "${tmp}"
  install -d -o "${RUN_USER}" -g "${RUN_USER}" -m 755 "${tmp}"
  if ! head -c "${MAX_BYTES}" | runuser -u "${RUN_USER}" -- \
      tar -xzf - -C "${tmp}" --no-same-owner --no-same-permissions; then
    rm -rf "${tmp}"
    err 'No se pudo descomprimir el release (¿llegó vacío o cortado?).'
    return 1
  fi
  if [[ ! -f "${tmp}/server.js" ]]; then
    rm -rf "${tmp}"
    err 'El release no trae server.js; no es un build standalone de Next.'
    return 1
  fi
  mv "${tmp}" "${RELEASES_DIR}/${sha}"
}

#######################################
# Apunta current a un release, reinicia el servicio y espera a que responda.
# Se llama dentro de un if, donde set -e no aplica, así que cada paso corta
# por su cuenta.
# Arguments:
#   Ruta del release.
# Returns:
#   0 si quedó respondiendo, distinto de 0 si no.
#######################################
run_release() {
  local -r release="$1"
  ln -sfn "${release}" "${APP_DIR}/current.new" || return
  mv -T "${APP_DIR}/current.new" "${APP_DIR}/current" || return
  systemctl restart "${SERVICE}" || return
  wait_until_up
}

#######################################
# Borra los releases viejos: conserva los KEEP_RELEASES más recientes y nunca
# toca el activo ni el anterior.
# Arguments:
#   Ruta del release activo.
#   Ruta del release anterior, o vacío si no hay.
#######################################
prune_releases() {
  local -r current="$1"
  local -r previous="$2"
  local old
  while read -r old; do
    if [[ "${RELEASES_DIR}/${old}" != "${current}" \
        && "${RELEASES_DIR}/${old}" != "${previous}" ]]; then
      rm -rf "${RELEASES_DIR:?}/${old}" || return
    fi
  done < <(ls -1t "${RELEASES_DIR}" | grep -E '^[0-9a-f]{40}$' \
    | tail -n +$(( KEEP_RELEASES + 1 )))
}

main() {
  if [[ "$#" -ne 1 || ! "$1" =~ ^[0-9a-f]{40}$ ]]; then
    err 'Uso: agrotours-web-deploy <sha completo del commit> < release.tar.gz'
    exit 1
  fi
  local -r sha="$1"
  local -r target="${RELEASES_DIR}/${sha}"

  # Un deploy a la vez.
  exec 9> "${LOCK_FILE}"
  if ! flock -n 9; then
    err 'Ya hay un deploy en curso.'
    exit 1
  fi

  if [[ -d "${target}" ]]; then
    log "El release ${sha} ya está en la instancia; se reactiva sin" \
      'descomprimir.'
  else
    install_release "${sha}"
  fi

  local previous
  previous="$(readlink -f "${APP_DIR}/current" 2> /dev/null || true)"
  if [[ -n "${previous}" && "${previous}" != "${target}" ]]; then
    ln -sfn "${previous}" "${APP_DIR}/previous"
  fi

  if run_release "${target}"; then
    log "Front arriba con ${sha}."
    prune_releases "${target}" "${previous}" \
      || err 'No se pudieron borrar los releases viejos.'
    exit 0
  fi

  err "El front no respondió en ${TIMEOUT_SECONDS}s con ${sha}."
  dump_service_logs

  if [[ -z "${previous}" || "${previous}" == "${target}" ]]; then
    err 'No hay otra versión a la que volver.'
    exit 1
  fi

  local -r previous_sha="$(basename "${previous}")"
  log "Volviendo a ${previous_sha}."
  if run_release "${previous}"; then
    err "Rollback completo: corre ${previous_sha}, no ${sha}."
  else
    err "La versión anterior (${previous_sha}) tampoco responde."
    dump_service_logs
  fi
  exit 1
}

main "$@"
