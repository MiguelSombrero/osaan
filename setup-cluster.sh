#!/usr/bin/env bash
set -euo pipefail

# Bootstraps the cluster and nothing else: it creates the k3d cluster, installs
# ArgoCD with its Helm chart, provides the inputs that stay out of git (the age
# key, the Docker Hub pull credentials) and applies the root application. ArgoCD
# then manages itself and installs every other component, one Application each
# (argocd/apps), at the versions declared there. scripts/setup-cluster.test.mjs
# fails if this script installs anything else.

# ============================================================
# VERSION PINS — change here when upgrading
# ============================================================
CLUSTER_NAME="osaan-dev"                        # k3d prefixes context → k3d-osaan-dev
EXPECTED_CONTEXT="k3d-${CLUSTER_NAME}"
K3D_STORAGE_DIR="${HOME}/.osaan/k3d-storage"    # persistent; survives reboots
# What k3d 5.9.0 runs by default. ArgoCD's version and values are in argocd/apps/argocd-app.yaml.
K3S_IMAGE="rancher/k3s:v1.35.5-k3s1"            # https://github.com/k3s-io/k3s/releases
# ============================================================

ARGOCD_APP="argocd/apps/argocd-app.yaml"

echo "===================================================="
echo "  Setting up local Kubernetes cluster: ${CLUSTER_NAME}"
echo "===================================================="

# --- 1. Tarkista että k3d on asennettu ---
if ! command -v k3d >/dev/null 2>&1; then
  echo "❌ k3d is not installed. Please install it first: https://k3d.io/"
  exit 1
fi

# --- 2. Tarkista että kaikki tarvittavat työkalut on asennettu ---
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

# --- 3. Tarkista onko klusteri jo olemassa ---
# Memory, on Docker Desktop's 20 GB (see the README):
# - the node container is limited to 16.5 GiB, leaving about 3 GiB for image
#   builds and Testcontainers, which run beside the cluster;
# - the kubelet reports 2.4% more than that limit (k3d 5.9.0 writes the fake
#   /proc/meminfo in units of 1000), so it evicts pods when less than 1.5 GiB
#   is left, which is about 1.1 GiB below the real limit;
# - it keeps 2 GiB for k3s and containerd, which no pod requests. Setting
#   eviction-hard replaces k3s's own list, so its disk thresholds are repeated.
# The published ports and the API bind loopback only: the gateway behind them
# serves every UI to whoever reaches them. Docker Desktop for Mac still opens
# ports below 1024 (443) on all interfaces, but resets what is not loopback.
# An existing cluster keeps its settings: delete it first to change them.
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

# --- 4. Tarkista että ollaan oikeassa klusterissa ---
current_context=$(kubectl config current-context)
if [[ "$current_context" != "$EXPECTED_CONTEXT" ]]; then
  echo "❌ Current kubectl context is '$current_context'."
  echo "Please switch to the expected context '$EXPECTED_CONTEXT' before running this script:"
  echo "   kubectl config use-context $EXPECTED_CONTEXT"
  exit 1
else
  echo "✅ kubectl is using the correct context: $current_context"
fi

# --- 5. Odota että klusteri on käyttövalmis ---
echo "==> Waiting for cluster to become ready..."
kubectl cluster-info >/dev/null

# --- 6. The namespaces that take an input ---
echo ""
echo "==> Creating the namespaces that take a bootstrap input..."
kubectl apply -f environments/osaan-dev/bootstrap/namespaces.yaml

# --- The age key ArgoCD decrypts the secrets in git with ---
# A bootstrap input: it never goes to git. ArgoCD's repo-server mounts it (see
# repoServer in the argocd Application) and applies environments/osaan-dev/secrets
# with it.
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

# --- Docker Hub image pull secret ---
# Lets the k3d node pull the Osaan and Testkube images without hitting the
# unauthenticated rate limit. Requires DOCKERHUB_USERNAME and DOCKERHUB_TOKEN env vars.
if [ -z "${DOCKERHUB_USERNAME:-}" ] || [ -z "${DOCKERHUB_TOKEN:-}" ]; then
  echo "⚠️  DOCKERHUB_USERNAME or DOCKERHUB_TOKEN is not set — the node will pull images from Docker Hub anonymously (rate-limited)."
else
  for namespace in osaan-dev testkube; do
    kubectl create secret docker-registry dockerhub-credentials \
      --docker-server=https://index.docker.io/v1/ \
      --docker-username="${DOCKERHUB_USERNAME}" \
      --docker-password="${DOCKERHUB_TOKEN}" \
      -n "${namespace}" \
      --dry-run=client -o yaml | kubectl apply -f -

    # The namespace's default service account appears a moment after the namespace.
    until kubectl -n "${namespace}" get serviceaccount default >/dev/null 2>&1; do
      sleep 1
    done
    kubectl patch serviceaccount default -n "${namespace}" \
      -p '{"imagePullSecrets": [{"name": "dockerhub-credentials"}]}'
    echo "✅ Docker Hub image pull secret configured for ${namespace}"
  done
fi

# --- Installing ArgoCD ---
# Empty argocd-secret first: the server exits without it (see the file).
kubectl apply -f environments/osaan-dev/bootstrap/argocd-secret.yaml

# The chart version and the values come from the argocd Application, so there is
# one place to change them; once the root application is applied that Application
# adopts this release.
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

# --- Deploying ArgoCD app-of-apps ---
echo ""
echo "=== Deploying ArgoCD app-of-apps ..."
# The projects first: the root application belongs to one of them.
kubectl apply -f argocd/projects/
kubectl apply -f argocd/app-of-apps.yaml

echo ""
echo "===================================================="
echo "✅ Cluster '${CLUSTER_NAME}' bootstrapped successfully!"
echo "   ArgoCD now installs the rest; watch it with: make cluster-status"
echo "===================================================="

kubectl get pods -A
