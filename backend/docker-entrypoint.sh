#!/bin/sh
# Generates the secrets a fresh install needs (once, kept in /data), applies
# migrations, then starts the API. Values set in the environment always win.
set -eu
SECRETS=/data/secrets.env
if [ ! -f "$SECRETS" ]; then
  umask 077
  {
    echo "GENERATED_JWT_ACCESS_SECRET=$(node -e "process.stdout.write(require('crypto').randomBytes(48).toString('hex'))")"
    echo "GENERATED_CREDENTIALS_ENCRYPTION_KEY=$(node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64'))")"
  } > "$SECRETS"
  echo "stackduck: generated secrets in $SECRETS."
  echo "stackduck: back up the 'api-data' volume — losing the encryption key means reconnecting every data source."
fi
# shellcheck disable=SC1090
. "$SECRETS"
export JWT_ACCESS_SECRET="${JWT_ACCESS_SECRET:-$GENERATED_JWT_ACCESS_SECRET}"
export CREDENTIALS_ENCRYPTION_KEY="${CREDENTIALS_ENCRYPTION_KEY:-$GENERATED_CREDENTIALS_ENCRYPTION_KEY}"
node dist/src/database/migrate.js
exec node dist/src/main.js
