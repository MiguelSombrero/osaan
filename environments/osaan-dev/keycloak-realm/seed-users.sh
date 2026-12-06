#!/bin/sh
# Gives the osaan realm its seeded users with the ids the services' seed data
# names, before keycloak-config-cli applies the rest of the realm. Runs on every
# sync, so it must do nothing when there is nothing to do.
#
# Keycloak's admin API, which keycloak-config-cli creates users through,
# ignores a user's id and picks a random one; the competence-profile service
# finds a profile by that id (employees.keycloak_id). A partial import keeps the
# id. So this script creates the realm when it is missing and imports the users
# of seeded-users.txt, skipping a username that exists. A seeded user that
# exists with another id is deleted first and imported again: its open sessions
# end once. A user whose id is right is not touched.
#
# Needs KEYCLOAK_URL, ADMIN_USERNAME and ADMIN_PASSWORD. KCADM, SEEDED_USERS and
# IMPORT_FILE exist for scripts/keycloak-realm.test.mjs.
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
