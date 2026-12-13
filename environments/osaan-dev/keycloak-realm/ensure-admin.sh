#!/bin/sh
# Runs on every sync, so it must be idempotent. Keycloak recreates a bootstrap
# admin only in an empty master realm.
# KCADM, WAIT_SECONDS and RETRY_SECONDS are for scripts/keycloak-realm.test.mjs.
set -eu

export HOME=/tmp
kcadm=${KCADM:-/opt/keycloak/bin/kcadm.sh}
wait_seconds=${WAIT_SECONDS:-300}
retry_seconds=${RETRY_SECONDS:-10}

fail() {
  printf '%s\n' "$1" >&2
  exit 1
}

login() {
  "$kcadm" config credentials --server "$KEYCLOAK_URL" --realm master --user "$1" --password "$2" > /dev/null 2>&1
}

permanent_admin_id() {
  "$kcadm" get users -r master -q "username=$ADMIN_USERNAME" -q exact=true --fields id --format csv --noquotes 2> /dev/null
}

verify_permanent_admin() {
  login "$ADMIN_USERNAME" "$ADMIN_PASSWORD" &&
    verified_admin_id=$(permanent_admin_id) &&
    [ -n "$verified_admin_id" ] &&
    roles=$("$kcadm" get "users/$verified_admin_id/role-mappings/realm/composite" -r master --fields name --format csv --noquotes 2> /dev/null) &&
    printf '%s\n' "$roles" | grep -Fxq admin
}

admin_command() {
  failure=$1
  shift
  "$kcadm" "$@" > /dev/null 2>&1 || fail "$failure"
}

reconcile_permanent_admin() {
  existing_id=$(permanent_admin_id) || fail "Could not look up the permanent admin."
  if [ -z "$existing_id" ]; then
    admin_command "Could not create the permanent admin." \
      create users -r master -s "username=$ADMIN_USERNAME" -s enabled=true
  fi
  admin_command "Could not set the permanent admin password." \
    set-password -r master --username "$ADMIN_USERNAME" --new-password "$ADMIN_PASSWORD"
  admin_command "Could not grant the permanent account the master realm admin role." \
    add-roles -r master --uusername "$ADMIN_USERNAME" --rolename admin
}

waited=0
while ! verify_permanent_admin; do
  if [ -n "${BOOTSTRAP_USERNAME:-}" ] && [ -n "${BOOTSTRAP_PASSWORD:-}" ] &&
    login "$BOOTSTRAP_USERNAME" "$BOOTSTRAP_PASSWORD"; then
    reconcile_permanent_admin
    verify_permanent_admin || fail "Could not verify the permanent account as a master realm admin after bootstrap."
    break
  fi
  if [ "$waited" -ge "$wait_seconds" ]; then
    fail "Could not verify the permanent account as a master realm admin or sign in as a bootstrap admin. Check the keycloak-admin Secret and the live account's master realm admin role."
  fi
  sleep "$retry_seconds"
  waited=$((waited + retry_seconds))
done

temporary=$("$kcadm" get users -r master -q q=is_temporary_admin:true --fields id --format csv --noquotes 2> /dev/null) ||
  fail "Could not list temporary admins."
if printf '%s\n' "$temporary" | grep -Fxq "$verified_admin_id"; then
  fail "The permanent admin is marked temporary. Check the username in the keycloak-admin Secret."
fi
for id in $temporary; do
  echo "Deleting the temporary admin $id"
  admin_command "Could not delete the temporary admin $id." delete "users/$id" -r master
done
