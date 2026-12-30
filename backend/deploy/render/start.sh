#!/bin/sh
set -eu

mkdir -p storage/app/public storage/app/private storage/framework/cache/data \
  storage/framework/sessions storage/framework/views storage/logs bootstrap/cache
chown www-data:www-data storage/app storage/app/public storage/app/private \
  storage/framework storage/framework/cache storage/framework/cache/data \
  storage/framework/sessions storage/framework/views storage/logs bootstrap/cache

if [ ! -e public/storage ]; then
  ln -s /var/www/html/storage/app/public public/storage
fi

# Render mounts secret files for the entrypoint user. The public CA must also
# be readable by PHP-FPM and the queue worker so they can verify PostgreSQL.
if [ -n "${DB_SSLROOTCERT:-}" ]; then
  install -m 0644 "$DB_SSLROOTCERT" /tmp/zentea-postgres-ca.pem
  export DB_SSLROOTCERT=/tmp/zentea-postgres-ca.pem
fi

php artisan migrate --force
exec /usr/bin/supervisord -c /etc/supervisord.conf
