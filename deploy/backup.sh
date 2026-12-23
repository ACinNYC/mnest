#!/usr/bin/env bash
# Nightly copy of the nest (cron on ghorman, 05:55 UTC): 14 days here, 7 on Google Drive "Project Backups/The Nest/db".
# Restore: stop the container, put a copy at /opt/mnest/data/nest.db (remove nest.db-wal and nest.db-shm), start it.
set -euo pipefail
root=/opt/mnest; name="nest-$(date -u +%Y-%m-%dT%H%MZ).db"; out="$root/backups/$name"
mkdir -p "$root/backups"
docker exec mnest-app-1 node --disable-warning=ExperimentalWarning -e "new (require('node:sqlite').DatabaseSync)('/data/nest.db').exec(\"VACUUM INTO '/data/$name'\")"
mv "$root/data/$name" "$out"; [ -s "$out" ]
find "$root/backups" -name 'nest-*.db' -mtime +14 -delete
rc() { sudo -n rclone --config /root/.config/rclone/rclone.conf "$@"; }
rc copy "$out" "gdrive:Project Backups/The Nest/db"
rc delete --min-age 7d --include 'nest-*.db' "gdrive:Project Backups/The Nest/db"
echo "backup ok $name $(du -h "$out" | cut -f1)"
