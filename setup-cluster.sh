#!/usr/bin/env bash
set -euo pipefail

# ============================================================
# VERSION PINS — change here when upgrading a component
# ============================================================
CLUSTER_NAME="osaan-dev"                        # k3d prefixes context → k3d-osaan-dev
EXPECTED_CONTEXT="k3d-${CLUSTER_NAME}"
BACKUP_DIR="${HOME}/.osaan/backup"
K3D_STORAGE_DIR="${HOME}/.osaan/k3d-storage"    # persistent; survives reboots

# Verify each version at the linked release pages before changing
ISTIO_VERSION="1.29.2"          # https://istio.io/latest/docs/releases/supported-releases/
CERT_MANAGER_VERSION="v1.19.5"  # https://github.com/cert-manager/cert-manager/releases
KEYCLOAK_VERSION="26.6.1"       # https://github.com/keycloak/keycloak-k8s-resources/tags
PGO_VERSION="5.8.9"             # https://github.com/CrunchyData/postgres-operator/releases
RABBITMQ_OPERATOR_VERSION="v2.23.3"     # https://github.com/rabbitmq/cluster-operator/releases
ARGOCD_VERSION="v3.3.8"         # https://github.com/argoproj/argo-cd/releases
ARGOCD_IMAGE_UPDATER_VERSION="v1.2.0"   # https://github.com/argoproj-labs/argocd-image-updater/releases
KSOPS_VERSION="v4.5.1"          # https://github.com/viaduct-ai/kustomize-sops/releases
EXTERNAL_SECRETS_CHART_VERSION="2.4.0"   # https://github.com/external-secrets/external-secrets/releases
TESTKUBE_VERSION="2.9.5"                # https://github.com/kubeshop/testkube/releases
# minio/minio is gone from Docker Hub; pgsty/minio is a drop-in fork. Revisit with the Testkube upgrade (iteration 4).
TESTKUBE_MINIO_IMAGE="pgsty/minio"
TESTKUBE_MINIO_TAG="RELEASE.2026-08-04T00-00-00Z"   # https://hub.docker.com/r/pgsty/minio/tags
# ============================================================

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
  for cmd in kubectl helm keytool docker; do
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
# An existing cluster keeps its settings: delete it first to change them.
if ! k3d cluster list | grep -q "${CLUSTER_NAME}"; then
  echo "==> Cluster '${CLUSTER_NAME}' not found. Creating it..."
  mkdir -p "${K3D_STORAGE_DIR}"
  k3d cluster create "${CLUSTER_NAME}" \
    --api-port 6550 \
    -p '9080:80@loadbalancer' \
    -p '443:443@loadbalancer' \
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

# --- Helper-funktio odottamaan deploymenteja ---
wait_for_deployments() {
  local namespace=$1
  echo "⏳ Waiting for deployments in namespace '$namespace'..."
  # Odotetaan että namespace ilmestyy
  until kubectl get ns "$namespace" >/dev/null 2>&1; do
    sleep 2
  done

  # Odotetaan että deploymentit ovat näkyvissä
  until kubectl -n "$namespace" get deployments >/dev/null 2>&1; do
    sleep 2
  done

  kubectl -n "$namespace" wait --timeout=600s --for=condition=available deployment --all || true
}

# Sets a memory request on an upstream manifest that has none, or a wrong one:
# request_memory <namespace> <kind/name> <container> <quantity>
request_memory() {
  kubectl -n "$1" set resources "$2" --containers="$3" --requests="memory=$4"
}

# --- 6. Installing Namespaces ---
echo ""
echo "==> Installing Namespaces..."
kubectl apply -f environments/osaan-dev/bootstrap/namespaces.yaml

# --- The age key ArgoCD decrypts the secrets in git with ---
# A bootstrap input: it never goes to git. ArgoCD's repo-server mounts it (see
# the KSOPS patch below) and applies environments/osaan-dev/secrets with it.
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

