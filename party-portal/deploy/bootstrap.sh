#!/usr/bin/env bash
# Первичная настройка чистого VPS (Ubuntu 24.04). Запускается один раз от root:
#   sudo bash bootstrap.sh <домен или _> <email для сертификата или -> "<публичный SSH-ключ деплоя>"
# Повторный запуск безопасен: пароль базы и env-файл не перезаписываются.
set -euo pipefail

DOMAIN=${1:-_}
EMAIL=${2:--}
PUBKEY=${3:?укажите публичный SSH-ключ деплоя третьим аргументом}
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
ENV_FILE=/etc/party-portal.env
BASE=/srv/party-portal

[ "$(id -u)" -eq 0 ] || { echo "Запустите от root: sudo bash $0 ..." >&2; exit 1; }

echo "== Пакеты"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y ca-certificates curl openssl postgresql nginx ufw certbot python3-certbot-nginx
NODE_VER=$(/usr/bin/node -v 2>/dev/null || true)
if [[ "$NODE_VER" != v22.* ]]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

echo "== Подкачка (на 2 ГБ памяти npm ci может не хватить)"
if [ -z "$(swapon --show --noheadings)" ]; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "== Пользователи и папки"
id portal >/dev/null 2>&1 || useradd --system --home-dir "$BASE" --shell /usr/sbin/nologin portal
id deploy >/dev/null 2>&1 || useradd --create-home --shell /bin/bash deploy
usermod -aG portal deploy
install -d -o deploy -g deploy -m 755 "$BASE" "$BASE/releases" "$BASE/logs"
install -d -o deploy -g deploy -m 700 "$BASE/incoming"
install -d -o deploy -g portal -m 2770 "$BASE/shared"
install -d -o portal -g portal -m 755 "$BASE/shared/next-cache"

echo "== SSH-ключ для деплоя"
install -d -o deploy -g deploy -m 700 /home/deploy/.ssh
printf '%s\n' "$PUBKEY" > /home/deploy/.ssh/authorized_keys
chown deploy:deploy /home/deploy/.ssh/authorized_keys
chmod 600 /home/deploy/.ssh/authorized_keys

echo "== Права deploy только на перезапуск сервиса"
printf 'deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart party-portal\n' > /etc/sudoers.d/party-portal
chmod 440 /etc/sudoers.d/party-portal
visudo -cf /etc/sudoers.d/party-portal >/dev/null

echo "== База данных и env-файл"
if [ -f "$ENV_FILE" ]; then
  echo "$ENV_FILE уже есть: базу и пароль не трогаю"
else
  PG_PASS=$(openssl rand -hex 24)
  SQL=$(mktemp)
  chmod 600 "$SQL"
  # Одна команда на строку: CREATE DATABASE нельзя в общей транзакции
  {
    echo "create role portal_app login createrole password '$PG_PASS';"
    echo "create database portal owner portal_app;"
  } > "$SQL"
  cat "$SQL" | sudo -u postgres psql -v ON_ERROR_STOP=1 >/dev/null
  rm -f "$SQL"
  {
    echo "NODE_ENV=production"
    echo "HOSTNAME=127.0.0.1"
    echo "DATABASE_URL=postgres://portal_app:$PG_PASS@127.0.0.1:5432/portal"
    echo "PORTAL_TZ=Europe/Minsk"
    if [ "$DOMAIN" != "_" ]; then echo "PORTAL_ALLOWED_ORIGINS=https://$DOMAIN"; fi
  } > "$ENV_FILE"
  chown root:portal "$ENV_FILE"
  chmod 640 "$ENV_FILE"
  echo "Пароль базы записан в $ENV_FILE (только root и группа portal)"
fi

echo "== Служба приложения"
install -m 644 "$HERE/party-portal.service" /etc/systemd/system/party-portal.service
systemctl daemon-reload
systemctl enable party-portal >/dev/null

echo "== nginx"
sed "s/__DOMAIN__/$DOMAIN/g" "$HERE/nginx.conf" > /etc/nginx/sites-available/party-portal
ln -sf /etc/nginx/sites-available/party-portal /etc/nginx/sites-enabled/party-portal
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx
if [ "$DOMAIN" != "_" ] && [ "$EMAIL" != "-" ]; then
  certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "$EMAIL" --redirect \
    || echo "ВНИМАНИЕ: сертификат не выдан. Проверьте, что домен указывает на этот сервер, и запустите certbot позже."
fi

echo "== Файрвол"
ufw allow OpenSSH >/dev/null
ufw allow 'Nginx Full' >/dev/null
ufw --force enable >/dev/null

echo
echo "Готово. Дальше:"
echo "1) Отпечаток ключа сервера (сверьте с тем, что видите в консоли хостинга):"
ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub
echo "2) На своём компьютере выполните: ssh-keyscan -t ed25519 <IP или домен сервера>"
echo "   и вставьте строку в секрет GitHub VPS_KNOWN_HOSTS."
echo "3) Первый выкат: GitHub → Actions → Deploy party portal to VPS → Run workflow."
