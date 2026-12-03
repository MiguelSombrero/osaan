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
`keytool`, and hashes the ArgoCD admin password itself. Grafana's admin
password is `admin` in plain values, and the Keycloak client secrets sit
in plain text in the realm import. The secrets template still tells the
reader to run a `seal-secrets.sh` that does not exist.

## Scope

- ArgoCD's repo-server decrypts the SOPS-encrypted secrets in git with
  KSOPS, so a changed value in git reaches the cluster on sync. Every
  secret the platform and the apps read comes this way, the ArgoCD admin
  password (stored as its bcrypt hash) included.
- Bootstrap inputs stay outside git: the age key, which the setup script
  puts in the `argocd` namespace, and the optional Docker Hub pull
  credentials, which are personal and never committed.
- External Secrets keeps its one copy until
  [task 06](06-postgres-operator.md) replaces the operator and removes it.
- The secrets template and the README say how to add or change a secret.

## Constraints

- **Mechanism (binds tasks 06, 07, 08 and 10):** SOPS with age, decrypted
  by ArgoCD through KSOPS. External Secrets with a local OpenBao and a
  SOPS operator were rejected. Decided by the PO at refinement.
- Builds on [task 01](01-gitops-layout.md) and lands with or before
  [task 03](03-bootstrap-only.md).
- KSOPS is installed at its current version; its image and the
  repo-server change are in this task.

## Open questions

**None.**

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` fails when a `Secret` with data is
      committed unencrypted, apart from the template
- [ ] With ArgoCD pointed at the branch, a changed secret value in git
      reaches the cluster without running a script
- [ ] On a fresh cluster, `make cluster-verify` passes with every
      application secret decrypted by ArgoCD