# --- Installing Istio via Helm ---
echo ""
echo "==> Installing Istio ${ISTIO_VERSION} via Helm..."
helm repo add istio https://istio-release.storage.googleapis.com/charts >/dev/null 2>&1
helm repo update >/dev/null 2>&1

helm upgrade --install istio-base istio/base \
  --version "${ISTIO_VERSION}" \
  -n istio-system \
  --create-namespace

# The memory requests match argocd/apps/istio-app.yaml, so pods
# injected before ArgoCD takes over are sized the same.
helm upgrade --install istiod istio/istiod \
  --version "${ISTIO_VERSION}" \
  -n istio-system \
  --set resources.requests.memory=160Mi \
  --set global.proxy.resources.requests.memory=64Mi

helm upgrade --install istio-ingressgateway istio/gateway \
  --version "${ISTIO_VERSION}" \
  -n istio-system \
  --set resources.requests.memory=80Mi

wait_for_deployments "istio-system"

# --- Cluster DNS: gateway hosts for pods outside the mesh ---
echo ""
echo "==> Configuring CoreDNS override for the gateway hosts..."
kubectl apply -f environments/osaan-dev/bootstrap/coredns-custom.yaml
kubectl -n kube-system rollout restart deployment/coredns
kubectl -n kube-system rollout status deployment/coredns --timeout=120s

# --- Installing cert-manager ---
echo ""
echo "==> Installing cert-manager ${CERT_MANAGER_VERSION}..."
kubectl apply -f "https://github.com/cert-manager/cert-manager/releases/download/${CERT_MANAGER_VERSION}/cert-manager.yaml"
request_memory cert-manager deployment/cert-manager cert-manager-controller 40Mi
request_memory cert-manager deployment/cert-manager-cainjector cert-manager-cainjector 96Mi
request_memory cert-manager deployment/cert-manager-webhook cert-manager-webhook 32Mi
wait_for_deployments "cert-manager"

# --- Installing Keycloak ---
echo ""
echo "=== Installing Keycloak ${KEYCLOAK_VERSION}..."
kubectl apply -f "https://raw.githubusercontent.com/keycloak/keycloak-k8s-resources/${KEYCLOAK_VERSION}/kubernetes/keycloaks.k8s.keycloak.org-v1.yml"
kubectl apply -f "https://raw.githubusercontent.com/keycloak/keycloak-k8s-resources/${KEYCLOAK_VERSION}/kubernetes/keycloakrealmimports.k8s.keycloak.org-v1.yml"
kubectl -n keycloak apply -f "https://raw.githubusercontent.com/keycloak/keycloak-k8s-resources/${KEYCLOAK_VERSION}/kubernetes/kubernetes.yml"
request_memory keycloak deployment/keycloak-operator keycloak-operator 224Mi
wait_for_deployments "keycloak"

# --- Installing Postgres Operator ---
# Helm installs a chart's CRDs only once: a new PGO_VERSION on an existing
# cluster needs them applied separately.
echo ""
echo "=== Installing CrunchyData Postgres Operator ${PGO_VERSION}..."
helm upgrade --install pgo oci://registry.developers.crunchydata.com/crunchydata/pgo \
  --version "${PGO_VERSION}" \
  -n postgres-operator \
  --create-namespace \
  --set resources.controller.requests.memory=64Mi
wait_for_deployments "postgres-operator"

# --- Installing RabbitMQ Operator ---
# Needs cert-manager: the manifest issues its webhook certificate with it.
echo ""
echo "=== Installing RabbitMQ Cluster Operator ${RABBITMQ_OPERATOR_VERSION}..."
kubectl apply -f "https://github.com/rabbitmq/cluster-operator/releases/download/${RABBITMQ_OPERATOR_VERSION}/cluster-operator.yml"
request_memory rabbitmq-system deployment/rabbitmq-cluster-operator operator 48Mi
wait_for_deployments "rabbitmq-system"

