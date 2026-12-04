#!/bin/sh
# Gives Keycloak its permanent admin and removes the temporary one, then
# leaves the Job's second container to apply the realm. Runs on every sync, so
# it must do nothing when there is nothing to do.
#
# A fresh Keycloak has only the operator's generated bootstrap admin (the
# Secret osaan-keycloak-initial-admin). The permanent admin's name and password
# come from the keycloak-admin Secret in git. The bootstrap admin is removed
# for good: Keycloak creates one only in an empty master realm.
#
# Needs KEYCLOAK_URL, ADMIN_USERNAME and ADMIN_PASSWORD; BOOTSTRAP_USERNAME and
# BOOTSTRAP_PASSWORD only while the bootstrap admin exists. KCADM, WAIT_SECONDS
# and RETRY_SECONDS exist for scripts/keycloak-realm.test.mjs.
set -eu

export HOME=/tmp
kcadm=${KCADM:-/opt/keycloak/bin/kcadm.sh}
wait_seconds=${WAIT_SECONDS:-300}
retry_seconds=${RETRY_SECONDS:-10}
last_error=/tmp/kcadm-error

login() {
  "$kcadm" config credentials --server "$KEYCLOAK_URL" --realm master --user "$1" --password "$2" > /dev/null 2> "$last_error"
}

# Keycloak may still be starting, and a fresh one answers only the bootstrap admin.
waited=0
as=
while [ -z "$as" ]; do
  if login "$ADMIN_USERNAME" "$ADMIN_PASSWORD"; then
    as=$ADMIN_USERNAME
  elif [ -n "${BOOTSTRAP_USERNAME:-}" ] && login "$BOOTSTRAP_USERNAME" "$BOOTSTRAP_PASSWORD"; then
    as=$BOOTSTRAP_USERNAME
  elif [ "$waited" -ge "$wait_seconds" ]; then
    echo "Neither the admin $ADMIN_USERNAME nor a bootstrap admin can sign in to $KEYCLOAK_URL:" >&2
    cat "$last_error" >&2
    echo "If Keycloak is up, the keycloak-admin Secret differs from the live password: reset it in the console or with kcadm.sh set-password." >&2
    exit 1
  else
    sleep "$retry_seconds"
    waited=$((waited + retry_seconds))
  fi
done

if [ "$as" != "$ADMIN_USERNAME" ]; then
  echo "Creating the permanent admin $ADMIN_USERNAME"
  "$kcadm" create users -r master -s "username=$ADMIN_USERNAME" -s enabled=true
  "$kcadm" set-password -r master --username "$ADMIN_USERNAME" --new-password "$ADMIN_PASSWORD"
  "$kcadm" add-roles -r master --uusername "$ADMIN_USERNAME" --rolename admin
  login "$ADMIN_USERNAME" "$ADMIN_PASSWORD"
fi

# Every temporary admin: the one the operator generated, or one a failed run left.
temporary=$("$kcadm" get users -r master -q q=is_temporary_admin:true --fields id --format csv --noquotes)
for id in $temporary; do
  echo "Deleting the temporary admin $id"
  "$kcadm" delete "users/$id" -r master
done
