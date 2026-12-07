#!/usr/bin/env bash
# One-time setup of the Cleanse website server: DigitalOcean, Toronto, Ubuntu 24.04 (deploy/README.md).
# Run as root from this folder on the server:  NODE_VERSION=v26.13.0 bash setup-server.sh
# Safe to run again: every step checks what is already there.
set -euo pipefail
NODE_VERSION="${NODE_VERSION:?set NODE_VERSION to the laptop version, e.g. v26.13.0}"
HERE="$(cd "$(dirname "$0")" && pwd)"
export DEBIAN_FRONTEND=noninteractive

echo "== time zone: the business runs on Toronto time"
timedatectl set-timezone America/Toronto

echo "== swap: room to build the careers portal on a 2 GB server"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "== system packages and updates"
apt-get update -q
apt-get -y -q upgrade
apt-get install -y -q git sqlite3 ufw unattended-upgrades curl xz-utils gnupg debian-keyring debian-archive-keyring apt-transport-https

echo "== Node.js $NODE_VERSION (the same version as the laptop), from nodejs.org with its checksum checked"
if [ "$(/usr/local/bin/node -v 2>/dev/null || true)" != "$NODE_VERSION" ]; then
  tmp="$(mktemp -d)"; f="node-$NODE_VERSION-linux-x64.tar.xz"
  curl -fsSL -o "$tmp/$f" "https://nodejs.org/dist/$NODE_VERSION/$f"
  (cd "$tmp" && curl -fsSL "https://nodejs.org/dist/$NODE_VERSION/SHASUMS256.txt" | grep " $f\$" | sha256sum -c -)
  rm -rf /opt/node && mkdir -p /opt/node && tar -xJf "$tmp/$f" -C /opt/node --strip-components=1 && rm -rf "$tmp"
  for b in node npm npx; do ln -sf "/opt/node/bin/$b" "/usr/local/bin/$b"; done
fi
node -v

echo "== Caddy: the web server in front, with automatic HTTPS (official package repository)"
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -q && apt-get install -y -q caddy
fi

echo "== the account the site runs as, which publishing also logs in as (same key as root)"
id cleanse >/dev/null 2>&1 || useradd --create-home --shell /bin/bash cleanse
install -d -o cleanse -g cleanse -m 700 /home/cleanse/.ssh
install -o cleanse -g cleanse -m 600 /root/.ssh/authorized_keys /home/cleanse/.ssh/authorized_keys

echo "== folders: app (replaced by each publish), data (never touched by publishing), settings, backups"
install -d -o cleanse -g cleanse -m 755 /srv/cleanse /srv/cleanse/app
install -d -o cleanse -g cleanse -m 700 /srv/cleanse/data /srv/cleanse/data/uploads /srv/cleanse/careers-data /srv/cleanse/env
install -d -o root -g root -m 700 /srv/cleanse/backups
[ -d /srv/cleanse/repo.git ] || sudo -u cleanse git init -q --bare -b main /srv/cleanse/repo.git
install -o cleanse -g cleanse -m 755 "$HERE/post-receive" /srv/cleanse/repo.git/hooks/post-receive
# the careers portal's folder has a space in its name; the service uses this link instead
ln -sfn "/srv/cleanse/app/Training portal" /srv/cleanse/careers
[ -f /srv/cleanse/env/careers.env ] || { echo 'APP_URL=https://new.cleansecleaning.ca/careers' > /srv/cleanse/env/careers.env; chown cleanse:cleanse /srv/cleanse/env/careers.env; chmod 600 /srv/cleanse/env/careers.env; }

echo "== services, web server, backups"
install -m 644 "$HERE/cleanse-web.service" "$HERE/cleanse-careers.service" /etc/systemd/system/
install -m 644 "$HERE/Caddyfile" /etc/caddy/Caddyfile
install -m 755 "$HERE/backup.sh" /usr/local/bin/cleanse-backup
# publishing may restart the two site services and nothing else
cat > /etc/sudoers.d/cleanse-publish <<'EOF'
cleanse ALL=(root) NOPASSWD: /usr/bin/systemctl restart cleanse-web, /usr/bin/systemctl restart cleanse-careers
EOF
chmod 440 /etc/sudoers.d/cleanse-publish && visudo -cf /etc/sudoers.d/cleanse-publish
echo '30 3 * * * root /usr/local/bin/cleanse-backup >> /var/log/cleanse-backup.log 2>&1' > /etc/cron.d/cleanse-backup
systemctl daemon-reload
systemctl enable -q cleanse-web cleanse-careers   # they start after the first publish
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null && systemctl reload caddy

echo "== firewall: SSH and the web only; security updates install themselves"
ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443 >/dev/null; ufw --force enable >/dev/null
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "Server ready. Next, from the laptop: node tools/publish.mjs"
