#!/usr/bin/env bash
# Nightly backup on the server (03:30, /etc/cron.d/cleanse-backup), kept in /srv/cleanse/backups:
#   - the bookings database, every night, kept 30 days (a safe copy while the site runs)
#   - the careers portal's data, every night, kept 14 days (its database is copied with the portal stopped: a few
#     seconds at 3:30 am)
#   - booking photos, every Sunday, kept 4 weeks
# DigitalOcean's weekly backup of the whole server comes on top of this.
set -euo pipefail
D=/srv/cleanse/backups; T="$(date +%F)"
umask 077

sqlite3 /srv/cleanse/data/cleanse.sqlite ".backup '$D/bookings-$T.sqlite'"
gzip -f "$D/bookings-$T.sqlite"

systemctl stop cleanse-careers
tar -czf "$D/careers-$T.tar.gz" -C /srv/cleanse careers-data || true
systemctl start cleanse-careers

if [ "$(date +%u)" = 7 ]; then tar -czf "$D/photos-$T.tar.gz" -C /srv/cleanse/data uploads; fi

find "$D" -name 'bookings-*' -mtime +30 -delete
find "$D" -name 'careers-*' -mtime +14 -delete
find "$D" -name 'photos-*' -mtime +28 -delete
echo "$(date -Is) backup done"