# --- Installing ArgoCD ---
echo ""
echo "=== Installing ArgoCD ${ARGOCD_VERSION}..."
kubectl apply -n argocd --server-side -f "https://raw.githubusercontent.com/argoproj/argo-cd/${ARGOCD_VERSION}/manifests/install.yaml"

echo "==> Configuring ArgoCD: server insecure (behind TLS ingress), kustomize plugins on for KSOPS..."
kubectl -n argocd patch configmap argocd-cmd-params-cm \
  --type merge \
  -p '{"data":{"server.insecure":"true"}}'
kubectl -n argocd patch configmap argocd-cm \
  --type merge \
  -p '{"data":{"kustomize.buildOptions":"--enable-alpha-plugins --enable-exec"}}'

# KSOPS lets the repo-server decrypt SOPS-encrypted manifests: an init container
# copies its binary and its kustomize into the pod, and the age key is mounted.
# The admin password is not set here: ArgoCD applies its bcrypt hash from
# environments/osaan-dev/secrets.
echo "==> Installing KSOPS ${KSOPS_VERSION} in the ArgoCD repo-server..."
kubectl -n argocd patch deployment argocd-repo-server --patch-file /dev/stdin <<EOF
spec:
  template:
    spec:
      volumes:
        - name: ksops-tools
          emptyDir: {}
        - name: sops-age
          secret:
            secretName: sops-age
      initContainers:
        - name: install-ksops
          image: viaductoss/ksops:${KSOPS_VERSION}
          command: ["/usr/local/bin/ksops", "install", "--with-kustomize", "/ksops-tools"]
          volumeMounts:
            - name: ksops-tools
              mountPath: /ksops-tools
      containers:
        - name: argocd-repo-server
          env:
            - name: SOPS_AGE_KEY_FILE
              value: /sops-age/keys.txt
          volumeMounts:
            - name: ksops-tools
              mountPath: /usr/local/bin/kustomize
              subPath: kustomize
            - name: ksops-tools
              mountPath: /usr/local/bin/ksops
              subPath: ksops
            - name: sops-age
              mountPath: /sops-age
              readOnly: true
EOF

request_memory argocd statefulset/argocd-application-controller argocd-application-controller 832Mi
request_memory argocd deployment/argocd-repo-server argocd-repo-server 64Mi
request_memory argocd deployment/argocd-server argocd-server 48Mi
request_memory argocd deployment/argocd-applicationset-controller argocd-applicationset-controller 48Mi
request_memory argocd deployment/argocd-dex-server dex 48Mi
request_memory argocd deployment/argocd-notifications-controller argocd-notifications-controller 48Mi
request_memory argocd deployment/argocd-redis redis 16Mi

kubectl -n argocd rollout restart deployment argocd-server
kubectl -n argocd rollout status deployment argocd-server
wait_for_deployments "argocd"

# --- Installing ArgoCD Image Updater ---
echo ""
echo "=== Installing ArgoCD Image Updater..."
kubectl apply -n argocd -f "https://raw.githubusercontent.com/argoproj-labs/argocd-image-updater/${ARGOCD_IMAGE_UPDATER_VERSION}/config/install.yaml"
request_memory argocd deployment/argocd-image-updater-controller argocd-image-updater-controller 48Mi
wait_for_deployments "argocd"

# Create Docker Hub credentials for Image Updater registry polling.
# Requires DOCKERHUB_USERNAME and DOCKERHUB_TOKEN env vars.
if [ -z "${DOCKERHUB_USERNAME:-}" ] || [ -z "${DOCKERHUB_TOKEN:-}" ]; then
  echo "⚠️  DOCKERHUB_USERNAME or DOCKERHUB_TOKEN is not set — Image Updater will poll Docker Hub anonymously (rate-limited)."
