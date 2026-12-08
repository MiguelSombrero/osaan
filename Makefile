.PHONY: verify verify-changed install-hooks setup-cluster delete-cluster cluster-status test-report process-metrics cluster-verify cluster-reset build-services up down clean restart

# The local gate, the same checks CI runs on every pull request.
# make verify COMPONENTS=osaan-ui,e2e  runs only those components.
verify:
	@node scripts/verify.mjs $(if $(COMPONENTS),--only $(COMPONENTS),)

# Only the components that differ from BASE (default origin/dev), as the pre-push hook does.
verify-changed:
	@node scripts/verify.mjs --changed $(or $(BASE),origin/dev)

install-hooks:
	git config core.hooksPath scripts/hooks
	@echo "pre-push now runs make verify-changed"

setup-cluster:
	@echo "Setting up the cluster..."
	./setup-cluster.sh

# The volumes go too (the directory setup-cluster.sh mounts into the node): the
# next cluster has new secrets, which the old data would not match.
delete-cluster:
	@echo "Deleting the cluster..."
	k3d cluster delete osaan-dev
	rm -rf "$(HOME)/.osaan/k3d-storage"

cluster-status:
	@node scripts/cluster-status.mjs

# Opens the Playwright report of a Testkube workflow's latest execution, the one
# cluster-status names when a run failed: make test-report WORKFLOW=osaan-ui-e2e
test-report:
	@node scripts/test-report.mjs $(if $(WORKFLOW),--workflow $(WORKFLOW),)

# Prints process metrics from the merged PRs (gh) and the history (git):
# every PR since 2026-11-27, or, with BETTERMENT=<merge commit>, its baseline
# next to the window of the next 10 product task PRs.
process-metrics:
	@node scripts/process-metrics.mjs $(if $(BETTERMENT),--betterment $(BETTERMENT),)

# Deploys the working tree's changed apps to k3d with locally built images and
# runs the Testkube workflows; ArgoCD auto-sync is paused for those apps only
# and restored afterwards. COMPONENTS=employee-service,osaan-ui names the apps;
# otherwise the apps that differ from BASE (default origin/dev).
cluster-verify:
	@node scripts/cluster-verify.mjs $(if $(COMPONENTS),--only $(COMPONENTS),--changed $(or $(BASE),origin/dev))

# Returns every ArgoCD app to what GitHub dev declares, e.g. after a killed cluster-verify.
cluster-reset:
	@node scripts/cluster-verify.mjs --reset

build-services:
	cd microservices && ./mvnw -B --no-transfer-progress clean package -DskipTests

# Shared infrastructure only (PostgreSQL, RabbitMQ, Keycloak, Valkey, Mailpit),
# for IDE and `npm run dev` work. The full stack runs in k3d.
up:
	docker compose up -d

down:
	docker compose down --remove-orphans

clean:
	docker compose down -v --remove-orphans

restart: down up
