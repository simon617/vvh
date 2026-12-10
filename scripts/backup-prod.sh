#!/usr/bin/env bash
#
# backup-prod.sh — nightly snapshot of the SQLite volume + uploads directory.
# Runs via systemd timer on the server as user `deploy` (see DEPLOYMENT.md,
# section "Backups").
#
# Restore the SQLite archive into its volume and uploads into /opt/vvh/uploads.
# SQLite restore:
#   docker run --rm -v vvh_sqlite-data:/data -v /opt/vvh/backups:/backup \
#     alpine sh -c "tar xzf /backup/sqlite-<stamp>.tar.gz -C /data"
#
# WAL databases include sidecar files, so stop the app while archiving its
# volume. The exit trap restarts it if it was running when this script began.
set -Eeuo pipefail

BACKUP_DIR="${BACKUP_DIR:-/opt/vvh/backups}"
SQLITE_VOLUME="${SQLITE_VOLUME:-vvh_sqlite-data}"
UPLOADS_DIR="${UPLOADS_DIR:-/opt/vvh/uploads}"
KEEP_DAILY="${KEEP_DAILY:-14}"
APP_STOPPED_BY_SCRIPT=false

restart_app() {
  if [ "$APP_STOPPED_BY_SCRIPT" = true ]; then
    APP_STOPPED_BY_SCRIPT=false
    if ! docker start vvh-app >/dev/null; then
      echo "ERROR: failed to restart vvh-app after backup." >&2
      return 1
    fi
  fi
}

cleanup() {
  local exit_code=$?
  trap - EXIT
  if ! restart_app; then
    exit_code=1
  fi
  exit "$exit_code"
}
trap cleanup EXIT

mkdir -p "$BACKUP_DIR"
if [ ! -d "$UPLOADS_DIR" ]; then
  echo "ERROR: uploads directory does not exist: $UPLOADS_DIR" >&2
  exit 1
fi
STAMP="$(date +%Y%m%d-%H%M%S)"

RUNNING_APP="$(docker ps --filter "name=^/vvh-app$" --filter "status=running" --format '{{.Names}}')"
if [ "$RUNNING_APP" = "vvh-app" ]; then
  docker stop --time 30 vvh-app >/dev/null
  APP_STOPPED_BY_SCRIPT=true
fi

docker run --rm \
  -v "${SQLITE_VOLUME}:/data:ro" \
  -v "${BACKUP_DIR}:/backup" \
  alpine sh -c "tar czf /backup/sqlite-${STAMP}.tar.gz -C /data ."

tar czf "${BACKUP_DIR}/uploads-${STAMP}.tar.gz" -C "$UPLOADS_DIR" .

# Retention (keep the last KEEP_DAILY snapshots of each kind).
ls -1t "${BACKUP_DIR}"/sqlite-*.tar.gz 2>/dev/null | tail -n +$((KEEP_DAILY + 1)) | xargs -r rm -f
ls -1t "${BACKUP_DIR}"/uploads-*.tar.gz 2>/dev/null | tail -n +$((KEEP_DAILY + 1)) | xargs -r rm -f

echo "[$(date '+%Y-%m-%d %H:%M:%S')] backup-prod.sh OK — sqlite-${STAMP}.tar.gz uploads-${STAMP}.tar.gz" \
  >> /opt/vvh/logs/backup.log