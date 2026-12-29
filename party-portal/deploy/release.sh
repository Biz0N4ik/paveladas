#!/usr/bin/env bash
# Выкат одной версии. Запускает GitHub Actions по SSH (пользователь deploy):
#   bash release.sh /srv/party-portal/incoming/<имя>.tar.gz
# Порядок: распаковка → npm ci → миграции базы → переключение → перезапуск → проверка.
# Если сайт не отвечает, возвращаем предыдущую версию. Миграции назад не откатываются.
set -euo pipefail

BASE=${PP_BASE:-/srv/party-portal}
ENV_FILE=${PP_ENV_FILE:-/etc/party-portal.env}
# Порт проверки задаём отдельно: env-файл не должен его подменить
HEALTH_PORT=${PP_PORT:-3000}
RESTART_CMD=${PP_RESTART_CMD:-"sudo -n /usr/bin/systemctl restart party-portal"}
KEEP=5
SELF=$(readlink -f "${BASH_SOURCE[0]}")
ARCHIVE=${1:?укажите архив релиза}

[ -r "$ENV_FILE" ] || { echo "Нет доступа к $ENV_FILE. Сначала bootstrap.sh" >&2; exit 1; }
set -a
# shellcheck source=/dev/null
. "$ENV_FILE"
set +a
[ -n "${DATABASE_URL:-}" ] || { echo "В $ENV_FILE не задан DATABASE_URL" >&2; exit 1; }

STAMP=$(date -u +%Y%m%d-%H%M%S)
REL="$BASE/releases/$STAMP"
PREV=$(readlink -f "$BASE/current" 2>/dev/null || true)

echo "== Распаковка $STAMP"
mkdir -p "$REL" "$BASE/logs"
# Неудачный релиз убираем, пока он не стал текущим
SWITCHED=0
trap '[ "$SWITCHED" -eq 1 ] || rm -rf "$REL"' EXIT
tar -xzf "$ARCHIVE" -C "$REL"
cd "$REL"

echo "== Зависимости"
# devDependencies нужны для миграций (tsx); NODE_ENV=production из env-файла иначе их пропустит
npm ci --include=dev --no-audit --no-fund

# Кэш картинок Next пишем в общую папку: релиз только для чтения у службы
rm -rf .next/cache
ln -s "$BASE/shared/next-cache" .next/cache
# Ключ дополнений (update.key) в git не лежит: если положили на сервер, подключаем
if [ -f "$BASE/shared/update.key" ]; then ln -sf "$BASE/shared/update.key" update.key; fi

echo "== База: миграции и проверка кампании"
LOG="$BASE/logs/$STAMP.log"
if ! ./node_modules/.bin/tsx scripts/deploy.ts >"$LOG" 2>&1; then
  grep -v 'ССЫЛКА МАСТЕРА' "$LOG" >&2 || true
  echo "Миграции не прошли. Сайт не переключён." >&2
  exit 1
fi
# Ссылка Мастера содержит ключ. В журнал Actions её не выводим, сохраняем на сервере
grep -v 'ССЫЛКА МАСТЕРА' "$LOG" || true
grep 'ССЫЛКА МАСТЕРА' "$LOG" > "$BASE/shared/gm-link.txt" || true
chmod 600 "$LOG" "$BASE/shared/gm-link.txt" 2>/dev/null || true

echo "== Переключение"
ln -sfn "$REL" "$BASE/current.new"
mv -Tf "$BASE/current.new" "$BASE/current"
SWITCHED=1
bash -c "$RESTART_CMD"

echo "== Проверка"
# Нужно 5 удачных ответов подряд: новая версия может ответить и тут же упасть
ok=0; streak=0
for _ in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$HEALTH_PORT/" || true)
  if [[ "$code" =~ ^[1-4][0-9][0-9]$ ]]; then streak=$((streak + 1)); else streak=0; fi
  if [ "$streak" -ge 5 ]; then ok=1; break; fi
  sleep 1
done

if [ "$ok" -ne 1 ]; then
  echo "Сайт не отвечает. Возвращаю предыдущую версию." >&2
  if [ -n "$PREV" ] && [ -d "$PREV" ]; then
    ln -sfn "$PREV" "$BASE/current.new"
    mv -Tf "$BASE/current.new" "$BASE/current"
    bash -c "$RESTART_CMD" || true
  fi
  rm -rf -- "$REL"
  exit 1
fi

echo "== Старые версии"
find "$BASE/releases" -mindepth 1 -maxdepth 1 -type d -printf '%T@ %p\n' | sort -rn | tail -n +$((KEEP + 1)) | cut -d' ' -f2- | xargs -r rm -rf --

case "$SELF" in
  "$BASE"/incoming/*) rm -f -- "$SELF" ;;
esac
case "$ARCHIVE" in
  "$BASE"/incoming/*) rm -f -- "$ARCHIVE" ;;
esac
echo "Готово: версия $STAMP работает."
