#!/usr/bin/env bash
set -euo pipefail

# Bootstraps only; ArgoCD installs everything else. scripts/setup-cluster.test.mjs
# fails if this script installs more.

# ============================================================
# VERSION PINS — change here when upgrading
# ============================================================
CLUSTER_NAME="osaan-dev"
EXPECTED_CONTEXT="k3d-${CLUSTER_NAME}"
K3D_STORAGE_DIR="${HOME}/.osaan/k3d-storage"
# k3d 5.9.0's default. ArgoCD's version is in argocd/apps/argocd-app.yaml.
K3S_IMAGE="rancher/k3s:v1.35.5-k3s1"            # https://github.com/k3s-io/k3s/releases
# ============================================================

ARGOCD_APP="argocd/apps/argocd-app.yaml"

echo "===================================================="
echo "  Setting up local Kubernetes cluster: ${CLUSTER_NAME}"
echo "===================================================="

if ! command -v k3d >/dev/null 2>&1; then
  echo "❌ k3d is not installed. Please install it first: https://k3d.io/"
  exit 1
fi

check_prereqs() {
  local missing=()
  for cmd in kubectl helm docker; do
    command -v "$cmd" >/dev/null 2>&1 || missing+=("$cmd")
  done
  if [[ ${#missing[@]} -gt 0 ]]; then
    echo "❌ Missing required tools: ${missing[*]}"
    echo "   Install them before running this script."
    exit 1
  fi
  echo "✅ All prerequisite tools found"
}
check_prereqs

# Of Docker Desktop's 20 GB, ~3 GiB stays for image builds and Testcontainers.
# k3d 5.9.0 overstates /proc/meminfo by 2.4%, so eviction at 1536Mi left is
# ~1.1 GiB below the real limit. eviction-hard replaces k3s's list, so its disk
# thresholds are repeated. Loopback only: the gateway serves every UI.
# An existing cluster keeps its settings: delete it to change them.
if ! k3d cluster list | grep -q "${CLUSTER_NAME}"; then
  echo "==> Cluster '${CLUSTER_NAME}' not found. Creating it..."
  mkdir -p "${K3D_STORAGE_DIR}"
  k3d cluster create "${CLUSTER_NAME}" \
    --image "${K3S_IMAGE}" \
    --api-port 127.0.0.1:6550 \
    -p '127.0.0.1:9080:80@loadbalancer' \
    -p '127.0.0.1:443:443@loadbalancer' \
    --servers-memory 16896m \
    --k3s-arg '--kubelet-arg=eviction-hard=memory.available<1536Mi,imagefs.available<5%,nodefs.available<5%@server:*' \
    --k3s-arg '--kubelet-arg=system-reserved=memory=2Gi@server:*' \
    --volume "${K3D_STORAGE_DIR}:/var/lib/rancher/k3s/storage@all" \
    --k3s-arg '--disable=traefik@server:*'
else
  echo "✅ Cluster '${CLUSTER_NAME}' already exists."
fi

current_context=$(kubectl config current-context)
if [[ "$current_context" != "$EXPECTED_CONTEXT" ]]; then
  echo "❌ Current kubectl context is '$current_context'."
  echo "Please switch to the expected context '$EXPECTED_CONTEXT' before running this script:"
  echo "   kubectl config use-context $EXPECTED_CONTEXT"
  exit 1
else
  echo "✅ kubectl is using the correct context: $current_context"
fi

echo "==> Waiting for cluster to become ready..."
kubectl cluster-info >/dev/null

echo ""
echo "==> Creating the namespaces that take a bootstrap input..."
kubectl apply -f environments/osaan-dev/bootstrap/namespaces.yaml

echo ""
echo "==> Putting the age key in the argocd namespace..."
AGE_KEY_FILE="${SOPS_AGE_KEY_FILE:-${HOME}/.config/sops/age/keys.txt}"
if [[ ! -f "${AGE_KEY_FILE}" ]]; then
  echo "❌ The age private key is not at ${AGE_KEY_FILE}."
  echo "   Put it there, or point SOPS_AGE_KEY_FILE at it (see the README)."
  exit 1
fi
kubectl -n argocd create secret generic sops-age \
  --from-file=keys.txt="${AGE_KEY_FILE}" \
  --dry-run=client -o yaml | kubectl apply -f -

if [ -z "${DOCKERHUB_USERNAME:-}" ] || [ -z "${DOCKERHUB_TOKEN:-}" ]; then
  echo "⚠️  DOCKERHUB_USERNAME or DOCKERHUB_TOKEN is not set — the node will pull images from Docker Hub anonymously (rate-limited)."
else
  staging_namespace=$(kubectl get namespace osaan-staging --ignore-not-found -o name)
  if [[ -z "${staging_namespace}" ]]; then
    kubectl create -f environments/osaan-staging/namespace/namespace.yaml ||
      kubectl get namespace osaan-staging >/dev/null
  fi
  for namespace in osaan-dev testkube osaan-staging; do
    if ! kubectl create secret docker-registry dockerhub-credentials \
      --docker-server=https://index.docker.io/v1/ \
      --docker-username="${DOCKERHUB_USERNAME}" \
      --docker-password="${DOCKERHUB_TOKEN}" \
      -n "${namespace}" \
      --dry-run=client -o yaml 2>/dev/null | kubectl apply -f - 2>/dev/null; then
      echo "❌ Could not apply the Docker Hub pull secret in ${namespace}" >&2
      exit 1
    fi

    kubectl wait --for=create serviceaccount/default -n "${namespace}" --timeout=30s >/dev/null
    account=$(kubectl -n "${namespace}" get serviceaccount default \
      -o jsonpath='{.metadata.resourceVersion}{" "}{.imagePullSecrets[*].name}')
    if [[ " ${account} " != *' dockerhub-credentials '* ]]; then
      read -r -a account_fields <<< "${account}"
      # This patch replaces the list, so carry all entries and reject a stale read.
      pull_secrets='{"name":"dockerhub-credentials"}'
      for secret in "${account_fields[@]:1}"; do
        pull_secrets+=",{\"name\":\"${secret}\"}"
      done
      kubectl patch serviceaccount default -n "${namespace}" \
        -p "{\"metadata\":{\"resourceVersion\":\"${account_fields[0]}\"},\"imagePullSecrets\":[${pull_secrets}]}"
    fi
    echo "✅ Docker Hub image pull secret configured for ${namespace}"
  done
fi

# The server exits without argocd-secret.
kubectl apply -f environments/osaan-dev/bootstrap/argocd-secret.yaml

# Version and values come from the argocd Application, which then adopts this release.
argocd_field() {
  kubectl annotate --local -f "${ARGOCD_APP}" x=y -o jsonpath="$1"
}
echo ""
echo "=== Installing ArgoCD $(argocd_field '{.spec.source.targetRevision}') ..."
argocd_field '{.spec.source.helm.values}' | helm upgrade --install argocd argo-cd \
  --repo https://argoproj.github.io/argo-helm \
  --version "$(argocd_field '{.spec.source.targetRevision}')" \
  --namespace argocd \
  --values - \
  --wait --timeout 10m

echo ""
echo "=== Deploying ArgoCD app-of-apps ..."
# The root application belongs to a project.
kubectl apply -f argocd/projects/
kubectl apply -f argocd/app-of-apps.yaml

echo ""
echo "===================================================="
echo "✅ Cluster '${CLUSTER_NAME}' bootstrapped successfully!"
echo "   ArgoCD now installs the rest; watch it with: make cluster-status"
echo "===================================================="

kubectl get pods -A
