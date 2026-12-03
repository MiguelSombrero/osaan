# Task 04: One secrets mechanism, applied by ArgoCD

- **Status:** needs-refinement
- **Iteration:** [4](../iteration-4.md)
- **Covers:** DW-2

## Why

Two mechanisms carry secrets, and neither is reconciled from git:

- `setup-cluster.sh` decrypts `manifests/environments/osaan-dev/secrets.enc.yaml`
  with SOPS and applies it once (`osaan-ui-secret`,
  `osaan-admin-backend-secret`, `redis-secret`,
  `argocd-initial-admin-secret`). A changed value needs the script again;
  the script carries a TODO to let ArgoCD decrypt.
- External Secrets 2.4.0 exists only to copy PGO's
  `osaan-db-pguser-keycloakuser` from `osaan-dev` to the `keycloak`
  namespace.

Other secrets come from neither: the script creates the Docker Hub
credentials from environment variables and the Keycloak truststore with
`keytool`. Grafana's admin password is `admin` in plain values, and the
Keycloak client secrets sit in plain text in the realm import. The
secrets template still tells the reader to run a `seal-secrets.sh` that
does not exist.

## Scope

- One mechanism, declared in git and applied by ArgoCD, for every secret
  the platform and the apps read. Bootstrap inputs stay outside it: the
  age key, and the optional Docker Hub credentials, which are personal and
  never committed.
- The other mechanism and its component are removed.
- The database credentials Keycloak needs reach its namespace without a
  copy between namespaces, or by the chosen mechanism.
- The secrets template and the README describe how to add or change a
  secret.

## Constraints

- Builds on [task 01](01-gitops-layout.md) and lands with
  [task 03](03-bootstrap-only.md).
- Binds the secrets that [task 07](07-keycloak.md) (Keycloak admin and
  client secrets) and [task 10](10-observability.md) (Grafana admin) move.

## Open questions

- Which one stays: SOPS decrypted by ArgoCD, External Secrets with a
  local secret store, or SOPS through an operator?

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` fails when a `Secret` with data is
      committed unencrypted, apart from the template
- [ ] With ArgoCD pointed at the branch, a changed secret value in git
      reaches the cluster without running a script
- [ ] On a fresh cluster, `make cluster-verify` passes with every secret
      from the one mechanism