else
  kubectl create secret generic argocd-image-updater-dockerhub \
    --from-literal=credentials="${DOCKERHUB_USERNAME}:${DOCKERHUB_TOKEN}" \
    -n argocd \
    --dry-run=client -o yaml | kubectl apply -f -

  kubectl -n argocd patch configmap argocd-image-updater-config \
    --type merge \
    -p '{
      "data": {
        "registries.conf": "registries:\n- name: Docker Hub\n  prefix: docker.io\n  api_url: https://registry-1.docker.io\n  credentials: secret:argocd/argocd-image-updater-dockerhub#credentials\n  defaultns: library\n  default: true\n"
      }
    }'
  # Restart the controller so it reloads registries.conf from the updated configmap.
  # The pod reads the file only at startup, so patching the configmap alone is not enough.
  kubectl -n argocd rollout restart deployment/argocd-image-updater-controller
  kubectl -n argocd rollout status deployment/argocd-image-updater-controller
  echo "✅ ArgoCD Image Updater Docker Hub credentials configured"

  # Create image pull secret for osaan-dev so k3d nodes can pull images
  # from Docker Hub without hitting the unauthenticated rate limit.
  kubectl create secret docker-registry dockerhub-credentials \
    --docker-server=https://index.docker.io/v1/ \
    --docker-username="${DOCKERHUB_USERNAME}" \
    --docker-password="${DOCKERHUB_TOKEN}" \
    -n osaan-dev \
    --dry-run=client -o yaml | kubectl apply -f -

  kubectl patch serviceaccount default -n osaan-dev \
    -p '{"imagePullSecrets": [{"name": "dockerhub-credentials"}]}'
  echo "✅ Docker Hub image pull secret configured for osaan-dev"
fi

# --- Installing External Secrets ---
echo ""
echo "=== Installing External Secrets ${EXTERNAL_SECRETS_CHART_VERSION}..."
helm repo add external-secrets https://charts.external-secrets.io >/dev/null 2>&1
helm repo update >/dev/null 2>&1
helm upgrade --install external-secrets \
   external-secrets/external-secrets \
   --version "${EXTERNAL_SECRETS_CHART_VERSION}" \
    -n external-secrets \
    --create-namespace \
    --set resources.requests.memory=48Mi \
    --set certController.resources.requests.memory=80Mi \
    --set webhook.resources.requests.memory=48Mi
wait_for_deployments "external-secrets"

# --- Creating Keycloak truststore Secret for osaan-dev ---
echo "=== Creating Keycloak truststore Secret for osaan-dev ..."

TRUSTSTORE_PATH="${HOME}/.osaan/keycloak-truststore-k3d.jks"
mkdir -p "${HOME}/.osaan"
rm -f "${TRUSTSTORE_PATH}"

# Wait for ca-cert resource to be created by ArgoCD
echo "⏳ Waiting for Certificate 'ca-cert' to be created..."
kubectl apply -f environments/osaan-dev/platform/certificate/selfsigned-issuer.yaml
wait_attempts=0
while ! kubectl -n cert-manager get certificate ca-cert >/dev/null 2>&1; do
  wait_attempts=$((wait_attempts + 1))
  if [ "$wait_attempts" -ge 150 ]; then
    echo "❌ Timed out waiting for Certificate 'ca-cert' to be created"
    kubectl -n cert-manager get certificate ca-cert -o yaml || true
    kubectl -n cert-manager get certificates || true
    exit 1
  fi
  sleep 2
done

kubectl -n cert-manager wait certificate/ca-cert \
  --for=condition=Ready --timeout=120s

kubectl -n cert-manager get secret ca-secret \
  -o jsonpath='{.data.tls\.crt}' | base64 -d \
  | keytool -importcert \
      -alias osaan-ca \
      -keystore "${TRUSTSTORE_PATH}" \
      -storepass changeit \
      -noprompt \
      -file /dev/stdin

kubectl -n osaan-dev create secret generic keycloak-truststore \
  --from-file=keycloak-truststore.jks="${TRUSTSTORE_PATH}" \
  --dry-run=client -o yaml | kubectl apply -f -

