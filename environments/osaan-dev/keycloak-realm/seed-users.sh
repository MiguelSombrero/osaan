#!/bin/sh
# Seeded users need the ids the services' seed data names. keycloak-config-cli
# goes through the admin API, which ignores ids; a partial import keeps them.
# Runs on every sync, so it must be idempotent.
# KCADM, SEEDED_USERS and IMPORT_FILE are for scripts/keycloak-realm.test.mjs.
set -eu

export HOME=/tmp
kcadm=${KCADM:-/opt/keycloak/bin/kcadm.sh}
seeded_users=${SEEDED_USERS:-/scripts/seeded-users.txt}
realm=osaan
import=${IMPORT_FILE:-/tmp/seeded-users.json}

"$kcadm" config credentials --server "$KEYCLOAK_URL" --realm master --user "$ADMIN_USERNAME" --password "$ADMIN_PASSWORD" > /dev/null

if ! "$kcadm" get realms --fields realm --format csv --noquotes | grep -qx "$realm"; then
  echo "Creating the realm $realm"
  "$kcadm" create realms -s "realm=$realm" -s "id=$realm" -s enabled=true
fi

printf '{"ifResourceExists":"SKIP","users":[' > "$import"
separator=
while read -r id username email; do
  case "$id" in '' | '#'*) continue ;; esac
  # kcadm must not read the file the loop is reading.
  current=$("$kcadm" get users -r "$realm" -q "username=$username" -q exact=true --fields id --format csv --noquotes < /dev/null)
  if [ -n "$current" ] && [ "$current" != "$id" ]; then
    echo "Deleting $username ($current) to import it again as $id"
    "$kcadm" delete "users/$current" -r "$realm" < /dev/null
  fi
  printf '%s{"id":"%s","username":"%s","email":"%s","enabled":true,"emailVerified":true}' "$separator" "$id" "$username" "$email" >> "$import"
  separator=,
done < "$seeded_users"
printf ']}\n' >> "$import"

"$kcadm" create partialImport -r "$realm" -f "$import"
