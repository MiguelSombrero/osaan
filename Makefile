.PHONY: verify verify-changed mutation install-hooks setup-cluster delete-cluster cluster-status doctor trial-log test-report trace process-metrics cluster-verify cluster-reset staging-rehearsal build-services up down clean restart preview preview-stop e2e-preview

verify:
	@node scripts/verify.mjs $(if $(COMPONENTS),--only $(COMPONENTS),)

verify-changed:
	@node scripts/verify.mjs --changed $(or $(BASE),origin/dev)

# Report-only: reports the surviving mutants in the code this branch changed, and fails no gate.
mutation:
	@node scripts/mutation.mjs --base $(or $(BASE),origin/dev) $(if $(TESTS),--tests $(TESTS),)

install-hooks:
	git config core.hooksPath scripts/hooks
	@echo "pre-push now runs make verify-changed"

setup-cluster:
	@echo "Setting up the cluster..."
	@node scripts/with-lock.mjs --cluster --command setup-cluster -- ./setup-cluster.sh

# The next cluster has new secrets, which the old volume data would not match.
delete-cluster:
	@echo "Deleting the cluster..."
	@node scripts/with-lock.mjs --cluster --command delete-cluster -- sh -c 'k3d cluster delete osaan-dev && rm -rf "$$HOME/.osaan/k3d-storage"'

cluster-status:
	@node scripts/cluster-status.mjs

# Read-only: tools, Docker, Docker disk and mesh certificates, each named when it would stop a command.
doctor:
	@node scripts/doctor.mjs

# The trial log's lines for a date range (UTC, YYYY-MM-DD, both ends included); TASK=10-12 for one task.
trial-log:
	@node scripts/trial-log.mjs $(if $(FROM),--from $(FROM),) $(if $(TO),--to $(TO),) $(if $(TASK),--task $(TASK),)

test-report:
	@node scripts/test-report.mjs $(if $(WORKFLOW),--workflow $(WORKFLOW),)

trace:
	@node scripts/trace.mjs $(if $(ID),--id $(ID),) $(if $(APP),--app $(APP),) $(if $(NS),--ns $(NS),)

process-metrics:
	@node scripts/process-metrics.mjs $(if $(BETTERMENT),--betterment $(BETTERMENT),)

cluster-verify:
	@node scripts/cluster-verify.mjs $(if $(COMPONENTS),--only $(COMPONENTS),--changed $(or $(BASE),origin/dev))

cluster-reset:
	@node scripts/cluster-verify.mjs --reset

# A promotion pull request's branch, pushed; the current branch when BRANCH is empty.
# BASE_BRANCH stands in for dev, to rehearse when no newer release exists.
staging-rehearsal:
	@node scripts/staging-rehearsal.mjs $(if $(BRANCH),--branch $(BRANCH),) $(if $(BASE_BRANCH),--base $(BASE_BRANCH),)

build-services:
	@node scripts/with-lock.mjs --maven --command build-services --cwd microservices -- ./mvnw -B --no-transfer-progress clean package -DskipTests

up:
	docker compose up -d

down:
	docker compose down --remove-orphans

clean:
	docker compose down -v --remove-orphans

restart: down up

# The browser tests in Chromium against a running `make preview`; ARGS goes to Playwright.
e2e-preview:
	@cd e2e && BASE_URL=http://localhost:3000 ADMIN_BASE_URL=http://localhost:5173 MAIL_GW_HTTP=http://localhost:8025 E2E_CHROMIUM_ONLY=true E2E_PREVIEW=true \
		npx playwright test --reporter=list $(if $(filter osaan-admin-ui,$(APP)),--config playwright.admin.config.ts,) $(ARGS)

# This checkout's stack on localhost, signed in; one per machine. osaan-ui
# (all four services) on :3000 by default, APP=osaan-admin-ui on :5173. BUILT=true: the UI's production build.
preview:
	@node scripts/preview.mjs start $(APP) $(if $(BUILT),--built,)

preview-stop:
	@node scripts/preview.mjs stop
