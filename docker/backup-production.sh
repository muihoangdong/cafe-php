#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
compose=(docker compose --env-file .env.production -f compose.production.yaml)
base="${1:-production-backups}"
mkdir -p "$base"
work=$(mktemp -d "$base/.zentea-XXXXXX")
trap 'rm -f -- "$work/database.dump" "$work/uploads.tar.gz" "$work/applications.tar.gz" "$work/SHA256SUMS"; rmdir -- "$work" 2>/dev/null || true' EXIT
"${compose[@]}" exec -T postgres pg_dump -U zentea -d zentea -Fc > "$work/database.dump"
"${compose[@]}" exec -T app tar -C storage/app/public -czf - . > "$work/uploads.tar.gz"
"${compose[@]}" exec -T app sh -ec 'if [ -d storage/app/private/applications ]; then tar -C storage/app/private -czf - applications; else tar -czf - -T /dev/null; fi' > "$work/applications.tar.gz"
(cd "$work" && sha256sum database.dump uploads.tar.gz applications.tar.gz > SHA256SUMS)
dest="$base/zentea-$(date -u +%Y%m%dT%H%M%SZ)-${work##*-}"
mv -- "$work" "$dest"
printf '%s\n' "$dest"
