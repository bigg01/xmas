# ---------------------------------------------------------------------------
# Christchindlis Guetzli-Jagd – build & deploy
#
#   make all                      build, push, pin digest, deploy frontend
#   make backend-all              same for the Go leaderboard backend
#   make full-deploy              both
#
# Target cluster: uses the current kubectl context unless you pass one, e.g.
#   make all KUBECONFIG=~/.kube/talos.yaml KUBE_CONTEXT=admin@talos
# ---------------------------------------------------------------------------

REGISTRY        ?= ghcr.io/bigg01
NAMESPACE       ?= santa

# Version stamped into the page footer and used as image tag: <git sha>[-dirty]-<timestamp>
VERSION         ?= $(shell git rev-parse --short HEAD 2>/dev/null || echo dev)$(shell git diff --quiet 2>/dev/null || echo -dirty)-$(shell date +%Y%m%d%H%M)

# Frontend
IMAGE_REPO      = $(REGISTRY)/santa
DOCKER_IMAGE    = $(IMAGE_REPO):latest
DEPLOYMENT_NAME = santa-claus-game

# Backend
BACKEND_REPO            = $(REGISTRY)/santa-backend
BACKEND_IMAGE           = $(BACKEND_REPO):latest
BACKEND_DEPLOYMENT_NAME = santa-backend
BACKEND_PORT           ?= 8080

KUBECTL = kubectl $(if $(KUBECONFIG),--kubeconfig $(KUBECONFIG)) $(if $(KUBE_CONTEXT),--context $(KUBE_CONTEXT))

.PHONY: namespace docker-build docker-push get-digest update-deployment apply docker-run \
        backend-build backend-push backend-get-digest backend-update-deployment backend-apply \
        backend-run backend-docker-run all backend-all full-deploy scale backend-scale status

# ---------------------------------------------------------------- frontend --
docker-build:
	docker build --build-arg VERSION=$(VERSION) -t $(DOCKER_IMAGE) -t $(IMAGE_REPO):$(VERSION) .

# The digest must come from the push itself: podman re-compresses layers on push,
# so the local RepoDigests value does not exist in the registry.
docker-push:
	docker push --digestfile .push-digest $(DOCKER_IMAGE)
	docker push $(IMAGE_REPO):$(VERSION)
	echo "$(IMAGE_REPO)@$$(cat .push-digest)" > image_digest.txt && rm -f .push-digest

get-digest:
	@echo "Pinned: $$(cat image_digest.txt)"

# Pin the deployment to the exact pushed digest (works whether the manifest
# currently has :latest or an older @sha256 digest) so `apply` triggers a rollout.
update-deployment:
	sed -i -E 's|image: $(IMAGE_REPO)[:@][^[:space:]]*|image: '"$$(cat image_digest.txt)"'|' deployment/deployment.yaml

namespace:
	$(KUBECTL) create namespace $(NAMESPACE) --dry-run=client -o yaml | $(KUBECTL) apply -f -

apply: namespace update-deployment
	$(KUBECTL) apply -f deployment/svc.yaml -f deployment/deployment.yaml -f deployment/ingress.yaml
	$(KUBECTL) rollout status deployment/$(DEPLOYMENT_NAME) -n $(NAMESPACE) --timeout=180s

docker-run:
	docker run --rm -p 8081:8080 $(DOCKER_IMAGE)

# ----------------------------------------------------------------- backend --
backend-build:
	cd backend && docker build -t $(BACKEND_IMAGE) -t $(BACKEND_REPO):$(VERSION) .

backend-push:
	docker push --digestfile .push-digest $(BACKEND_IMAGE)
	docker push $(BACKEND_REPO):$(VERSION)
	echo "$(BACKEND_REPO)@$$(cat .push-digest)" > backend/image_digest.txt && rm -f .push-digest

backend-get-digest:
	@echo "Pinned: $$(cat backend/image_digest.txt)"

backend-update-deployment:
	sed -i -E 's|image: $(BACKEND_REPO)[:@][^[:space:]]*|image: '"$$(cat backend/image_digest.txt)"'|' deployment/backend-deployment.yaml

backend-apply: namespace backend-update-deployment
	$(KUBECTL) apply -f deployment/backend-pvc.yaml -f deployment/backend-deployment.yaml -f deployment/backend-svc.yaml
	$(KUBECTL) rollout status deployment/$(BACKEND_DEPLOYMENT_NAME) -n $(NAMESPACE) --timeout=180s

backend-run:
	cd backend && go run main.go

backend-docker-run:
	docker run --rm -p $(BACKEND_PORT):8080 $(BACKEND_IMAGE)

# ---------------------------------------------------------------- combined --
all: docker-build docker-push get-digest apply

backend-all: backend-build backend-push backend-get-digest backend-apply

full-deploy: all backend-all

scale:
	$(KUBECTL) scale deployment/$(DEPLOYMENT_NAME) --replicas=$(REPLICAS) -n $(NAMESPACE)

backend-scale:
	$(KUBECTL) scale deployment/$(BACKEND_DEPLOYMENT_NAME) --replicas=$(REPLICAS) -n $(NAMESPACE)

status:
	$(KUBECTL) get deploy,pods,svc,ingress,pvc -n $(NAMESPACE) -o wide
