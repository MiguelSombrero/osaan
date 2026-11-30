# Iteration 4 — Platform

Goal: the k3d platform and GitOps setup follow current practice and run
current versions, with each component restructured and upgraded in one
task and verified with `make cluster-verify`.

## Done when

Written at refinement.

## Tasks

Planned, one line each. Task files are written when this iteration is
refined. Each task compares what is there against current practice first,
and the change follows from that comparison.

1. **GitOps layout.** Separate reusable charts from environment values.
   Today per-service values live inside the chart directories. Put all ArgoCD
   applications in one place (now split between `argocd/` and
   `manifests/argocd-apps/`), and use an AppProject instead of `default`.
2. **Image versioning.** Immutable tags from CI instead of `latest` plus
   digest write-back, and decide whether Image Updater stays. Since
   iteration 1 task 27 it writes digests to the Applications in the
   cluster, not to git, because the `dev` ruleset rejects its pushes. Also remove
   the `osaan-local/*` images that `make cluster-verify` imports into the
   k3d nodes; each run adds one per app and nothing deletes them.
3. **One owner per component.** Istio is installed by `setup-cluster.sh`
   *and* managed by ArgoCD. Analyse the whole script, reduce it to
   bootstrap (cluster, ArgoCD, age key) and let ArgoCD install the rest.
   Decide the most mature, production-ready way to install operators
   (ArgoCD with OLM Subscriptions, their Helm charts or plain manifests),
   revisiting iteration 1 task 14, which installs them from the script
   without OLM (asked by the PO at iteration 1 refinement).
4. **Secrets.** SOPS decrypted by the script and External Secrets are both
   in use; keep one mechanism.
5. **Istio 1.29 → 1.32**, one minor version at a time. Also decide on
   Kubernetes Gateway API instead of Istio `Gateway` resources, and on
   ambient mode instead of sidecars once on 1.32: osaan-dev would need a
   waypoint to keep its L7 telemetry, tracing and DestinationRules. If
   ambient is chosen, remove iteration 1 task 18's `Sidecar` resource.
   Also make the mesh survive a day-old cluster: when iteration 2 closed,
   every sidecar's 24-hour workload certificate had expired without
   renewal, probably while the Mac slept, and the gateway answered 503
   until the pods were recreated (see [common failures](../common-failures.md)).
   Decide between a longer certificate lifetime for the local cluster and
   a check in `make cluster-status` that names the pods to recreate.
6. **PostgreSQL operator.** CrunchyData PGO, or CloudNativePG — decided
   at refinement.
7. **Keycloak 26.6 → 26.8**, realm import reviewed (operator
   realm import or keycloak-config-cli); Keycloak admin passwords changed (old TODO).
8. **ArgoCD 3.3 → 3.6, cert-manager 1.19 → 1.21, External Secrets, Image
   Updater, RabbitMQ operator**, each via `upgrade-component`.
   With cert-manager, the cluster CA is published to `osaan-dev` and both
   UI backends trust it through `NODE_EXTRA_CA_CERTS`, so
   `NODE_TLS_REJECT_UNAUTHORIZED=0` leaves their values (decided at
   iteration 2 refinement).
9. **Testkube 2.9 → 2.16,** with the e2e workflows triggered and reported
   reliably: failure notifications and a way to view Playwright reports
   (old TODOs). The TestTriggers that ran dev's workflows during
   `make cluster-verify` are handled in iteration 1 task 13. Found there:
   on 2.9.5 none of the four TestTriggers ever matches (see
   [common failures](../common-failures.md)).
10. **Mailhog → Mailpit,** and observability charts (Prometheus, Grafana,
    Jaeger, Kiali) to current versions; decide on an OpenTelemetry
    Collector and on log aggregation (old TODO). The services' tracing
    moves from Zipkin export to OTLP here (decided at iteration 1
    refinement).