# --- Installing Testkube ---
echo ""
echo "=== Installing Testkube ${TESTKUBE_VERSION}..."
helm repo add kubeshop https://kubeshop.github.io/helm-charts >/dev/null 2>&1
helm repo update kubeshop >/dev/null 2>&1

# The Testkube Helm chart has a race condition: post-install hooks reference
# TestWorkflowTemplate CRDs before the API server has registered them.
# First attempt installs the CRDs (and fails at the hook); second attempt succeeds.
helm upgrade --install testkube kubeshop/testkube \
  --version "${TESTKUBE_VERSION}" \
  --namespace testkube \
  --create-namespace \
  --set mongodb.enabled=true \
  --set postgresql.enabled=false \
  --set testkube-api.logs.storage=minio \
  --set testkube-api.minio.enabled=true \
  --set testkube-api.multinamespace.enabled=true \
  --set "testkube-api.additionalNamespaces={osaan-dev,keycloak,istio-system}" \
  --set testkube-operator.installCRD=true \
  --set testkube-api.minio.image.repository="${TESTKUBE_MINIO_IMAGE}" \
  --set testkube-api.minio.image.tag="${TESTKUBE_MINIO_TAG}" \
  --values environments/osaan-dev/bootstrap/testkube-values.yaml \
  --timeout 10m || true

echo "⏳ Waiting for Testkube CRDs to be established..."
until kubectl get crd testworkflowtemplates.testworkflows.testkube.io >/dev/null 2>&1; do
  sleep 3
done
kubectl wait --for=condition=established \
  crd/testworkflowtemplates.testworkflows.testkube.io \
  --timeout=120s
echo "✅ Testkube CRDs established"

helm upgrade --install testkube kubeshop/testkube \
  --version "${TESTKUBE_VERSION}" \
  --namespace testkube \
  --set mongodb.enabled=true \
  --set postgresql.enabled=false \
  --set testkube-api.logs.storage=minio \
  --set testkube-api.minio.enabled=true \
  --set testkube-api.multinamespace.enabled=true \
  --set "testkube-api.additionalNamespaces={osaan-dev,keycloak,istio-system}" \
  --set testkube-operator.installCRD=true \
  --set testkube-api.minio.image.repository="${TESTKUBE_MINIO_IMAGE}" \
  --set testkube-api.minio.image.tag="${TESTKUBE_MINIO_TAG}" \
  --values environments/osaan-dev/bootstrap/testkube-values.yaml \
  --timeout 10m

# Create Docker Hub pull secret for testkube so runner pods can pull
# kubeshop/testkube-tw-toolkit and other images without hitting the rate limit.
if [ -z "${DOCKERHUB_USERNAME:-}" ] || [ -z "${DOCKERHUB_TOKEN:-}" ]; then
  echo "⚠️  DOCKERHUB_USERNAME or DOCKERHUB_TOKEN is not set — Testkube will pull Docker Hub images anonymously (rate-limited)."
else
  kubectl create secret docker-registry dockerhub-credentials \
    --docker-server=https://index.docker.io/v1/ \
    --docker-username="${DOCKERHUB_USERNAME}" \
    --docker-password="${DOCKERHUB_TOKEN}" \
    -n testkube \
    --dry-run=client -o yaml | kubectl apply -f -

  kubectl patch serviceaccount default -n testkube \
    -p '{"imagePullSecrets": [{"name": "dockerhub-credentials"}]}'
  echo "✅ Docker Hub image pull secret configured for testkube"
fi

# --- Deploying ArgoCD app-of-apps ---
echo ""
echo "=== Deploying ArgoCD app-of-apps ..."
# The projects first: the root application belongs to one of them.
kubectl apply -f argocd/projects/
kubectl apply -f argocd/app-of-apps.yaml

echo ""
echo "===================================================="
echo "✅ Cluster '${CLUSTER_NAME}' setup completed successfully!"
echo "===================================================="

kubectl get pods -A
