#!/usr/bin/env bash
# Nightly backup on the server (03:30, /etc/cron.d/cleanse-backup), kept in /srv/cleanse/backups:
#   - the bookings database, every night, kept 30 days (a safe copy while the site runs)
#   - the careers portal's database, every night, kept 14 days (copied with the portal stopped: a few seconds at
#     3:30 am). Its files (resumes, training and candidate videos) are left out on purpose: 14 nightly copies of the
#     videos would fill the disk. The hosting provider's daily snapshot of the whole server covers them.
# The website takes no customer photos, so there is nothing else to copy. 2026-12-09
set -euo pipefail
D=/srv/cleanse/backups; T="$(date +%F)"
umask 077

sqlite3 /srv/cleanse/data/cleanse.sqlite ".backup '$D/bookings-$T.sqlite'"
gzip -f "$D/bookings-$T.sqlite"

systemctl stop cleanse-careers
tar -czf "$D/careers-$T.tar.gz" -C /srv/cleanse --exclude=careers-data/uploads careers-data || true
systemctl start cleanse-careers

find "$D" -name 'bookings-*' -mtime +30 -delete
find "$D" -name 'careers-*' -mtime +14 -delete
echo "$(date -Is) backup done"
